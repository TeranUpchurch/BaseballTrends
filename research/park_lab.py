"""Season contact shapes and descriptive venue effects. No raw rows in the export."""
import csv, gzip, math, json
from collections import Counter,defaultdict
from collect_lab import CACHE
from refresh_daily import SLUGS

CODES="laa ari bal bos chc cin cle col det hou kc lad wsh nym oak pit sd sea sf stl tb tex tor min phi atl cws mia nyy mil".split()
CLUBS=sorted(SLUGS)
ALIAS=dict(zip(CODES,CLUBS))
ALIAS.update(az=109,kcr=118,wsn=120,ath=133,sdp=135,sfg=137,tbr=139,chw=145)
BASES={"single":1,"double":2,"triple":3,"home_run":4}
def leaderboard(name):
    src=(CACHE/name).read_text(encoding="utf8")
    return json.JSONDecoder().raw_decode(src.split("var data = ")[1])[0]

def contact(row):
    try:
        x,y=float(row["hc_x"])-125,198.9-float(row["hc_y"])
        v,a=round(float(row["launch_speed"])),round(float(row["launch_angle"]))
    except (TypeError,ValueError):return None
    direction=math.degrees(math.atan2(x,y))
    if abs(direction)>47:return None
    return [round(max(-45,min(45,direction))),round(math.hypot(x,y)*2.5),v,a,BASES.get(row["events"],0)]

def bucket(point):
    d,_,v,a,_=point
    return (min(8,(d+45)//10),sum(a>=t for t in (0,10,20,30,40,50)),sum(v>=t for t in (80,90,95,100,105,110)))

def parks():
    layout={}
    for r in leaderboard("dimensions.html"):
        org=r["team_id"]
        if org in CLUBS and r["season_id"]==2026:
            layout[org]=[round(r[k+"_"+side],1) for k in ("distance","height") for side in ("lf_line","lf_gap","cf","rf_gap","rf_line","deepest" if k=="distance" else "highest")]
    assert sorted(layout)==CLUBS
    adj={int(r["player_id"]):[int(r[k]) for k in CODES] for r in leaderboard("parks.html") if r["cat"]=="adj_xhr" and int(r["year"])==2026}
    cells,sums,balls=reference()
    print("Contact rows",sum(map(len,balls.values())),len(adj),flush=True)
    out={}
    for pid,events in balls.items():
        if len(events)<30:continue
        split=effects_for([p for p,_ in events],events,cells,sums)
        out[pid]=[adj.get(pid),split,[p for p,_ in events]]
    if len(out)<450:raise ValueError("Missing contact cache")
    return dict(layout=layout,batters=out)


def reference():
    cells=defaultdict(Counter)
    sums=defaultdict(Counter)
    balls=defaultdict(list)
    for path in sorted((CACHE.parent/"statcast/2026").glob("mlb-*.csv.gz")):
        with gzip.open(path,"rt",encoding="utf-8-sig") as f:
            for r in csv.DictReader(f):
                if r["type"]!="X":continue
                p=contact(r)
                if not p:continue
                pid=int(r["batter"])
                org=ALIAS[r["home_team"].lower()]
                balls[pid].append((p,org))
                k=bucket(p)
                for c in (org,0):
                    cells[k][c]+=1
                    sums[k][c]+=p[-1]
    return cells,sums,balls


def effects_for(points, events, cells, sums):
    """Compare measured contact to MLB park cells, excluding this batter's MLB outcomes."""
    own=defaultdict(Counter)
    tb=defaultdict(Counter)
    for p,c in events:
        k=bucket(p)
        for team in (0,c):
            own[k][team]+=1
            tb[k][team]+=p[-1]
    # Keep a compact decomposition by five spray sectors and six launch bands.
    counts=Counter((bucket(p),min(4,(p[0]+45)//18)*6+max(0,min(5,p[3]//10+1))) for p in points)
    effects=[]
    for club in CLUBS:
        parts=[0.0]*30
        for (k,slot),weight in counts.items():
            count=own[k]
            n=cells[k][0]-count[0]
            if n<30:continue
            avg=(sums[k][0]-tb[k][0])/n
            local=cells[k][club]-count[club]
            # Shrink each park cell toward the league, excluding the hitter.
            parts[slot]+=weight*(sums[k][club]-tb[k][club]-local*avg)/(local+25)
        effects.append(parts)
    center=[sum(col)/len(CLUBS) for col in zip(*effects)]
    # Thousandths of a total base. Zero is the mean park for the same contact.
    split=[[round((v-m)*1000) for v,m in zip(parts,center)] for parts in effects]
    return split


if __name__=="__main__":
    data=parks()
    (CACHE/"parks.json").write_text(json.dumps(data,separators=(",",":")))
    print(len(data["batters"]))
