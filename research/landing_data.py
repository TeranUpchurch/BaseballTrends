"""Daily projection extension. Keep the frozen 29-team accuracy archive immutable."""
import json
import math
from datetime import date, timedelta
import destinations as d
from winter import components, signals
from strategy import score

PARTS=((0,1,2,10,16,17,18),(3,4,5,12,13,19),(6,7,14,15),(8,9),(11,22,23,24),(20,),(21,))


def combined(row,weights,price):
    x=row[:25]
    tier=min(3,(price-10)/10) if price else 0
    x[4],x[5],x[7]=x[3]*tier,x[3]*int(bool(price)),x[6]*tier
    return [round(10000*sum(x[i]*weights[i] for i in part)) for part in PARTS]


def attach(snapshot,root,stage):
    cache=root/"backtest"
    folder=cache/"history"
    year=snapshot["season"]
    file=folder/f"landing-{year}.json"
    if not file.exists():
        if any(p.get("forecast") for p in snapshot["players"]):
            raise ValueError("Missing 30-club model. Run research/landing.py before publication.")
        return
    weights,tables,profiles=json.loads(file.read_bytes())
    _,models=json.loads((cache/"accuracy-v3/models.json").read_bytes())
    _,sign,trade=json.loads((folder/f"scouting-{year}.json").read_bytes())
    data=d.read_season(year,[])
    events={(e["id"],(e.get("person") or {}).get("id")):e
            for path in sorted(stage.glob("transactions-*.json"))
            for e in json.loads(path.read_bytes())["transactions"]}
    ordered=sorted(e for e in d.timeline(events.values(),year) if e[2] in data[0])
    cutoff=(date.fromisoformat(snapshot["dates"][-1])+timedelta(days=1)).isoformat()
    players={}
    for p in snapshot["players"]:
        f=p.get("forecast")
        if not f:continue
        pid=p["id"]
        origin,rows=profiles[str(pid)]
        if origin!=f["previous"]:raise ValueError("Original club mismatch")
        free=p["free"]
        idx=int(not free)
        data[0][pid]["price"]=f["price"]
        state=d.context(data,[e for e in ordered if e[2]!=pid],cutoff,year)
        base=d.forecast(data,state,pid,not free,all_clubs=True)["teams"]
        clubs,x,_=d.features(data,state,pid,all_clubs=True)
        i=clubs.index(origin)
        # Standardize each model over the same 30 clubs. Keep the legacy
        # 29-row wire format and split off the original for the extension.
        z=signals(x,data[0][pid],not free)
        def others(values):
            return values[:i]+values[i+1:]
        f["teams"]=others(base)
        original=base[i][:]
        for key in ("winter","committee"):
            effects=[components(row,models[idx][key]) for row in z]
            f[key]=others(effects)
            original.extend(effects[i])
        scout=[[c]+[r[j] for j in (1,3,6,8,9,12,13,14,15,20,22,21)] for c,r in zip(clubs,rows)]
        scores=[score(row,sign,trade,free,f["price"]) for row in scout]
        original.extend(scores[i])
        if "strategy" in snapshot:snapshot["strategy"]["scout"][str(pid)]=others(scores)
        results=[[c,*combined(r,weights[idx],f["price"]),*r[25:]] for c,r in zip(clubs,rows)]
        players[str(pid)]=[original,results]
    snapshot["landing"]={"tables":tables,"players":players}


def validate(obj):
    def vector(row,n):
        if not isinstance(row,list) or len(row)!=n or not all(type(x) in (int,float) and math.isfinite(x) for x in row):
            raise ValueError("Invalid model row")
    if set(obj)!={"players","tables"} or len(obj["tables"])!=2:raise ValueError("Invalid replay")
    for market in obj["tables"]:
        if len(market)!=4:raise ValueError("Invalid models")
        for model in market:
            if len(model)!=4:raise ValueError("Invalid windows")
            for row in model:vector(row,6)
    for key,(original,rows) in obj["players"].items():
        if not key.isascii() or not key.isdecimal():raise ValueError("Invalid ID")
        vector(original,27)
        for row in rows:vector(row,13)
        if original[0] not in d.SLUGS or [r[0] for r in rows]!=sorted(d.SLUGS):
            raise ValueError("Invalid club coverage")
