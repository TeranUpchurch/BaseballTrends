"""Replay first MLB-reported winter signings and trades with pre-winter lines."""
from collections import defaultdict
from datetime import date
import json
from statistics import mean
from pathlib import Path
from refresh_daily import transaction_jobs,download_all,API,SLUGS
from build_preview import percentile

cache=Path(__file__).resolve().parents[1]/"data/backtest"

def stats_jobs(year):
    return [(f"{year}-{side}.json",API+f"stats?stats=season&group={side}&sportIds=1&season={year}&playerPool=ALL&gameType=R&limit=30000") for side in ("hitting","pitching")]

def profiles(year,folder=cache):
    rows={}
    for name,_ in stats_jobs(year):
        lines=json.loads((folder/name).read_bytes())["stats"][0]
        assert lines["totalSplits"]==len(lines["splits"])
        for row in lines["splits"]:
            s=row["stat"]
            pitcher="pitching" in name
            n=s.get("battersFaced" if pitcher else "plateAppearances",0)
            if n<100 or row["numTeams"]!=1: continue
            club=row["team"]["id"]
            if club not in SLUGS:continue
            role=("Starter" if 2*s["gamesStarted"]>=s["gamesPitched"] else "Reliever") if pitcher else "Hitter"
            power=s["homeRuns"]/n if pitcher else (s["totalBases"]-s["hits"])/s["atBats"]
            pid=row["player"]["id"]
            if pid not in rows or rows[pid][2]<n:
                rows[pid]=(club,role,n,[s["baseOnBalls"]/n,s["strikeOuts"]/n,power])
    return rows

def moves(year):
    jobs=transaction_jobs(date(year,11,1),date(year+1,2,28))
    events={e["id"]:e for name,_ in jobs for e in json.loads((cache/name).read_bytes())["transactions"]}
    seen=set()
    for e in sorted(events.values(),key=lambda e:(e["date"],e["id"])):
        kind=e["typeDesc"]
        team=e.get("toTeam",{}).get("id")
        pid=e.get("person",{}).get("id")
        if not pid or pid in seen or team not in SLUGS or kind not in ("Trade","Signed as Free Agent"):continue
        if not f"{year}-11-01"<=e["date"]<=f"{year+1}-02-28":continue
        seen.add(pid)
        yield pid,team,kind

def replay(year):
    rows=profiles(year)
    groups=defaultdict(dict)
    ranks={}
    for role in ("Starter","Reliever","Hitter"):
        cohort={p:v for p,(club,r,n,v) in rows.items() if r==role}
        columns=list(map(sorted,zip(*cohort.values())))
        for p,values in cohort.items():
            ranks[p]=[percentile(x,y) for x,y in zip(values,columns)]
            groups[role,rows[p][0]][p]=ranks[p]
    for pid,actual,kind in moves(year):
        if pid not in rows:continue
        previous,role,_,_=rows[pid]
        trade=kind=="Trade"
        scores={}
        for club in SLUGS:
            if trade and club==previous:continue
            peers=[v for p,v in groups[role,club].items() if p!=pid]
            if len(peers)<3:continue
            center=list(map(mean,zip(*peers)))
            gap=[abs(x-y) for x,y in zip(center,ranks[pid])]
            fit=100-mean(gap)
            near=100-mean(sorted(sum(abs(x-y) for x,y in zip(v,ranks[pid]))/3 for v in peers)[:3])
            scores[club]=dict(fit=fit,nearest=near,walk=-gap[0],strikeout=-gap[1],power=-gap[2],
                              shortage=-len(peers),return_fit=fit+101*(club==previous),
                              return_near=near+101*(club==previous))
        if actual not in scores:continue
        result={}
        for key,val in scores[actual].items():
            ahead=sum(v[key]>val for v in scores.values())
            tied=sum(v[key]==val for v in scores.values())
            result[key]=(ahead+(tied+1)/2,min(1,max(0,5-ahead)/tied),min(1,max(0,10-ahead)/tied))
        result["chance"]=((len(scores)+1)/2,5/len(scores),10/len(scores))
        yield trade,actual==previous,result

def attach_previous(snapshot):
    """Use completed-season lines, never post-signing current teams."""
    cache.mkdir(exist_ok=True,parents=True)
    year=snapshot["season"]
    download_all(cache,stats_jobs(year))
    lines=profiles(year)
    for p in snapshot["players"]:
        p.pop("previousMLB",None)
        line=lines.get(p["id"])
        if line and p["role"]==line[1] and p.get("performanceYear")==year and p["level"]=="MLB":
            p["previousMLB"]=line[0]


if __name__=="__main__":
    cache.mkdir(exist_ok=True,parents=True)
    for year in range(2021,2026):
        download_all(cache,stats_jobs(year)+list(transaction_jobs(date(year,11,1),date(year+1,2,28))))
    import sys
    years=[2025] if "--test" in sys.argv else range(2021,2025)
    results=[r for year in years for r in replay(year)]
    for trade in (False,True):
        sample=[r for t,_,r in results if t==trade]
        print("Trades" if trade else "Signings",len(sample),"returning",sum(back for t,back,_ in results if t==trade))
        for k in sample[0]:
            print(k,*[round(mean(r[k][i] for r in sample)*(100 if i else 1),2) for i in range(3)])
