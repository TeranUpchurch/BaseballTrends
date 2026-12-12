"""Offline rolling winter validation. Requires the private backtest cache and NumPy."""
import sys
import numpy as np
import destinations as d
from winter import signals, player_signals

def season_data(y):
    events,tracker=d.history(y)
    season=d.read_season(y,tracker)
    people=season[0]
    ordered=sorted(d.timeline(events,y))
    start=f"{y}-11-01"
    initial=d.context(season,ordered,start,y)
    ids=sorted({pid for group in initial[0].values() for pid,p in group})
    targets={}
    daily=[[],[]]
    current=None
    for day,_,pid,kind,dest,source in ordered:
        if not start<=day<=f"{y+1}-02-28" or pid not in people or pid in targets:continue
        if kind not in ("Signed as Free Agent","Trade") or dest not in d.SLUGS:continue
        trade=int(kind=="Trade")
        targets[pid]=(trade,dest)
        p=people[pid]
        if dest==p["club"]:continue
        if current!=day:
            current=day
            state=initial if "--fixed" in sys.argv else d.context(season,ordered,day,y)
        clubs,x,_=d.features(season,state,pid)
        daily[trade].append((signals(x,p,trade),clubs.index(dest)))
    risk=[]
    for pid in ids:
        p=people[pid]
        clubs,x,_=d.features(season,initial,pid)
        trade,club=targets.get(pid,(0,None))
        risk.append((player_signals(p),signals(x,p,True),clubs,club if trade and club in clubs else -1))
    return [[np.array(a) for a in zip(*r)] for r in [*daily,risk]]

def logistic(x,y,l2):
    # Conditional likelihood for one destination, binary likelihood for a trade.
    n=len(y)
    binary=x.ndim==2
    w=np.zeros(x.shape[-1])
    if binary:
        w[0]=np.log(y.mean()/(1-y.mean()))
    for _ in range(65):
        z=x@w
        if binary:
            v=1/(1+np.exp(-z))
            grad=np.einsum("ij,i->j",x,y-v)/n-l2*w
            grad[0]+=l2*w[0]
            w+=2*grad
        else:
            v=np.exp(z-z.max(1,keepdims=True))
            v/=v.sum(1,keepdims=True)
            v[np.arange(n),y]-=1
            w-=.12*(np.einsum("ijk,ij->k",x,v)/n+l2*w)
    return w

def ranks(z,y):
    actual=z[np.arange(len(y)),y,None]
    ahead=(z>actual+1e-9).sum(1)
    tied=(abs(z-actual)<1e-9).sum(1)
    loss=np.log(np.exp(z-actual).sum(1))
    return np.column_stack([*((np.clip((k-ahead)/tied,0,1)) for k in (1,5,10)),ahead+(1+tied)/2,loss])

def matrix(data,years,t):
    return [np.concatenate(c) for c in zip(*(data[y][t] for y in years))]

def report(scores):
    return np.round(np.mean(scores,axis=0)*[100,100,100,1,1],4).tolist()

def backtest(data):
    models={"work":[1],"compact":[1,3,4,5,6,8,9],"roster":[0,1,2,8,9,10],"full":list(range(12)),
            "market":[1,3,4,5,6,8,9,12,13,14,15],"curve":list(range(20)),"style":[11],"supply":[1,3,6,8,9]}
    for t in (0,1):
        scores={}
        weights={}
        for y in range(2022,2027):
            X,Y=matrix(data,range(2021,y),t)
            if y<2026:x,a=data[y][t]
            for pool in ([0,1] if t else [0]):
                xx,yy=X,Y
                if pool:
                    other=matrix(data,range(2021,y),0)
                    xx=np.concatenate((X,other[0]));yy=np.concatenate((Y,other[1]))
                for label,idx in models.items():
                    for l2 in ([.1,.5,2] if label!="style" else [1]):
                        w=np.zeros(20)
                        w[idx]=logistic(xx[:,:,idx],yy,l2) if label!="style" else .2
                        key=(label,pool,l2)
                        if y<2026:scores.setdefault(key,[]).append(ranks(x@w,a))
                        weights[key]=w
        # Select by mean negative log likelihood through winter 2024-25.
        losses={k:np.concatenate(v[:-1])[:,-1].mean() for k,v in scores.items()}
        best=min(losses,key=losses.get)
        print("market",t,"n",list(map(len,scores[best])),flush=True)
        for k in sorted(losses,key=losses.get):
            if k==best or (k[2]==.5 and k[1]==t) or k[0]=="style" or k==min((i for i in losses if i[0]==k[0]),key=losses.get):
                print(k,report(np.concatenate(scores[k][:-1])),report(scores[k][-1]))
        print("selected",best,weights[best].round(6).tolist(),flush=True)
        if t:review_pool(data,best,models[best[0]])

def review_pool(data,best,idx):
    scores={}
    for y in range(2022,2027):
        P,_,_,T=matrix(data,range(2021,y),2)
        X,Y=matrix(data,range(2021,y),1)
        if best[1]:
            A,B=matrix(data,range(2021,y),0)
            X=np.concatenate([X,A]);Y=np.concatenate([Y,B])
        w=logistic(X[:,:,idx],Y,best[2])
        for k in [1,4,8,11]:
            for decay in [.01,.05,.2]:
                b=logistic(P[:,:k],T>0,decay)
                if y==2026:
                    if (k,decay)==chosen:print("risk",chosen,b.round(6).tolist())
                    continue
                p,x,c,t=data[y][2]
                s=x[:,:,idx]@w
                z=s-np.log(np.exp(s).sum(1,keepdims=True))-np.logaddexp(0,-p[:,:k]@b)[:,None]
                results=[]
                for target in sorted(set(t)-{-1}):
                    mask=c==target
                    eligible=t[mask.any(1)]
                    arr=z[mask]
                    for i in np.where(eligible==target)[0]:
                        results.append([np.sum(arr>arr[i]+1e-9),np.sum(abs(arr-arr[i])<1e-9)])
                scores.setdefault((k,decay),[]).append(np.array(results))
        if y==2025:
            def audit(s):
                a,b=s.T
                return [round(float(np.clip((k-a)/b,0,1).mean()*100),2) for k in [10,50,100]]+[round(float((a+(b+1)/2).mean()),2)]
            chosen=min(scores,key=lambda i:audit(np.concatenate(scores[i][:-1]))[-1])
            for key,v in scores.items():print(key,len(v[-1]),audit(np.concatenate(v[:-1])),audit(v[-1]))

if __name__=="__main__":
    cache=d.cache/("winter-fixed-v2.npz" if "--fixed" in sys.argv else "winter-lab-v2.npz")
    if not cache.exists():
        data={}
        for y in range(2021,2026):
            data[y]=season_data(y)
            print(y,[len(s[0]) for s in data[y]],flush=True)
        np.savez(cache,**{f"{y}_{j}_{i}":a for y,x in data.items() for j,b in enumerate(x) for i,a in enumerate(b)})
    with np.load(cache) as f:
        backtest({y:[[f[f"{y}_{j}_{i}"] for i in range(n)] for j,n in enumerate([2,2,4])] for y in range(2021,2026)})
