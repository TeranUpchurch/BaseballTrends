"""Replay a July 1 trade board with no end-of-season performance or standings."""
import json, math
from collections import defaultdict
import numpy as np
from collect_lab import CACHE
from intel_seasons import read,folder
from refresh_daily import SLUGS
from winter_lab import logistic

CUTOFF={2021:"07-30",2022:"08-02",2023:"08-01",2024:"07-30",2025:"07-31",2026:"08-03"}
def standings(y,records=None):
    if records is None:records=json.loads((CACHE/f"standing-{y}.json").read_bytes())["records"]
    rng=np.random.default_rng(y)
    teams={}
    sims=5000
    for lg in [103,104]:
        winners=[]
        scores=[]
        clubs=[]
        for div in records:
            if div["league"]["id"]!=lg:continue
            sample=[]
            for t in div["teamRecords"]:
                c=t["team"]["id"]
                w,l=t["wins"],t["losses"]
                if w+l>120 or w+l<60:raise ValueError("Not a midyear record")
                # Stabilize win rates and allow uncertainty in rest-of-season talent.
                draw=rng.beta(w+35,l+35,sims)
                sample.append(w+rng.binomial(162-w-l,draw)+rng.random(sims))
                clubs.append(c)
                teams[c]=[w,l]
            winners.append(np.argmax(sample,axis=0)+len(scores))
            scores.extend(sample)
        mask=np.zeros((15,sims),dtype=bool)
        mask[winners,np.arange(sims)]=True
        remaining=np.where(mask,-1,scores)
        mask[np.argsort(remaining,axis=0)[-(2 if y==2021 else 3):],np.arange(sims)]=True
        for c,p in zip(clubs,mask.mean(1)):teams[c].append(round(float(p),4))
    return teams

def season(y):
    rates=standings(y)
    moves={}
    for fn in sorted((folder.parent).glob(f"transactions-{y}-07-*.json")):
        for t in json.loads(fn.read_bytes())["transactions"]:
            date=max(t["date"],t.get("effectiveDate") or t["date"])
            pid=(t.get("person") or {}).get("id")
            if t.get("typeDesc")=="Trade" and f"{y}-07-01"<date<=f"{y}-{CUTOFF[y]}":
                moves[pid,t.get("fromTeam",{}).get("id")]=t.get("toTeam",{}).get("id")
    stats={}
    for side in ["hitting","pitching"]:
        obj=json.loads((CACHE/f"mid-{y}-{side}.json").read_bytes())["stats"][0]
        assert len(obj["splits"])==obj["totalSplits"]
        for row in obj["splits"]:
            pid=row["player"]["id"]
            s=row["stat"]
            hit=side=="hitting"
            n=s.get("plateAppearances" if hit else "battersFaced",0)
            if not n or n<=stats.get(pid,[0])[0]:continue
            starter=int(not hit and s["gamesStarted"]*2>=s["gamesPitched"])
            quality=(s["totalBases"]+s["baseOnBalls"])/n if hit else (s["strikeOuts"]-s["baseOnBalls"])/n
            stats[pid]=[n,starter,max(-2,min(2,(quality-(.5 if hit else .14))/.12))*n/(n+80)]
    result=[]
    for c,(w,l,p) in rates.items():
        for r in json.loads((CACHE/f"july-{y}-{c}.json").read_bytes())["roster"]:
            pid=r["person"]["id"]
            status=r["status"]["code"]
            n,sp,q=stats.get(pid,[0,0,0])
            pitching=int(r["position"]["type"]=="Pitcher")
            usage=min(n/250,2)
            design=[1,pitching,sp,int(status=="A"),int(status=="RM"),usage,q,p,w/(w+l),p*usage,p*q]
            club=moves.get((pid,c))
            result.append((pid,c,design,int(club in SLUGS)))
    from collections import Counter
    count=Counter(r[0] for r in result)
    return rates,[r for r in result if count[r[0]]==1]

def build():
    data={y:season(y) for y in CUTOFF}
    for name,end in [("profile",7),("standings",9),("pressure",11)]:
        scores=[]
        for y in range(2022,2027):
            prev=[r for i,(_,rows) in data.items() if i<y for r in rows]
            w=logistic(np.array([r[2][:end] for r in prev]),np.array([r[3] for r in prev]),.015)
            rows=data[y][1]
            z=np.array([r[2][:end] for r in rows])@w
            t=np.array([r[3] for r in rows])
            auc=np.mean([np.mean(v>z[t==0])+.5*np.mean(v==z[t==0]) for v in z[t==1]])
            top=sum(np.clip((100-sum(z>v+1e-9))/sum(abs(z-v)<1e-9),0,1) for v in z[t==1])
            scores.append([len(t),sum(t),auc,top])
        print(name,np.round(np.mean(scores,0),4),np.sum(scores,0).round(3),scores[-1])
    # Do not refit the displayed historical test board with the 2026 labels.
    return dict(teams=data[2026][0],players={pid:[c,*[round(float(n),4) for n in x],m] for pid,c,x,m in data[2026][1]},
                weights=[round(float(v),6) for v in w])
if __name__=="__main__":
    (CACHE/"deadline.json").write_text(json.dumps(build(),separators=(",",":")))
