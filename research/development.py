"""Five transitions of role/level-adjusted player development. Offline NumPy study."""
from collections import defaultdict
from statistics import mean
import json,math
import numpy as np
from collect_lab import CACHE
from intel_seasons import read,folder
from refresh_daily import SLUGS
from build_preview import percentile

LEVELS=[1,11,12,13,14,16]
def load(y):
    parents={r["id"]:r.get("parentOrgId",r["id"]) for r in json.loads((CACHE/f"teams-{y}.json").read_bytes())["teams"]}
    traits=read(y)["traits"]
    by_id={}
    for j,level in enumerate(LEVELS):
        for hitting in (True,False):
            side="hitting" if hitting else "pitching"
            file=folder/f"{y}-{level}-{side}.json" if j else folder.parent/f"{y}-{side}.json"
            for r in json.loads(file.read_bytes())["stats"][0]["splits"]:
                s=r["stat"]
                n=s.get("plateAppearances" if hitting else "battersFaced") or 0
                pid=r["player"]["id"]
                c=parents.get(r.get("team",{}).get("id"))
                if n<100 or c not in SLUGS or r.get("numTeams")!=1 or not s.get("age"):continue
                merit=n*(1.6 if j==0 else 1)
                if pid in by_id and by_id[pid][0]>=merit:continue
                if hitting:
                    if not s["atBats"]:continue
                    values=[s["baseOnBalls"]/n,-s["strikeOuts"]/n,(s["totalBases"]-s["hits"])/s["atBats"],float(s["obp"])]
                    names=["hard_hit_percent","exit_velocity_max","xwoba"]
                else:
                    values=[-s["baseOnBalls"]/n,s["strikeOuts"]/n,-s["homeRuns"]/n,(s["strikeOuts"]-s["baseOnBalls"])/n]
                    names=["fastball_velo","whiff_percent","chase_percent"]
                role=0 if hitting else 1 if s["gamesStarted"]*2>=s["gamesPitched"] else 2
                by_id[pid]=[merit,c,j,role,int(s["age"]),n,values,[traits.get(pid,{}).get(k) if not j else None for k in names]]
    cohorts=defaultdict(list)
    for row in by_id.values():cohorts[row[2],row[3]].append(row)
    for group in cohorts.values():
        columns=list(map(sorted,zip(*(r[6] for r in group))))
        for r in group:
            r[6]=[round(percentile(x,c),1) for x,c in zip(r[6],columns)]+r[7]
    return by_id

def moves():
    out=set()
    for pid,org,day,kind in json.loads((CACHE.parent/"leadership/history.json").read_bytes()):
        if day>="2021-10-01" and (day[5:]>="10-01" or day[5:]<="03-31"):
            out.add((int(day[:4])+int(day[5:]>="10-01"),pid,org))
    parents={r["id"]:r.get("parentOrgId",r["id"]) for r in json.loads((CACHE/"teams-2026.json").read_bytes())["teams"]}
    for i in range(3):
        for e in json.loads((CACHE/f"winter-26-{i}.json").read_bytes())["transactions"]:
            club=parents.get(e.get("toTeam",{}).get("id"))
            if e.get("typeDesc") in ("Trade","Claimed Off Waivers","Signed as Free Agent") and (e.get("effectiveDate") or e["date"])<="2026-03-31":
                out.add((2026,(e.get("person") or {}).get("id"),club))
    return out

def change(rows,old,new,y,transactions):
    # The club must be the measured destination. Changed clubs require an offseason arrival.
    groups=defaultdict(list)
    for pid,a in old.items():
        b=new.get(pid)
        if not b or b[2]>a[2] or (a[3]==0)!=(b[3]==0):continue
        moved=a[1]!=b[1]
        if moved and (y,pid,b[1]) not in transactions:continue
        for k,(start,end) in enumerate(zip(a[6],b[6])):
            if start is not None and end is not None:
                groups[a[2],a[3],k].append((b[1],int(moved),a[4],a[5],start,end))
    for (level,role,k),group in groups.items():
        if len(group)<25:continue
        club,moved,age,n,start,end=np.array(group).T
        z=(start-50)/30
        age=np.clip((age-np.median(age))/5,-2,2)
        # Compare to same year, starting role and level. Allow regression toward the mean.
        design=np.column_stack([np.ones(len(age)),z,z*z,age,age*age,np.log(n/200),moved])
        expected=design@np.linalg.solve(design.T@design+np.diag([0,1,1,1,1,1,1]),design.T@end)
        for i,(c,m,_,_,v,w) in enumerate(group):
            rows.append((y,int(role>0),min(2,(level+1)//2),k,int(v>=35)+int(v>=65),c,m,round(w-expected[i],2)))

def pool(rows):
    groups=defaultdict(list)
    for y,role,tier,k,band,c,m,value in rows:
        for only in range(m+1):
            for t,b in ((tier,band),(tier,3),(3,band),(3,3)):
                groups[(role,t,k,b,only,c)].append(value)
    return groups

def estimate(values,penalty=25):
    n=len(values)
    return sum(values)/(n+penalty) if n>=4 else 0

def build():
    rows=[]
    events=moves()
    old=load(2021)
    for y in range(2022,2027):
        new=load(y)
        change(rows,old,new,y,events)
        old=new
        print(y,len(rows),flush=True)
    errors=defaultdict(list)
    for y in range(2024,2027):
        trained=pool([r for r in rows if r[0]<y])
        for yr,role,tier,k,band,c,m,residual in rows:
            if y!=yr:continue
            for only in range(m+1):
                combined=0
                for mode,(t,b) in enumerate(((tier,band),(tier,3),(3,band),(3,3))):
                    v=trained[role,t,k,b,only,c]
                    combined+=estimate(v,75)*(.15,.2,.25,.4)[mode]
                    errors[only,mode].append([residual**2,*[(residual-estimate(v,w))**2 for w in (25,75,150)]])
                errors[only,4].append([residual**2,(residual-combined)**2])
    for only,v in errors.items():print("held out",only,len(v),np.sqrt(np.mean(v,axis=0)),flush=True)
    results={}
    for key,values in pool(rows).items():
        if len(values)<4:continue
        code="-".join(map(str,key))
        results[code]=[len(values),round(estimate(values,75),2),round(mean(values),2),round(np.std(values,ddof=1)/math.sqrt(len(values)),2)]
    profiles={pid:[int(a[3]>0),min(2,(a[2]+1)//2),*a[6]] for pid,a in old.items()}
    print("profiles",len(profiles),"groups",len(results),"pairs",sum(r[3]==0 for r in rows),"changed",sum(r[3]==0 and r[6] for r in rows))
    (CACHE/"development.json").write_text(json.dumps(dict(groups=results,profiles=profiles),separators=(",",":")))
if __name__=="__main__":build()
