"""Replay destination choice with 29 alternatives. Standard library only."""
import json
import math
import sys
from collections import Counter, defaultdict
from datetime import date, timedelta
from statistics import mean
from backtest import cache, profiles, stats_jobs, transaction_jobs, download_all, API, SLUGS
from build_current import norm
from build_preview import percentile
from refresh_daily import next_data

CODES=dict(zip("LAA ARI BAL BOS CHC CIN CLE COL DET HOU KCR LAD WSN NYM OAK PIT SDP SEA SFG STL TBR TEX TOR MIN PHI ATL CHW MIA NYY MIL".split(),sorted(SLUGS)))
CODES["ATH"]=133
FEATURES="depth workload quality payroll expensive projected wins contender arrivals filled loss fit".split()

def jobs(y):
    return stats_jobs(y)+[
        (f"budgets-{y}.html",f"https://www.fangraphs.com/roster-resource/breakdowns/payroll?season={y}"),
        (f"stand-{y}.json",API+f"standings?leagueId=103,104&season={y}&standingsTypes=regularSeason")]

def history(y):
    packages=list(transaction_jobs(date(y,7,1),date(y,10,31)))+list(transaction_jobs(date(y,11,1),date(y+1,2,28)))
    download_all(cache,jobs(y)+packages+[(f"market-{y+1}.html",f"https://www.fangraphs.com/roster-resource/free-agent-tracker?season={y+1}")])
    events={(e["id"],(e.get("person") or {}).get("id")):e for name,_ in packages for e in json.loads((cache/name).read_bytes())["transactions"]}
    return events.values(),next_data(cache/f"market-{y+1}.html","roster-resource/free-agent-tracker/data")

def zone(pos):
    return "OF" if pos in ("LF","CF","RF") else pos

def read_season(y,tracker):
    lines=profiles(y)
    budgets={CODES[x["AbbName"]]:x["EstPayrollCurrent"]/1e6 for x in next_data(cache/f"budgets-{y}.html","roster-resource/breakdowns/payroll")}
    wins={t["team"]["id"]:t["wins"] for d in json.loads((cache/f"stand-{y}.json").read_bytes())["records"] for t in d["teamRecords"]}
    if set(budgets)!=set(SLUGS) or set(wins)!=set(SLUGS):raise ValueError("Incomplete club context")
    prices=defaultdict(list)
    for x in tracker:
        prices[norm(x["playerName"])].append(x.get("med_aav"))
    people={}
    for name,_ in stats_jobs(y):
        for row in json.loads((cache/name).read_bytes())["stats"][0]["splits"]:
            pid=row["player"]["id"]
            if pid not in lines:continue
            club,role,n,values=lines[pid]
            bat=role=="Hitter"
            if bat!=("hitting" in name):continue
            pos=zone(row.get("position",{}).get("abbreviation")) if bat else role
            if pos in ("X","P",None):pos=role
            raw=row["stat"]
            try: quality=float(raw["ops"]) if bat else -float(raw["era"])
            except (ValueError,KeyError):quality=.72 if bat else -4.3
            label=norm(row["player"]["fullName"])
            people[pid]=dict(club=club,role=role,n=n,pos=pos,quality=quality,values=values,label=label)
    names=Counter(p["label"] for p in people.values())
    for role in ("Starter","Reliever","Hitter"):
        cohort=[p for p in people.values() if p["role"]==role]
        cols=list(map(sorted,zip(*(p["values"] for p in cohort))))
        for p in cohort:
            label=p["label"]
            salary=prices[label][0] if names[label]==len(prices[label])==1 else None
            p["price"]=salary/1e6 if salary and salary>0 else None
            p["ranks"]=[percentile(v,col) for v,col in zip(p["values"],cols)]
    return people,budgets,wins

def timeline(events,y):
    for e in events:
        kind=e["typeDesc"]
        if kind not in {"Signed as Free Agent","Trade","Claimed Off Waivers","Declared Free Agency","Released","Retired"}:continue
        stamp=max(e["date"],e.get("effectiveDate") or e["date"])
        if stamp<f"{y}-07-01":continue
        club=e.get("toTeam",{}).get("id")
        source=e.get("fromTeam",{}).get("id")
        if club not in SLUGS and source not in SLUGS:continue
        yield stamp,e["id"],(e.get("person") or {}).get("id") or 0,kind,club or 0,source or 0

def context(season,events,cutoff,y):
    people,budgets,wins=season
    members={pid:p["club"] for pid,p in people.items()}
    start=(date.fromisoformat(cutoff)-timedelta(days=120)).isoformat()
    arrivals=Counter()
    filled=Counter()
    lost=Counter()
    for stamp,_,pid,kind,club,source in events:
        if stamp>=cutoff:break
        if pid not in people:continue
        pos=people[pid]["pos"]
        joined=kind in ("Signed as Free Agent","Trade","Claimed Off Waivers") and club in SLUGS
        if joined and stamp>=start:
            arrivals[club]+=1
            filled[club,pos]+=1
        if stamp>=f"{y}-10-01":
            old=members.pop(pid,None)
            if old and (not joined or club!=old):lost[old,pos]+=1
            if joined:members[pid]=club
    positions=defaultdict(list)
    roles=defaultdict(list)
    for pid,club in members.items():
        p=people[pid]
        positions[club,p["pos"]].append((pid,p))
        roles[club,p["role"]].append((pid,p))
    return positions,roles,arrivals,filled,lost

def standard(col):
    mu=sum(col)/len(col)
    scale=math.sqrt(sum((v-mu)**2 for v in col)/len(col))
    return [max(-3,min(3,(v-mu)/(scale or 1))) for v in col]

def features(season,state,pid,*,all_clubs=False):
    people,budgets,wins=season
    positions,roles,arrivals,filled,lost=state
    p=people[pid]
    pos=p["pos"]
    clubs=[c for c in sorted(SLUGS) if all_clubs or c!=p["club"]]
    rows=[]
    for c in clubs:
        same=[q for i,q in positions[c,pos] if i!=pid]
        peers=[q for i,q in roles[c,p["role"]] if i!=pid]
        usage=sum(q["n"] for q in same)
        baseline=.72 if p["role"]=="Hitter" else -4.3
        quality=(sum(q["quality"]*q["n"] for q in same)+baseline*300)/(usage+300)
        fit=50
        if len(peers)>=3:
            fit=100-sum(abs(sum(q["ranks"][i] for q in peers)/len(peers)-v) for i,v in enumerate(p["ranks"]))/3
        rows.append([-len(same),-usage,-quality,budgets[c],0,0,wins[c],0,arrivals[c],filled[c,pos],lost[c,pos],fit])
    cols=[standard(col) for col in zip(*rows)]
    # Salary matters through its interaction with payroll and competitiveness.
    # Missing crowd estimates are neutral, not zero-dollar contracts.
    tier=min(3,(p["price"]-10)/10) if p["price"] else 0
    cols[4]=[v*tier for v in cols[3]]
    cols[5]=[v*int(bool(p["price"])) for v in cols[3]]
    cols[7]=[v*tier for v in cols[6]]
    return clubs,list(zip(*cols)),rows

def cases(y,extended=False):
    events,tracker=history(y)
    season=read_season(y,tracker)
    people=season[0]
    ordered=sorted(timeline(events,y))
    seen=set()
    day=None
    for stamp,_,pid,kind,dest,_ in ordered:
        if not f"{y}-11-01"<=stamp<=f"{y+1}-02-28" or kind not in ("Signed as Free Agent","Trade"):continue
        if pid not in people or pid in seen or dest not in SLUGS:continue
        seen.add(pid)
        trade=kind=="Trade"
        original=people[pid]["club"]
        if day!=stamp:
            state=context(season,ordered,stamp,y)
            day=stamp
        clubs,x,_=features(season,state,pid)
        if extended:
            from winter import signals
            x=signals(x,people[pid],trade)
        yield (y,trade,people[pid]["price"],x,clubs.index(dest) if dest!=original else -1)

def dot(a,b):
    return sum(map(float.__mul__,a,b))

def softmax(logits):
    peak=max(logits)
    raw=[math.exp(v-peak) for v in logits]
    total=sum(raw)
    return [v/total for v in raw]

def train(data,indices,penalty=.25,width=12,steps=20,rate=.28):
    # Ridge-regularized conditional logit, one choice among the eligible clubs.
    sample=[([[float(row[i]) for i in indices] for row in x],target) for _,_,_,x,target in data if target>=0]
    w=[0.0]*len(indices)
    for _ in range(steps):
        grad=[0.0]*len(indices)
        for x,target in sample:
            pr=softmax([dot(w,row) for row in x])
            for i,col in enumerate(zip(*x)):
                grad[i]+=x[target][i]-dot(pr,col)
        w=[v+rate*(g/len(sample)-penalty*v) for v,g in zip(w,grad)]
    return [w[indices.index(i)] if i in indices else 0.0 for i in range(width)]

def boosted(data,export=False):
    """Shallow gradient boosting on within-choice residuals with shrinkage."""
    sample=[(x,t) for _,_,_,x,t in data if t>=0]
    rows=[v for x,_ in sample for v in x]
    splits=[(k,c,[i for i,v in enumerate(rows) if v[k]<=c])
            for k in range(len(FEATURES)) for c in (-1,-.5,0,.5,1)]
    splits=[(k,c,ids) for k,c,ids in splits if 60<len(ids)<len(rows)-60]
    pred=[0.]*len(rows)
    trees=[]
    for step in range(25):
        residual=[]
        for j,(_,t) in enumerate(sample):
            pr=softmax(pred[j*29:(j+1)*29])
            residual.extend(int(i==t)-q for i,q in enumerate(pr))
        def improvement(split):
            ids=split[2]
            total=sum(map(residual.__getitem__,ids))
            return total**2*(1/(len(ids)+150)+1/(len(rows)-len(ids)+150))
        k,c,ids=max(splits,key=improvement)
        total=sum(map(residual.__getitem__,ids))
        left=3*total/(len(ids)+150)
        right=-3*total/(len(rows)-len(ids)+150)
        trees.append((k,c,left,right))
        pred=[v+(left if row[k]<=c else right) for v,row in zip(pred,rows)]
    if export:return trees
    return lambda row:sum(left if row[k]<=c else right for k,c,left,right in trees)


def evaluate(data,w):
    scores=[]
    for y,trade,price,x,target in data:
        if target<0:continue
        logits=[w(row) if callable(w) else dot(w,[float(v) for v in row]) for row in x]
        ahead=sum(v>logits[target] for v in logits)
        tied=sum(v==logits[target] for v in logits)
        scores.append([min(1,max(0,k-ahead)/tied) for k in [1,5,10]]+[ahead+(tied+1)/2,-math.log(softmax(logits)[target])])
    return scores

variants={"needs":[0,1,2,10],"budget":[3,4,5,6,7],"activity":[8,9,10],"combined":list(range(12)),
          "no_salary":[0,1,2,3,6,8,9,10,11],"no_price":[1,3,6,8,9],"demand":[0,1,2,8,9,10],"pay_need":[1,3,4,5,6],"core":[1,3,4,5,6,8,9,10],"demandFit":[0,1,2,8,9,10,11],"compact":[1,3,4,5,6,8,9],"fit":None}
def fit(data,key):
    return train(data,variants[key]) if key!="fit" else [0.0]*11+[1.0]

def report(scores):
    return " ".join(f"{mean(col)*(100 if i<3 else 1):.3f}" for i,col in enumerate(zip(*scores)))


# Release parameters rounded from --test. The pooled model borrows signing data
# for trade scenarios. Only the compact signing model was selected before test.
SIGN=[0.,.179990,0.,.023410,.202522,.096672,-.116193,0.,.034119,.026855,0.,0.]
POOLED=[0.,.205098,0.,.005125,.162858,.078975,-.047022,0.,.035398,.042181,0.,0.]


def forecast(season,state,pid,trade,*,all_clubs=False):
    p=season[0][pid]
    clubs,design,raw=features(season,state,pid,all_clubs=all_clubs)
    model=POOLED if trade else SIGN
    rows=[]
    for club,x,row in zip(clubs,design,raw):
        terms=[a*b for a,b in zip(model,x)]
        # Do not project a free agent contract for an under-contract trade.
        contributions=[terms[1],terms[3]+(0 if trade else terms[4]+terms[5]),terms[6],terms[8]+terms[9]]
        rows.append([club,*[round(v*10000) for v in contributions],round(row[3]),row[6],row[8],row[9],-row[1]])
    return dict(position=p["pos"],previous=p["club"],price=None if trade else p["price"],teams=rows)


def attach_forecasts(snapshot,events,tracker,*,offline=False):
    season=snapshot["season"]
    if season!=2026:raise ValueError("Revalidate destination model for new season")
    if not offline:download_all(cache,jobs(season))
    data=read_season(season,tracker)
    cutoff=(date.fromisoformat(snapshot["dates"][-1])+timedelta(days=1)).isoformat()
    ordered=sorted(timeline(events,season))
    state=context(data,ordered,cutoff,season)
    for p in snapshot["players"]:
        p.pop("forecast",None)
        pid=p["id"]
        if not p.get("previousMLB") or pid not in data[0] or not p["discoverable"]:continue
        if not p["free"] and (not p["activeRoster"] or p["org"]!=p["previousMLB"]):continue
        p["forecast"]=forecast(data,state,pid,not p["free"])
    from accuracy import record
    record(snapshot,data,state,ordered)


if __name__=="__main__":
    data=[r for y in range(2021,2026 if "--test" in sys.argv else 2025) for r in cases(y)]
    for y in sorted(set(r[0] for r in data)):
        sub=[r for r in data if r[0]==y]
        print(y,"signings returns trades moversWithPrice",sum(not r[1] for r in sub),sum(r[4]<0 for r in sub),sum(r[1] for r in sub),sum(r[2]!=None and r[4]>=0 for r in sub),flush=True)
    for key in (["trees"] if "--trees" in sys.argv else variants):
        for trades in [False,True]:
            scores=[]
            for y in ([2025] if "--test" in sys.argv else range(2022,2025)):
                training=[r for r in data if r[0]<y and (trades or not r[1])]
                test=[r for r in data if r[0]==y and r[1]==trades]
                scores+=evaluate(test,boosted(training) if key=="trees" else fit(training,key))
            print(key,"trade" if trades else "FA",len(scores),report(scores),flush=True)

    if "--test" in sys.argv and "--trees" not in sys.argv:
        for trades,key in [(False,"compact"),(True,"activity"),(True,"compact")]:
            chosen=[r for r in data if trades or not r[1]]
            weights=fit([r for r in chosen if r[0]<2025],key)
            print("Live weights",key,[round(x,6) for x in fit(chosen,key)])
            hold=[r for r in data if r[0]==2025 and r[1]==trades and r[4]>=0]
            metrics=evaluate(hold,weights)
            paired=list(zip(metrics,evaluate(hold,fit([], "fit"))))
            print("wins and losses",sum(a[1]>b[1] for a,b in paired),sum(a[1]<b[1] for a,b in paired))
            print("price available",report([m for m,r in zip(metrics,hold) if r[2]]))
