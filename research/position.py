"""Estimate relative positioning effects for a visiting batter facing home defenders."""
import csv,json,gzip,math
from collections import defaultdict
import numpy as np
from park_lab import CACHE,ALIAS,CLUBS,bucket,contact

def xy(d,a):
    return np.array([math.sin(math.radians(a)),math.cos(math.radians(a))])*d

def starts():
    result=[]
    for side in "RL":
        with (CACHE/f"start-{side}.csv").open(encoding="utf-8-sig") as f:
            rows=list(csv.DictReader(f))
        base=[]
        for pos in "1B 2B 3B SS LF CF RF".split():
            v=np.array([[int(r["pa"]),float(r["avg_norm_start_distance"]),float(r["avg_norm_start_angle"])] for r in rows if r["position"]==pos])
            base.append(xy(*np.average(v[:,1:],axis=0,weights=v[:,0])))
        dots=np.array([json.loads((CACHE/f"field-{c}-{side}.json").read_bytes()) for c in CLUBS])
        # Infer chart scale from adjacent pairs of outfielders. Offsets cancel.
        a=np.diff(dots.mean(0)[4:],axis=0)
        scale=np.linalg.norm(np.diff(base[4:],axis=0))/np.linalg.norm(a)
        if not 1<scale<1.5:raise ValueError("Check positioning chart scale")
        coords=base+(dots-dots.mean(0))*[scale,-scale]
        print(side,scale,"LF depth",np.linalg.norm(base[4]),np.linalg.norm(coords[3,4]))
        result.append(np.concatenate([coords,[base]]))
    return np.array(result)

def source():
    cache=CACHE/"def-contacts.json"
    if cache.exists():return json.loads(cache.read_bytes())
    events=[]
    for file in sorted((CACHE.parent/"statcast/2026").glob("mlb-*.csv.gz")):
        with gzip.open(file,"rt",encoding="utf-8-sig") as f:
            for r in csv.DictReader(f):
                if r["type"]!="X":continue
                p=contact(r)
                if not p:continue
                c=CLUBS.index(ALIAS[r["home_team"].lower()])
                events.append([int(r["batter"]),int(r["stand"]=="L"),c,int(r["inning_topbot"]=="Top"),p])
    cache.write_text(json.dumps(events))
    return events

def design(pos,side,d,a,dist):
    # Relative travel to a typical contact point. Never use this ball's recorded fielding location.
    out=a>0
    field=pos[side,:,4:] if out else pos[side,:,:4]
    target=xy(dist if out else 135,d*10-40)
    nearest=np.linalg.norm(field-target,axis=2).min(1)
    diff=np.clip((nearest[:-1]-nearest[-1])/10,-3,3)
    return np.outer(diff,[not out,out and dist<275,out and 275<=dist<340,out and dist>=340])

def build():
    pos=starts()
    sample=source()
    hands=defaultdict(list)
    counts=defaultdict(list)
    for pid,s,c,top,p in sample:
        hands[pid].append(s)
        counts[s,*bucket(p)].append((c,top,p[1],p[4]))
    data={}
    # Fixed alignment summaries are retrospective. Hold out entire home clubs for coefficient tests.
    totals=defaultdict(lambda:np.zeros(30))
    for (_,d,a,v),obs in counts.items():
        totals[d,a,v]+=np.bincount(np.array(obs)[:,0],minlength=30)
    for key,obs in counts.items():
        s,d,a,v=key
        c,top,r,b=np.array(obs).T
        keep=(top==1)&(b!=4)
        if keep.sum()<25:continue
        x=design(pos,s,d,a,np.median(r[keep]))
        y=np.column_stack([b,b==2])
        n=totals[d,a,v]
        data[key]=(x,c[keep],y[keep],keep.sum()/max(1,top.sum()),25/(25+n))
    def fit(hold):
        gram=np.eye(4)*250
        rhs=np.zeros((4,2))
        for x,c,y,_,_ in data.values():
            k=c!=hold
            z=x[c[k]]
            z=z-z.mean(0)
            gram+=z.T@z
            rhs+=z.T@y[k]
        return np.linalg.solve(gram,rhs)
    scores=[]
    checks=[]
    # Preserve the original estimator and hold out the final fifth of the season.
    split=int(len(sample)*.8)
    by_cell=defaultdict(lambda:np.zeros((30,2)))
    for pid,s,c,top,p in sample[:split]:
        by_cell[bucket(p)][c]+=[1,p[-1]]
    weights=[fit(i) for i in range(30)]
    for pid,s,c,top,p in sample[split:]:
        key=bucket(p)
        if not top or (s,*key) not in data:continue
        cell=by_cell[key]
        n,b=cell.sum(0)
        if n<30:continue
        count,total=cell[c]
        base=(total+25*b/n)/(count+25)
        x,_,_,f,_=data[s,*key]
        z=(x@weights[c])[:,0]
        pred=base+(z[c]-z.mean())*f*25/(count+25)
        checks.append([(p[-1]-base)**2,(p[-1]-pred)**2])
    print("late season",len(checks),np.mean(checks,0))
    for i,w in enumerate(weights):
        for x,c,y,_,_ in data.values():
            m=c==i
            if not m.any():continue
            residual=y[m]-y[~m].mean(0)
            signal=(x[i]-x[c[~m]].mean(0))@w
            scores.extend(np.hstack((residual**2,(residual-signal)**2)))
    print("held out",len(scores),np.mean(scores,0))
    w=fit(-1)
    print(w)
    shifts={}
    for (s,d,a,v),(x,c,y,f,prior) in data.items():
        change=x@w*f
        # Only replace the neutral prior in the existing total bases estimator.
        change[:,0]*=prior
        change-=change.mean(0)
        shifts[((s*9+d)*7+a)*7+v]=np.rint(change.T*10000).astype(int).flatten().tolist()
    batters=json.loads((CACHE/"parks.json").read_bytes())["batters"]
    ids={}
    for pid,(_,_,points) in batters.items():
        sides=hands[int(pid)]
        if len(points)!=len(sides):raise ValueError("Contact sample mismatch")
        ids[pid]=[1 if sum(sides)>len(sides)/2 else 0] if len(set(sides))==1 else sides
    return dict(starts=pos.round(1).tolist(),signals=shifts,sides=ids)
if __name__=="__main__":
    (CACHE/"position.json").write_text(json.dumps(build(),separators=(",",":")))
