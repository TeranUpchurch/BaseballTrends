"""Sensitivity checks on the two winter_lab.py caches. NumPy for offline use only."""
import numpy as np
from winter_lab import matrix, logistic, ranks, report, d
from winter import MARKET

def load(kind):
    with np.load(d.cache/f"winter-{kind}-v2.npz") as f:
        return {y:[[f[f"{y}_{j}_{i}"] for i in range(n)] for j,n in enumerate([2,2,4])] for y in range(2021,2026)}

def scores(x,training,idx,l2):
    X,Y=training
    return x[:,:,idx]@logistic(X[:,:,idx],Y,l2)

def review(data,t):
    out={}
    for year in range(2022,2026):
        x,y=data[year][t]
        native=matrix(data,range(2021,year),t)
        fit=native
        if t:
            fa=matrix(data,range(2021,year),0)
            fit=[np.concatenate(pair) for pair in zip(native,fa)]
        main=scores(x,fit,[1] if t else MARKET,.1 if t else .5)
        basic=scores(x,fit,[1,3,4,5,6,8,9],.25)
        full=scores(x,fit,list(range(12)),.5)
        style=.2*x[:,:,11]
        models={"winter":main,"compact":basic,"season fit":style,"random":0*style,
                "committee":(main+basic+full)/3,"with style":.75*main+.25*style,
                "recent only":scores(x,matrix(data,[year-1],t),[1] if t else MARKET,.5),
                "without AAV":scores(x,fit,[1,3,6,8,9,12,13,14,15],.5)}
        for k,z in models.items():
            out.setdefault(k,[]).append(ranks(z,y))
    for k,v in out.items():
        print(k,report(np.concatenate(v[:-1])),report(v[-1]))
    # Paired, player-level resampling. This ignores within-package correlation.
    rng=np.random.default_rng(923)
    for name in ["compact","season fit"]:
        diff=out["winter"][-1][:,1]-out[name][-1][:,1]
        means=rng.choice(diff,(10000,len(diff))).mean(1)
        print("vs",name,"top five change (percentage points)",round(100*diff.mean(),1),np.round(np.percentile(means,[2.5,97.5])*100,1))

def incoming(data):
    # Same destinations and eligible players, alternate candidate orderings.
    for year in range(2022,2026):
        P,_,_,T=matrix(data,range(2021,year),2)
        p,x,c,t=data[year][2]
        b=logistic(P,T>0,.01)
        prior=-np.logaddexp(0,-p@b)[:,None]
        fit=matrix(data,range(2021,year),1)
        fa=matrix(data,range(2021,year),0)
        z=scores(x,[np.concatenate(pair) for pair in zip(fit,fa)],[1],.1)
        z-=np.log(np.exp(z).sum(1,keepdims=True))
        for title,s in [("season fit",x[:,:,11]),("destination",z),("tendency",prior+0*z),
                        ("combined",prior+z),("half tendency",prior*.5+z),("double tendency",prior*2+z)]:
            rr=[]
            for club in sorted(set(t)-{-1}):
                mask=c==club
                candidates=s[mask]
                for actual in candidates[t[mask.any(1)]==club]:
                    ahead=(candidates>actual+1e-9).sum()
                    tied=(abs(candidates-actual)<1e-9).sum()
                    rr.append([ahead+(1+tied)/2,np.clip((100-ahead)/tied,0,1)])
            print(year,title,len(rr),np.mean(rr,0).round(4))

if __name__=="__main__":
    for kind in ["lab","fixed"]:
        data=load(kind)
        for t in (0,1):
            print(kind, "trades" if t else "signings")
            review(data,t)
        if kind=="lab":incoming(data)
