"""Forecast one season ahead using previous transitions only. Run offline with NumPy."""
from collections import defaultdict
import json, math
import numpy as np
from mechanics import cohort, moves, CACHE
from development import folder
from refresh_daily import SLUGS

CLUBS=sorted(SLUGS)
MIX=range(20,25)
EFFECT=25  # K minus BB as a percentage of batters faced


def pitchers(year):
    rows={pid:r for pid,r in cohort(year).items() if r[1] and r[4]}
    for r in rows.values():
        r[4].pop(25,None)
    raw=json.loads((folder.parent/f"{year}-pitching.json").read_bytes())
    for r in raw["stats"][0]["splits"]:
        pid=r["player"]["id"]
        if pid not in rows or r.get("numTeams")!=1:continue
        c,role,age,n,v=rows[pid]
        s=r["stat"]
        if n!=s.get("battersFaced") or r.get("team",{}).get("id")!=c:continue
        v.pop(26,None)
        v[EFFECT]=100*(s["strikeOuts"]-s["baseOnBalls"])/n
    return {pid:r for pid,r in rows.items() if EFFECT in r[4] and 26 not in r[4] and any(k<20 for k in r[4])}


def features(r,k):
    _,role,age,n,v=r
    return [v[k],age,math.log(n),int(role==1),v[EFFECT]]


def fit(samples):
    matrix=np.array([s[2] for s in samples])
    avg=matrix.mean(0)
    scale=matrix.std(0).clip(.01)
    def design(x):
        z=np.clip((x-avg)/scale,-4,4)
        return np.column_stack([np.ones(len(z)),z,z[:,0]**2])
    x=design(matrix)
    y=np.array([s[3] for s in samples])
    beta=np.linalg.solve(x.T@x+np.diag([0]+[12]*6),x.T@y)
    residuals=defaultdict(list)
    for (pid,d,_,_),gap in zip(samples,y-x@beta):
        if d:residuals[d].append((pid,gap))
    return lambda batch:design(np.array(batch))@beta,residuals


def normalize(values,k):
    if k in MIX or (k<20 and k%4==3):return np.clip(values,0,100)
    if k==EFFECT:return np.clip(values,-100,100)
    if k%4 in (0,2):return np.maximum(0,values)
    return values


def predict(history,players):
    out=defaultdict(dict)
    for k,rows in history.items():
        ids=[pid for pid,r in players.items() if k in r[4]]
        if len(rows)<30 or not ids:continue
        model,clubs=fit(rows)
        changes=model([features(players[pid],k) for pid in ids])
        for pid,delta in zip(ids,changes):
            start=players[pid][4][k]
            point=start+delta
            values=[point]
            counts=[]
            for club in CLUBS:
                gaps=[gap for other,gap in clubs[club] if other!=pid]
                n=len(gaps)
                counts.append(n)
                values.append(point+(sum(gaps)/(n+30) if n>=3 else 0))
            out[pid][k]=(start,normalize(np.array(values),k),counts)
    for profile in out.values():
        if all(k in profile for k in MIX):
            totals=sum(profile[k][1] for k in MIX)
            for k in MIX:
                profile[k][1][:]*=100/totals
    return out


def radius(errors):
    if len(errors)<20:return None
    return round(float(sorted(errors)[math.ceil(.8*(len(errors)+1))-1]),3)


def build():
    arrivals=moves()
    old=pitchers(2021)
    history=defaultdict(list)
    tests=defaultdict(list)
    for year in range(2022,2027):
        new=pitchers(year)
        forecast=predict(history,old)
        for pid in sorted(old.keys() & new.keys()):
            a,b=old[pid],new[pid]
            club=b[0] if a[0]!=b[0] else 0
            if club and (year,pid,club) not in arrivals:continue
            for k in a[4].keys() & b[4].keys():
                start,end=a[4][k],b[4][k]
                if club and k in forecast[pid]:
                    _,points,_=forecast[pid][k]
                    tests[k].append([year,abs(end-start),abs(end-points[0]),abs(end-points[1+CLUBS.index(club)])])
                history[k].append((pid,club,features(a,k),end-start))
        old=new
    quality={}
    for k,rows in sorted(tests.items()):
        early=radius([r[-1] for r in rows if r[0]<2026])
        hold=[r[-1] for r in rows if r[0]==2026]
        hits=int(sum(v<=early for v in hold)) if early is not None else None
        quality[k]=[len(rows),radius([r[-1] for r in rows]),*np.mean(rows,0)[1:].round(3).tolist(),len(hold),hits]
        print(k,quality[k])
    profiles={}
    for pid,profile in predict(history,old).items():
        profiles[pid]={k:[round(start,3),*values.round(3).tolist(),*counts]
                       for k,(start,values,counts) in profile.items() if k in quality}
    print("Pitchers",len(profiles))
    return dict(quality=quality,profiles=profiles)


if __name__=="__main__":
    (CACHE/"transform.json").write_text(json.dumps(build(),separators=(",",":")))
