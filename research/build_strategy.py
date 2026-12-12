"""Build numeric aggregates and versioned research rankings for the public UI, offline only."""
import json
from datetime import date
import destinations as d
from intel_data import TRAITS,depth
from intel_study import (read,evidence,prospect_features,risk_vector,folder,SLUGS,inputs)
from strategy import validate

def predict(coeff,key,x):
    indices,weights=coeff[key]
    parts=[x[j]*w for j,w in zip(indices,weights)]
    return sum(parts),parts

def build():
    coeff=json.loads((folder/"coefficients.json").read_bytes())
    seasons={y:read(y) for y in range(2021,2027)}
    s=seasons[2026]
    pay={(c,pid):row for c,rows in s["pay"].items() for pid,row in rows.items()}
    if len(s["pay"])!=30:raise ValueError("Complete payroll snapshot required")
    events={}
    for file,_ in d.transaction_jobs(date(2026,7,1),date(2026,10,31)):
        for e in json.loads((d.cache/file).read_bytes())["transactions"]:
            events[e["id"],(e.get("person") or {}).get("id")]=e
    s["events"]=sorted(d.timeline(events.values(),2026))
    raw={}
    inputs(s,evidence(seasons,2026),export=raw)
    (folder/"scouting-2026.json").write_text(json.dumps([raw,coeff["FA-scouting"][1],coeff["trades-scouting"][1]],separators=(",",":"),allow_nan=False))
    stats=s["people"]
    summaries={}
    for years in (3,5):
        for kind in (-1,0,1):
            block=evidence(seasons,2026,years,kind)
            summaries[f"{years}/{kind}"]={c:[block.get((c,name)) for name in TRAITS+["pitch","school"]] for c in SLUGS}
    prospects={}
    for pid,(org,rank,pos,level) in s["prospects"].items():
        x=prospect_features(s,pid,seasons[2025])
        val,parts=predict(coeff,"prospects-deep",x)
        prospects[pid]=[org,rank,level,round(val*100000),round(sum(parts[j] for j in (1,2,11))*1000),
                         round(sum(parts[4:8])*1000),round(sum(parts[8:10])*1000),round(sum(parts[j] for j in (3,10,12,13,14))*1000)]
    players={}
    for pid,p in stats.items():
        r=pay.get((p["club"],pid))
        if r and r["service"]!=None and r["annual"]!=None:
            val,parts=predict(coeff,"MLB-eligibility",risk_vector(p,r))
            players[pid]=[p["club"],r["service"],round(r["annual"],3),len(r["fixed"]),round(val*100000),
                          round(sum(parts[1:11])*1000),round(sum(parts[11:14]+parts[18:])*1000),round(sum(parts[14:18])*1000)]
    projections=depth()
    dates={r[3] for r in projections.values()}
    if len(dates)!=1 or len({k[0] for k in projections})!=30:raise ValueError("Rebuild the projection batch on a single date")
    roles={pid:[org,service,round(pt,1) if pt!=None else None,round(war,2) if war!=None else None]
           for (org,pid),(service,pt,war,_) in projections.items()}
    return dict(asOf=dates.pop(),scout={},groups=summaries,prospects=prospects,players=players,depth=roles,
                ranks={pid:[v.get(k) for k in TRAITS] for pid,v in s["traits"].items()},
                weights={key:coeff[key+"-overlay"][1] for key in ("FA","trades")})

if __name__=="__main__":
    obj=build()
    validate(obj)
    print({k:len(v) for k,v in obj.items()})
    (folder/"strategy-2026.json").write_text(json.dumps(obj,separators=(",",":"),allow_nan=False))
