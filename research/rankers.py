"""Small grouped ranking models for C2. Every sample is a complete choice set."""
import numpy as np


def softmax(x):
    e = np.exp(x-x.max(axis=-1,keepdims=True))
    return e/e.sum(axis=-1,keepdims=True)


def scale(train, test):
    """Differences within a decision, rescaled only from earlier seasons."""
    def center(a):
        return a-a.mean(axis=1,keepdims=True)
    train = center(train)
    sigma = np.maximum(train.std(axis=(0,1)),.05)
    return (np.clip(train/sigma,-4,4), np.clip(center(test)/sigma,-4,4), sigma)


def linear(x, y, offset, weight, penalty, pairwise=False):
    """Newton steps for conditional logit or winner vs each alternative logistic loss."""
    n,m,f = x.shape
    idx = np.arange(n)
    w = np.zeros(f)
    if pairwise:
        dx = (x[idx,y,None,:]-x).reshape(-1,f)
        lead = (offset[idx,y,None]-offset).ravel()
        mass = np.repeat(weight/(m-1),m)
    for _ in range(12):
        if pairwise:
            error = 1/(1+np.exp(np.clip(lead+dx@w,-40,40)))
            gradient = dx.T@(mass*error)
            hessian = dx.T@((mass*error*(1-error))[:,None]*dx)
        else:
            p = softmax(offset+x@w)
            mean = (p[:,:,None]*x).sum(axis=1)
            gradient = weight@(x[idx,y]-mean)
            residual = (x-mean[:,None,:]).reshape(-1,f)
            hessian = residual.T@((weight[:,None]*p).reshape(-1,1)*residual)
        step = np.linalg.solve(hessian+penalty*np.eye(f),gradient-penalty*w)
        w += step
        if np.max(np.abs(step))<1e-7:
            break
    return w


def rank_gradients(z,y):
    """LambdaRank for a single relevant destination, splitting discount ties."""
    rows = np.arange(len(y))
    order = np.argsort(-z,axis=1,kind="stable")
    discount = 1/np.log2(np.arange(z.shape[1])+2)
    # Average the discounts of tied clubs instead of using team ID as a tiebreaker.
    ordered = np.take_along_axis(z,order,axis=1)
    starts = np.ones_like(z,dtype=bool)
    starts[:,1:] = np.diff(ordered,axis=1)!=0
    group = starts.ravel().cumsum()-1
    mean = np.bincount(group,weights=np.tile(discount,len(y)))/np.bincount(group)
    utility = np.empty_like(z,dtype=float)
    utility[rows[:,None],order] = mean[group].reshape(z.shape)
    # A small uniform pair weight keeps tied starts learnable.
    mass = .05+np.abs(utility-utility[rows,y,None])
    mass[rows,y] = 0
    mass /= mass.sum(axis=1,keepdims=True)
    error = 1/(1+np.exp(np.clip(z[rows,y,None]-z,-40,40)))
    grad = -mass*error
    hessian = mass*error*(1-error)
    grad[rows,y] = -grad.sum(axis=1)
    hessian[rows,y] = hessian.sum(axis=1)
    return grad,hessian


def tree_boost(x, y, offset, weight, test, rounds=32, depth=2, ranking=False):
    """Shallow Newton trees with grouped softmax gradients and train-only quantile cuts."""
    n,m,f = x.shape
    a = x.reshape(-1,f)
    b = test.reshape(-1,f)
    cuts = np.quantile(a,np.arange(1,12)/12,axis=0).T
    bins = np.array([np.searchsorted(c,row,side="left") for c,row in zip(cuts,a.T)])
    # Each feature gets 12 consecutive counts in a shared histogram.
    codes = bins+12*np.arange(f)[:,None]
    delta = np.zeros(n*m)
    result = np.zeros(len(b))
    one = np.eye(m)[y]
    forest = []
    def histogram(keys,v):
        return np.bincount(keys.ravel(),weights=np.tile(v,f),minlength=12*f).reshape(f,12).cumsum(axis=1)[:,:-1]

    def grow(rows,apply,levels):
        g,h = grad[rows],curvature[rows]
        total,den = g.sum(),h.sum()
        if levels and den>=10:
            left = histogram(codes[:,rows],g)
            support = histogram(codes[:,rows],h)
            right = den-support
            gain = left**2/(support+10)+(total-left)**2/(right+10)-total**2/(den+10)
            gain[(support<5)|(right<5)] = -np.inf
            j,k = np.unravel_index(gain.argmax(),gain.shape)
            if gain[j,k]>.2:
                split = cuts[j,k]
                lo,match = a[rows,j]<=split,b[apply,j]<=split
                return [int(j),float(split),grow(rows[lo],apply[match],levels-1),
                        grow(rows[~lo],apply[~match],levels-1)]
        value = .075*np.clip(total/(den+10),-1,1)
        delta[rows]+=value
        result[apply]+=value
        return float(value)

    for _ in range(rounds):
        logits = offset+delta.reshape(n,m)
        if ranking:
            gradient,second = rank_gradients(logits,y)
        else:
            p = softmax(logits)
            gradient,second = one-p,p*(1-p)
        grad = (gradient*weight[:,None]).ravel()
        curvature = (second*weight[:,None]).ravel()
        forest.append(grow(np.arange(len(a)),np.arange(len(b)),depth))
    return result.reshape(test.shape[:2]),forest


def blend(forecasts,y,years,year,weight):
    """Mix probabilities using earlier held-out log scores, then temper the mixture."""
    use = (years<year)&(y>=0)
    test = years==year
    # Never learn ensemble weights from in-sample fits or the evaluation season.
    rows = np.stack([softmax(v) for v in forecasts.values()])
    if not use.any():
        return rows[0,test],dict(weights=[1.]+[0.]*(len(rows)-1),temperature=1.)
    index = np.flatnonzero(use)
    losses = -np.log(rows[:,index,y[use]])@weight[use]
    shares = softmax(-.5*losses)
    p = np.einsum("k,kij->ij",shares,rows)
    def criterion(t):
        q = softmax(np.log(p[use])/t)
        loss = -np.log(q[np.arange(len(index)),y[use]])@weight[use]
        return loss+5*np.log(t)**2
    temp = min((1.,.9,1.1,.8,1.25,1.5,2.),key=criterion)
    return softmax(np.log(p[test])/temp),dict(weights=shares.tolist(),temperature=temp)
