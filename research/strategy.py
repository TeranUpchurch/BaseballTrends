"""Public boundary for the optional offseason research cache."""
import json
import math
from datetime import date

def validate(obj):
    if set(obj)!={"scout","asOf","groups","prospects","players","depth","ranks","weights"}:
        raise ValueError("Unknown strategy fields")
    date.fromisoformat(obj["asOf"])
    def vector(row,width):
        if not isinstance(row,list) or len(row)!=width or any(
            v is not None and (type(v) not in (int,float) or not math.isfinite(v)) for v in row):
            raise ValueError("Unexpected research data")
    def valid_id(k):
        if not str(k).isdecimal() or not 0<int(k)<10000000:raise ValueError("Invalid identity")
    for pid,rows in obj["scout"].items():
        valid_id(pid)
        if len(rows)!=29:raise ValueError("Invalid club count")
        for row in rows:vector(row,7)
    for key,size in [("prospects",8),("players",8),("depth",4),("ranks",14)]:
        for pid,row in obj[key].items():
            valid_id(pid)
            vector(row,size)
    if set(obj["groups"])!={f"{y}/{k}" for y in (3,5) for k in (-1,0,1)}:raise ValueError("Invalid sample")
    for series in obj["groups"].values():
        if len(series)!=30:raise ValueError("Missing club")
        for org,rows in series.items():
            valid_id(org)
            if len(rows)!=16:raise ValueError("Invalid trait")
            for row in rows:
                if row is not None:vector(row,4)
    if set(obj["weights"])!={"FA","trades"}:raise ValueError("Unknown market")
    vector(obj["weights"]["FA"],12)
    vector(obj["weights"]["trades"],2)

def attach(snapshot,root):
    file=root/"backtest/history"/f'strategy-{snapshot["season"]}.json'
    if not file.is_file():return
    data=json.loads(file.read_bytes())
    model=file.with_name("scouting-"+str(snapshot["season"])+".json")
    if model.exists():
        features,sign,trade=json.loads(model.read_bytes())
        for p in snapshot["players"]:
            f=p.get("forecast")
            key=str(p["id"])
            if not f or key not in features:continue
            if [r[0] for r in features[key]]!=[t[0] for t in f["teams"]]:raise ValueError("Forecast identity mismatch")
            data["scout"][key]=[score(x,sign,trade,p["free"],f["price"]) for x in features[key]]
    validate(data)
    if data["asOf"]>snapshot["dates"][-1]:raise ValueError("Future projections")
    snapshot["strategy"]=data

def score(row,sign,trade,free,price):
    _,u,b,w,a,f,bv,bq,wv,wq,room,style,depth=row
    if free:
        tier=min(3,(price-10)/10) if price else 0
        x=[u,b,b*tier,b*int(bool(price)),w,a,f,bv,bq,wv,wq,room,style,depth]
        v=[k*z for k,z in zip(sign,x)]
        out=[v[0],sum(v[1:4]+v[7:9]),v[4]+v[9]+v[10],v[5]+v[6],v[12],v[11],v[13]]
    else:
        out=[u*trade[0],0,0,0,style*trade[2],room*trade[1],depth*trade[3]]
    return [round(v*10000) for v in out]
