"""Offline 30-club winter replays with a fixed November 1 information cutoff."""
import json,math
import numpy as np
from intel_seasons import read,folder
from intel_study import targets,evidence,tendency
from winter_lab import logistic,ranks
from winter import MARKET,signals,player_signals
import destinations as d

CLUBS=sorted(d.SLUGS)
def design(s,pid,trade,prior):
    y=s["year"]
    people=s["people"]
    p=people[pid]
    season=people,s["budgets"],s["wins"]
    # Exclude the subject's own transactions from arrival and vacancy counters.
    state=d.context(season,[e for e in s["events"] if e[2]!=pid],f"{y}-11-01",y)
    clubs,x,raw=d.features(season,state,pid,all_clubs=True)
    z=signals(x,p,trade)
    extras=[]
    traits=s["traits"].get(pid,{})
    for c in clubs:
        pay=s["pay"].get(c,{})
        fixed=sum(v["fixed"][0] for j,v in pay.items() if j!=pid and v["fixed"])
        retained=0
        for j,q in state[0][c,p["pos"]]:
            if j==pid:continue
            sal=pay.get(j,{})
            service=sal.get("service")
            frac=1 if sal.get("fixed") else .7 if service is None else .25 if service>=860 else .9
            retained+=min(740,q["n"]*(.8+.1*player_signals(q)[4])+50)*frac
        peers=[s["traits"].get(j,{}) for j,_ in state[1][c,p["role"]] if j!=pid]
        gaps=[]
        for k,v in traits.items():
            measured=[r[k] for r in peers if k in r]
            if len(measured)>=3:gaps.append(abs(v-sum(measured)/len(measured)))
        extras.append([s["budgets"][c]-fixed,-retained,tendency(prior,c,traits,p["role"]),
                       prior.get((c,"pitch"),[0]*4)[3]*(1 if p["role"]!="Hitter" else -1),
                       -sum(gaps)/len(gaps) if gaps else None])
    for col in zip(*extras):
        valid=[a for a in col if a is not None]
        avg=sum(valid)/max(1,len(valid))
        for row,v in zip(z,d.standard([avg if a is None else a for a in col])):row.append(v)
    return z,raw

def evaluate(samples,trade):
    pool=[r for r in samples if r[1]==trade]
    years,_,x,y,prev=map(np.array,zip(*pool))
    market=[1] if trade else MARKET
    groups={"need":[1],"winter":market,"compact":[1,3,4,5,6,8,9],
            "capacity":market+[20,21],"tendencies":market+[22,23],"similarity":[11,24],
            "context":market+[11,20,21,22,23,24],"full":list(range(25))}
    candidates=[(name,idx,l2) for name,idx in groups.items() for l2 in (.1,.5,2.)]
    output=[]
    for name,idx,l2 in candidates:
        test=[]
        for year in range(2022,2026):
            a,b=years<year,years==year
            matrix=x[:,:,idx]
            w=logistic(matrix[a],y[a],l2)
            z=matrix[b]@w
            test.extend(zip(years[b],z,y[b],prev[b]))
        yr,z,dest,origin=map(np.array,zip(*test))
        scores=ranks(z,dest)
        dev=yr<2025
        # Select using only the first three evaluation winters.
        output.append((scores[dev,4].mean(),name,l2,idx,z,scores))
    output.sort(key=lambda r:r[0])
    def report(r):
        _,name,l2,idx,z,scores=r
        print(name,l2,*[np.round(scores[m].mean(0)[[1,3,4]],4) for m in (dev,~dev)],flush=True)
    print("Trade" if trade else "Sign",len(yr),"returns",sum(dest==origin))
    for name in groups:report(next(r for r in output if r[1]==name))
    _,best,reg,idx,z,scores=output[0]
    print("selected",best,reg,"latest",sum(~dev))
    def summary(s,mask):
        return [int(sum(mask)),*s[mask].mean(0).round(5).tolist()]
    def record(v):
        return [summary(v,m) for m in (dev,~dev,dest!=origin,np.ones(len(yr),bool))]
    table=[record(ranks(x[years>2021,:,11],dest)),record(next(r for r in output if r[1]=="winter")[5]),record(scores)]
    if not trade:
        raised=z.copy()
        for year in range(2022,2026):
            m=years<year
            rate=(y[m]==prev[m]).mean()
            raised[np.where(yr==year)[0],origin[yr==year]]+=math.log(29*rate/(1-rate))
        table.append(record(ranks(raised,dest)))
    if trade:
        # Preserve the all-signal challenger separately from the selected need model.
        _,_,reg,idx,_,full=next(r for r in output if r[1]=="full")
        table.append(record(full))
    print(table)
    weights=np.zeros(25)
    weights[idx]=logistic(x[:,:,idx],y,reg)
    return weights.round(8).tolist(),table

def build():
    seasons={y:read(y) for y in range(2021,2027)}
    samples=[]
    for y,s in seasons.items():
        prior=evidence(seasons,y)
        if y==2026:break
        for pid,(trade,c,_) in targets(s).items():
            p=s["people"].get(pid)
            if not p or trade and p["club"]==c:continue
            x,_=design(s,pid,trade,prior)
            samples.append((y,trade,x,CLUBS.index(c),CLUBS.index(p["club"])))
    weights,tables=zip(*(evaluate(samples,t) for t in [False,True]))
    files=sorted(d.cache.glob("transactions-2026-*.json"))
    events={(e["id"],(e.get("person") or {}).get("id")):e for file in files
            for e in json.loads(file.read_bytes())["transactions"]}
    s["events"]=sorted(d.timeline(events.values(),2026))
    if not s["events"] or s["events"][-1][0]<"2026-10-20":
        raise ValueError("November baseline requires July through October transactions")
    profiles={}
    for pid,p in s["people"].items():
        x,raw=design(s,pid,False,prior)
        profiles[pid]=[p["club"],[[round(v,6) for v in row]+[round(r[3]),r[6],r[8],r[9],-r[1]] for row,r in zip(x,raw)]]
    print(len(profiles))
    (folder/"landing-2026.json").write_text(json.dumps([weights,tables,profiles],separators=(",",":")))

if __name__=="__main__":build()
