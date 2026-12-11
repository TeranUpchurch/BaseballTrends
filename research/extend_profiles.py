"""Add distinct pitch traits and within-pitcher fastball/secondary separation."""
import argparse
import csv
import json
from collections import defaultdict
from pathlib import Path

from build_current import write_snapshot
from build_preview import percentile
from triple_a import aggregate


def extend(cache):
    root=Path(__file__).resolve().parents[1]
    snapshot=json.loads((root/"preview/current.js").read_text(encoding="utf8").split("=",1)[1].strip().rstrip(";"))
    _, aaa, _=aggregate(cache,json.loads((cache/"schedule.json").read_bytes()))
    raw={}
    for path in cache.glob("savant-movement*.csv"):
        with path.open(encoding="utf-8-sig",newline="") as stream:
            for row in csv.DictReader(stream):
                fields=("avg_speed","pitcher_break_z_induced","pitcher_break_x")
                if int(row["pitches_thrown"])>=50 and all(row[k] for k in fields):
                    raw[int(row["pitcher_id"]),row["pitch_type"]]=[float(row[k]) for k in fields]
    groups=defaultdict(list)
    def add(p,key,values):
        groups[key,p["level"],p["role"]].append((p,values))
    for p in snapshot["players"]:
        if p["role"]=="Hitter" or not p.get("ranks"):
            continue
        pitches={}
        for pitch in ("FF","SI","FC","SL","ST","CU","KC","CH","FS","SV"):
            measured=p.get("tracking",{}).get(pitch)
            if measured:
                add(p,"shape_"+pitch,measured["values"][1:])
                add(p,"velocity_"+pitch,measured["values"][:1])
            if p["level"]=="MLB" and (p["id"],pitch) in raw:
                pitches[pitch]=raw[p["id"],pitch]
            if p["level"]=="AAA":
                a=aaa.get((p["id"],pitch))
                if not a:
                    continue
                if a["n"]>=50:
                    pitches[pitch]=[a[k]/a["n"] for k in ("velocity","vertical","horizontal")]
                for key,field in (("extension","release_extension"),("spin","release_spin_rate")):
                    if a[field+"_n"]>=50:
                        add(p,key+"_"+pitch,[a[field]/a[field+"_n"]])
        for fast in ("FF","SI","FC"):
            for secondary in ("CU","KC","SL","ST","CH","FS"):
                if fast in pitches and secondary in pitches:
                    # Differences are calculated on signed movement BEFORE magnitude.
                    add(p,"separation_"+fast+"_"+secondary,[abs(a-b) for a,b in zip(pitches[fast],pitches[secondary])])
    for (key,_,_),rows in groups.items():
        distributions=[sorted(col) for col in zip(*(values for _,values in rows))]
        for p,values in rows:
            p.setdefault("tracking",{})[key]=dict(values=[round(v,5) for v in values],
                ranks=[round(percentile(v,d),4) for v,d in zip(values,distributions)])
    snapshot["extendedMetricsVersion"]=1
    write_snapshot(cache,snapshot)
    print("Added pitch traits and separation to",sum(any(k.startswith("separation_") for k in p.get("tracking",{})) for p in snapshot["players"]),"pitcher profiles")


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache",type=Path)
    extend(parser.parse_args().cache)
