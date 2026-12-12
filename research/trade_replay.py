"""Re-run historical comparisons using only the completed season before the trades."""
import collections
import json
import math
import statistics
from pathlib import Path

def evaluate(root, deals, season):
    pools = collections.defaultdict(list)
    players = {}
    for file in sorted((root/f"seasonal-{season}").glob("*.json")):
        level,role=file.stem.split("-")
        if level not in ("1","11","12","13","14","16"):continue
        bat=role=="hitting"
        for row in json.loads(file.read_bytes())["stats"][0]["splits"]:
            data=row["stat"]
            n=data.get("plateAppearances" if bat else "battersFaced",0)
            pid=row["player"]["id"]
            if not data.get("age") or n<30:continue
            try:
                performance=float(data["ops"]) if bat else -float(data["era"])
            except (ValueError,KeyError):
                continue
            pools[level,role].append(performance)
            priority=n*(1.6 if level=="1" else 1)
            if pid not in players or priority>players[pid][0]:
                players[pid]=(priority,level,role,n,data["age"],performance)
    summaries={k:(statistics.mean(v),statistics.pstdev(v) or 1) for k,v in pools.items()}
    values={}
    for pid,(_,level,role,n,age,quality) in players.items():
        mean,sd=summaries[level,role]
        z=max(-2,min(2,(quality-mean)/sd))*n/(n+150)
        weight={"1":1,"11":.75,"12":.6,"13":.45,"14":.35,"16":.25}[level]
        size=math.sqrt(n)
        young=max(.45,min(1.5,1+(24-age)*.08))
        values[pid]=(size,size*weight,size*weight*(1+.27*z),size*weight*(1+.27*z)*young)
    observations=[]
    for date,_,_,a,b in deals:
        if date<=str(season)+"-11-01" or any(pid not in values for pid in a+b):continue
        observations.append((date,a,b))
    def rate(rows,j):
        results=[]
        def value(side):return sum(values[p][j] for p in side)
        def distance(a,b):return abs(math.log(value(a)/value(b)))
        for _,a,b in rows:
            base=distance(a,b)
            compare=[distance(a,c) for _,_,c in rows if len(c)==len(b) and set(c).isdisjoint(a+b)]
            if compare:results.append(statistics.mean(1 if d>base else .5 if d==base else 0 for d in compare))
        return [len(results),round(100*statistics.mean(results),1) if results else None]
    split=f"{season+1}-07-01"
    return [[rate(rows,j) for j in range(4)] for rows in
            ([x for x in observations if x[0]<split],[x for x in observations if x[0]>=split])]


if __name__=="__main__":
    import sys
    data=Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).resolve().parents[1]/"data"
    from office import packages
    s=json.loads((data.parent/"preview/current.js").read_text(encoding="utf8").split("=",1)[1].strip().rstrip(";"))
    stage=next(m.parent for m in (data/"refreshes").glob("*/completed.json") if json.loads(m.read_bytes())["completedAt"]==s["refresh"]["completedAt"])
    print(evaluate(data,packages(stage,set(map(int,s["orgs"]))),s["season"]-1))
