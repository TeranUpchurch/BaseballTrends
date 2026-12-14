"""Reconstruct 29-destination choices at each deadline and winter."""
from datetime import date,timedelta
import json,subprocess
from functools import lru_cache
from deadline import standings
from destinations import zone
import time
from collections import defaultdict,Counter
import numpy as np
from deadline import CUTOFF,CACHE,season,folder
from destinations import CODES,SLUGS,standard
from winter_lab import ranks,logistic
from intel_seasons import read
from intel_study import targets
from winter_market import signals, VARIANTS

CLUBS=sorted(SLUGS)
def moves(y):
    rows=set()
    for fn in folder.parent.glob(f"transactions-{y}-07-*.json"):
        for t in json.loads(fn.read_bytes())["transactions"]:
            stamp=max(t["date"],t.get("effectiveDate") or t["date"])
            if t["typeDesc"]!="Trade" or not f"{y}-07-01"<stamp<=f"{y}-{CUTOFF[y]}":continue
            src=t.get("fromTeam",{}).get("id")
            dst=t.get("toTeam",{}).get("id")
            pid=(t.get("person") or {}).get("id")
            if src in CLUBS and dst in CLUBS and src!=dst and pid:rows.add((stamp,pid,src,dst))
    return sorted(rows)

@lru_cache(None)
def odds(day):
    file=CACHE/f"fg-odds-{day}.html"
    if not file.exists():
        subprocess.run(["curl.exe","-LfSs","--max-time","35",
                        f"https://www.fangraphs.com/standings/playoff-odds?date={day}&season={day[:4]}","-o",str(file)],check=True)
    obj=json.JSONDecoder().raw_decode(file.read_text(encoding="utf8").split('__NEXT_DATA__" type="application/json">')[1])[0]
    query=next(q for q in obj["props"]["pageProps"]["dehydratedState"]["queries"] if q["queryKey"][:2]==["playoff-odds",day])
    data={CODES[r["abbName"]]:[r["W"],r["L"],min(1,max(0,r["endData"]["poffTitle"])),r["endData"]["rosW"],r["WCGB"],r["GB"]] for r in query["state"]["data"]}
    if sorted(data)!=CLUBS or not all(60<w+l<120 and 0<=p<=1 for w,l,p,*_ in data.values()):raise ValueError(day)
    return data

def prior(stamp):return (date.fromisoformat(stamp)-timedelta(days=1)).isoformat()

def acquire():
    days=Counter(prior(m[0]) for y in CUTOFF for m in moves(y))
    from fetch_current import fetch,API
    for day,count in days.most_common():
        fetch(CACHE,(f"pre-{day}.json",API+f"standings?leagueId=103,104&season={day[:4]}&date={day}"))
        if not (CACHE/f"fg-odds-{day}.html").exists():
            odds(day)
            time.sleep(3)

@lru_cache(None)
def pressure(day):
    y=int(day[:4])
    records=json.loads((CACHE/f"pre-{day}.json").read_bytes())["records"]
    rates=standings(y,records)
    if sorted(rates)!=CLUBS:raise ValueError(day)
    for division in records:
        for t in division["teamRecords"]:
            row=rates[t["team"]["id"]]
            row.append((t["runsScored"]-t["runsAllowed"])/sum(row[:2]))
    return rates

def summer(y,archived=False):
    _,rows=season(y)
    people={pid:[c,x] for pid,c,x,_ in rows}
    pos={}
    for c in CLUBS:
        for r in json.loads((CACHE/f"july-{y}-{c}.json").read_bytes())["roster"]:
            pid=r["person"]["id"]
            if pid not in people:continue
            x=people[pid][1]
            pos[pid]=("Starter" if x[2] else "Reliever") if x[1] else zone(r["position"]["abbreviation"])
    workload=Counter()
    for pid,(club,x) in people.items():workload[club,pos[pid]]+=x[5]
    events=moves(y)
    seen=set()
    for stamp,pid,src,dst in events:
        if pid in seen or pid not in people or src!=people[pid][0]:continue
        seen.add(pid)
        x=people[pid][1]
        day=prior(stamp)
        rates=pressure(day)
        rates={c:v.copy() for c,v in rates.items()}
        if archived:
            if not (CACHE/f"fg-odds-{day}.html").exists():continue
            dated=odds(day)
            for c,r in rates.items():
                if r[:2]!=dated[c][:2]:raise ValueError(f"Record mismatch for {day} {c}")
                r[2]=dated[c][2]
        recent=Counter()
        for when,who,a,b in events:
            if when>=stamp:break
            if who in people:
                recent[b]+=1
                recent[a]-=1
        yield case(y,stamp,pid,src,dst,rates,workload,pos[pid],x[5],x[6],recent,True)

def winter(y):
    s=read(y)
    workload=Counter()
    for p in s["people"].values():workload[p["club"],p["pos"]]+=p["n"]
    records=json.loads((folder.parent/f"stand-{y}.json").read_bytes())["records"]
    rates={t["team"]["id"]:[t["wins"],t["losses"],None,0] for div in records for t in div["teamRecords"]}
    for pid,(trade,dst,src) in targets(s).items():
        p=s["people"].get(pid)
        if not trade or not p or src not in CLUBS or src==dst:continue
        stamp=next(t for t,_,i,k,c,_ in s["events"] if i==pid and t>=f"{y}-11-01" and k=="Trade" and c==dst)
        year,x,target,meta,clubs=case(y,stamp,pid,src,dst,rates,workload,p["pos"],min(2,p["n"]/500),0,Counter(),False)
        yield year,signals(s,pid,src,clubs,x),target,meta,clubs

def case(y,stamp,pid,src,dst,rates,workload,pos,volume,quality,recent,summer):
    clubs=[c for c in CLUBS if c!=src]
    need=standard([-workload[c,pos] for c in clubs])
    w,l,p,_=rates[src]
    seller_record=1-w/(w+l)
    seller=1-(p if summer else w/(w+l))
    inputs=[]
    for c,n in zip(clubs,need):
        w,l,p,margin=rates[c]
        record=w/(w+l)
        if p is None:p=record
        inputs.append([n,record,p,4*p*(1-p),seller*p,n*p,volume*p,quality*p,
                       recent[c],margin,(.1<p<.95)*1.,n*record,seller*record,volume*record])
    x=np.array([standard(col) for col in zip(*inputs)]).T
    x[:,4]=x[:,2]*seller
    x[:,6]=x[:,2]*volume
    x[:,7]=x[:,2]*quality
    x[:,12]=x[:,1]*seller_record
    x[:,13]=x[:,1]*volume
    return y,x,clubs.index(dst),[stamp,pid,src,dst],clubs

def paired_check(data, report, labels, end):
    """Approximate deal clusters using the same day and unordered club pair."""
    test = [row for row in data if row[0] == end]
    n = len(test)
    clusters = defaultdict(list)
    for i, (_, _, _, (day, _, src, dst), _) in enumerate(test):
        clusters[day, min(src, dst), max(src, dst)].append(i)
    actual = np.array([row[2] for row in test])
    count = len(clusters)
    draws = np.random.default_rng(29).multinomial(count, [1 / count] * count, size=10000)
    weights = draws @ np.array([[i in ids for i in range(n)] for ids in clusters.values()])
    weights = weights / weights.sum(axis=1, keepdims=True)
    print("Latest winter, paired first-place difference vs need in percentage points,", count, "clusters")
    hits = [ranks(np.array(z[-n:]), actual)[:, 0] for _, z in report]
    for label, scores in zip(labels, hits):
        delta = 100 * (scores - hits[0])
        print(label, round(delta.mean(), 2), np.percentile(weights @ delta, [2.5, 97.5]).round(2))


def study(data,is_summer):
    years,x,y=map(np.array,zip(*(r[:3] for r in data)))
    variants={"Need":[0],"Record":[1],"Need + record":[0,1],"Record interactions":[0,1,11,12,13]}
    if is_summer:
        variants.update({"Odds":[2],"Bubble":[3],"Need + odds":[0,2],"Playoff race":[0,2,3,5],
                         "Buyers":[0,1,2,3,4,5,6,7],"Momentum":[0,1,2,3,5,8,9],"Active buyers":[0,2,8],
                         "Market":[0,2,3,8,10],"Team strength":[0,1,9],"Full":list(range(14))})
    else:
        variants.update(VARIANTS)
    end=max(years)
    report=[]
    for k,(label,cols) in enumerate(variants.items()):
        candidates=[]
        for penalty in [.1,.5,2.,8.]:
            scores=[]
            logits=[]
            for yr in range(2022,end+1):
                a,b=years<yr,years==yr
                features=x[:,:,cols]
                weights=logistic(features[a],y[a],penalty)
                z=features[b]@weights
                scores.extend(ranks(z,y[b]))
                logits.extend(z)
            scores=np.array(scores)
            early=years[years>2021]<end
            summary=[[int(sum(m)),*np.round(scores[m].mean(0),6).tolist()] for m in [early,~early,years[years>2021]>0]]
            for yr in range(2022,end+1):
                m=years[years>2021]==yr
                summary.append([int(sum(m)),*np.round(scores[m].mean(0),6).tolist()])
            candidates.append((summary[0][-1],summary,logits,penalty))
        _,stats,z,pen=min(candidates,key=lambda v:v[0])
        print(label,pen,*(np.round([r[1],r[2],r[4]],3) for r in stats),flush=True)
        report.append((stats,z))
    winner=max(range(len(report)),key=lambda j:(report[j][0][0][1],-report[j][0][0][5]))
    print("earlier top-one winner",list(variants)[winner])
    if not is_summer:
        paired_check(data,report,variants,end)
    detail=[]
    for (_,_,target,meta,clubs),z in zip([r for r in data if r[0]>2021],report[winner][1]):
        stamp,pid,src,dst=meta
        ranked=sorted(zip(clubs,z),key=lambda t:(-t[1],t[0]))
        rank=round(1+sum(z>z[target]+1e-9)+(sum(abs(z-z[target])<1e-9)-1)/2,2)
        detail.append([int(stamp.replace("-","")),pid,src,dst,rank,*[c for c,_ in ranked[:5]]])
    return dict(scores=[v[0] for v in report],winner=winner,rows=detail)

def player_names(result):
    ids={r[1] for market in ("summer","winter") for r in result[market]["rows"]}
    names={}
    for y in CUTOFF:
        for c in CLUBS:
            for row in json.loads((CACHE/f"july-{y}-{c}.json").read_bytes())["roster"]:
                player=row["person"]
                if player["id"] in ids:names[str(player["id"])]=player["fullName"]
        if y<2026:
            for role in ("hitting","pitching"):
                for row in json.loads((folder.parent/f"{y}-{role}.json").read_bytes())["stats"][0]["splits"]:
                    player=row["player"]
                    if player["id"] in ids:names[str(player["id"])]=player["fullName"]
    return names

def build():
    result={}
    for name,fn,end in [("summer",summer,2026),("winter",winter,2025)]:
        data=[row for y in range(2021,end+1) for row in fn(y)]
        print(name,Counter(r[0] for r in data),flush=True)
        result[name]=study(data,name=="summer")
    if all((CACHE/f"fg-odds-{prior(row[0])}.html").exists() for y in CUTOFF for row in moves(y)):
        archived=[r for y in CUTOFF for r in summer(y,True)]
        print("Matched archive")
        result["archive"]=study(archived,True)
    result["dates"]={str(int(day.replace("-",""))):[pressure(day)[c][:3] for c in CLUBS]
                     for day in sorted({prior(m[0]) for y in CUTOFF for m in moves(y)})}
    if "archive" in result:
        for key,rows in result["dates"].items():
            day=f"{key[:4]}-{key[4:6]}-{key[6:]}"
            for c,row in zip(CLUBS,rows):row.append(round(odds(day)[c][2],6))
    result["names"]=player_names(result)
    (CACHE/"destinations.json").write_text(json.dumps(result,separators=(",",":")))

if __name__=="__main__":
    import sys
    if "--collect" in sys.argv:acquire()
    build()
