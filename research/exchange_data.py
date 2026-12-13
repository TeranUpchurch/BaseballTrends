"""Attach reviewed numeric study fields to the daily public snapshot."""
import json
from math import isfinite
from destinations import SLUGS

GLOVES="defense gloveRange gloveArm gloveDP gloveFrame gloveThrow gloveBlock gloveFirst gloveABS".split()


def attach(snapshot,root):
    path=root/"backtest/history"/f'exchange-{snapshot["season"]}.json'
    if not path.exists():
        if snapshot.get("landing"):raise ValueError("Build the winter study with research/exchange.py")
        return
    seasons,prior,rows,tables,winner,signs,weights=json.loads(path.read_bytes())
    from landing_data import combined
    _,_,inputs=json.loads(path.with_name(f'landing-{snapshot["season"]}.json').read_bytes())
    deals={}
    for p in snapshot["players"]:
        key=str(p["id"])
        if p.get("forecast"):
            meta,effects=rows[key]
            if p["free"]:
                price=p["forecast"]["price"]
                matched=[combined(x,weights,price)+[e[-1]] for x,e in zip(inputs[key][1],effects)]
                deals[key]=[[],matched]
            else:deals[key]=[meta,[e[:18] for e in effects]]
        if p["role"]!="Hitter" or p["level"]!="MLB":continue
        r=seasons.get(str(p.get("performanceYear")),{}).get(key)
        if not r:continue
        vector(r,22,nullable=True)
        for j,k in enumerate(GLOVES):
            indices=[2,3] if j==0 else [j+3]
            if any(r[i] is None or r[i+10] is None for i in indices):continue
            p.setdefault("tracking",{})[k]=dict(values=[r[i] for i in indices],ranks=[r[i+10] for i in indices],
                                                n=[r[1]]*len(indices),position=r[0])
    snapshot["exchange"]=dict(prior=prior,deals=deals,tables=tables,winner=winner,signs=signs)


def vector(r,n,nullable=False):
    if not isinstance(r,list) or len(r)!=n or not all((nullable and x is None) or
        (type(x) in (float,int) and isfinite(x)) for x in r):raise ValueError("Unexpected exchange data")


def validate(obj):
    if set(obj)!={"prior","deals","tables","winner","signs"} or obj["winner"]!=12:
        raise ValueError("Review new trade model")
    if set(obj["prior"])!=set(map(str,SLUGS)):raise ValueError("Missing club")
    for values in obj["prior"].values():
        if len(values)!=9:raise ValueError("Missing fielding position")
        for row in values:vector(row,3)
    for key,(meta,rows) in obj["deals"].items():
        if not key.isascii() or not key.isdecimal() or len(rows)!=30:raise ValueError("Invalid exchange forecast")
        vector(meta,3 if meta else 0,True)
        for row in rows:vector(row,18 if meta else 8)
    for tables,n in [(obj["tables"],19),(obj["signs"],2)]:
        if len(tables)!=n:raise ValueError("Review new model")
        for periods in tables:
            if len(periods)!=3:raise ValueError("Unexpected replay dates")
            for row in periods:vector(row,5)
