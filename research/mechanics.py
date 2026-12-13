"""MLB year pairs. Compare verified arrivals with similar returning players."""
import csv,json
from collections import defaultdict
import numpy as np
from collect_lab import CACHE
from development import load,moves

TYPES=["FF","SI","SL","ST","CU"]
def table(key,y):
    with (CACHE/f"{key}-{y}.csv").open(encoding="utf-8-sig") as f:
        yield from csv.DictReader(f)

def metrics(y):
    data=defaultdict(dict)
    for i,code in enumerate(TYPES):
        for r in table("shape-"+code,y):
            if r["pitch_type"]!=code or int(r["year"])!=y:raise ValueError("Wrong pitch feed")
            if int(r["pitches_thrown"])<75:continue
            pid=int(r["pitcher_id"])
            for j,key in enumerate(["avg_speed","pitcher_break_z_induced","pitcher_break_x"]):
                if r[key]:data[pid][4*i+j]=float(r[key])
    for r in table("outcomes",y):
        if r["pitch_type"] in TYPES and int(r["pitches"])>=100 and r["whiff_percent"]:
            data[int(r["player_id"])][4*TYPES.index(r["pitch_type"])+3]=float(r["whiff_percent"])
    for r in table("mix",y):
        pid=int(r["pitcher"])
        v=[float(r.get("n_"+k) or 0) for k in "ff si fc sl st cu sv ch fs kn".split()]
        if not 98<=sum(v)<=102:continue
        for j,val in enumerate([v[0],v[1],v[2],sum(v[3:7]),v[7]+v[8],max(v),sum(x>=10 for x in v)]):
            data[pid][20+j]=val
    if y>=2024:
        for r in table("batpath",y):
            if int(r["competitive_swings"])<100:continue
            for j,key in enumerate(["avg_bat_speed","ideal_attack_angle_rate","attack_angle","swing_tilt","attack_direction","avg_intercept_y_vs_plate"]):
                if r[key]:data[int(r["id"])][27+j]=float(r[key])*(100 if j==1 else 1)
    return data

def cohort(y):
    data=metrics(y)
    profiles={}
    for pid,r in load(y).items():
        if r[2]!=0 or pid not in data:continue
        v={k:x for k,x in data[pid].items() if (k>=27)==(r[3]==0)}
        if v:profiles[pid]=(r[1],r[3],r[4],r[5],v)
    return profiles

def residual(x,y,train):
    # Only returning players inform the expected change.
    z=np.array(x,dtype=float)
    z=(z-z[train].mean(0))/np.maximum(z[train].std(0),.01)
    design=np.column_stack([np.ones(len(z)),z,z[:,0]**2])
    a=design[train]
    return y-design@np.linalg.solve(a.T@a+np.diag([0,5,5,5,5,5]),a.T@y[train])

def build():
    if len({(CACHE/f"batpath-{y}.csv").read_bytes() for y in range(2024,2027)})!=3:
        raise ValueError("Duplicate bat tracking seasons")
    tx=moves()
    old=cohort(2021)
    results=defaultdict(list)
    people=set()
    examples=defaultdict(list)
    for y in range(2022,2027):
        new=cohort(y)
        cells=defaultdict(list)
        for pid in old.keys() & new.keys():
            c,role,age,n,a=old[pid]
            d,r,_,_,b=new[pid]
            if (c!=d and (y,pid,d) not in tx) or (role==0)!=(r==0):continue
            for k in a.keys() & b.keys():
                cells[k].append((pid,d,c!=d,a[k],age,np.log(n),int(role==1),b[k]-a[k]))
        for k,cell in cells.items():
            values=np.array(cell)
            train=values[:,2]==0
            if train.sum()<25:continue
            gaps=residual(values[:,3:7],values[:,7],train)
            for (pid,c,m,*_,delta),gap in zip(cell,gaps):
                if m:
                    people.add((pid,y))
                    start=old[pid][4][k]
                    examples[f'{k}-{c}'].append([pid,y,round(start,2),round(start+float(delta),2),round(float(gap),2)])
                    results[k,c].append((y,delta,gap))
        old=new
    errors=[]
    groups={}
    for (k,c),obs in results.items():
        if len(obs)<3:continue
        years=[]
        for y in range(2022,2027):
            v=[z for year,_,z in obs if year==y]
            past=[z for year,_,z in obs if year<y]
            years.extend([len(v),round(float(np.mean(v)),3) if v else None])
            if len(past)>=3:
                for z in v:errors.append((k,z,sum(past)/(len(past)+12)))
        _,raw,gap=np.array(obs).T
        n=len(obs)
        groups[f"{k}-{c}"]=[n,*[round(float(v),3) for v in
             (raw.mean(),gap.mean(),gap.sum()/(n+12),gap.std(ddof=1)/np.sqrt(n))],sum(int(v>0) for v in gap),*years]
    for k in sorted({e[0] for e in errors}):
        test=np.array([r[1:] for r in errors if r[0]==k])
        print(k,len(test),round(100*(1-np.sum(np.diff(test,axis=1)**2)/np.sum(test[:,0]**2)),3))
    print("Transitions",len(people),"groups",len(groups),"profiles",len(old))
    return dict(groups=groups,examples={key:examples[key] for key in groups},profiles={pid:{k:round(v,2) for k,v in r[4].items()} for pid,r in old.items()})

if __name__=="__main__":
    (CACHE/"mechanics.json").write_text(json.dumps(build(),separators=(",",":")))
