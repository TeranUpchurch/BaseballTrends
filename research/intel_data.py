"""Seasonal sources for the offseason research. Keep player records in the private cache."""
import csv
import json
import re
from functools import lru_cache
from collect_history import folder
from fetch_current import PIPELINE
from refresh_daily import next_data, SLUGS
from build_preview import percentile

def service_days(text):
    if not text or not re.fullmatch(r"\d{1,2}\.\d{3}",str(text)):return None
    y,d=map(int,text.split("."))
    return y*172+d if d<172 else None

def contract(rec,year):
    c=rec["contractSummary"]
    date=c.get("ContractDate") or ""
    if date and date[:10]>=f"{year}-11-01":return None
    rows={r["Season"]:r for r in rec["contractYears"]}
    if year not in rows and not date:return None
    base=rows.get(year,{})
    # Use first-published guarantees rather than exercised options or subsequent arbitration settlements.
    fixed=[]
    if date:
        for y in range(year+1,year+26):
            row=rows.get(y,{})
            if row.get("TypeAtSigning")!="GUARANTEED" or row.get("BaseSalary") is None:break
            fixed.append(row["BaseSalary"]/1e6)
    salary=base.get("BaseSalary")
    return dict(service=service_days(c.get("servicetime")),annual=(salary/1e6 if salary is not None else None),
                fixed=fixed,age=base.get("Age"),present=bool(base))

@lru_cache(None)
def payroll(year):
    out={}
    for org in SLUGS:
        path=folder/f"pay-{year}-{org}.html"
        if not path.exists():continue
        src=next_data(path,"roster-resource/payroll")
        for rec in src["dataContract"]:
            pid=rec["contractSummary"].get("MLBAMID")
            item=contract(rec,year)
            if not pid or not item:continue
            k=(org,int(pid))
            old=out.setdefault(k,item)
            if len(old["fixed"])<len(item["fixed"]):old["fixed"]=item["fixed"]
            if item["present"] and (not old["present"] or (item["annual"] or 0)>(old["annual"] or 0)):
                old.update({f:v for f,v in item.items() if f!="fixed" and v is not None})
    return out

@lru_cache(None)
def pipeline(y):
    results={}
    duplicates=set()
    for org,slug in PIPELINE.items():
        path=folder/f"rank-{y}-{slug}.html"
        if not path.exists():continue
        page=path.read_text(encoding="utf8").replace("&quot;",'"').replace('"position":null','"position":"?"')
        rows=re.findall(r'RankedPlayerEntity","rank":(\d+),"playerEntity":.{0,1600}?"player":\{"__ref":"Person:(\d+)"\},"position":"([^"]+)"',page)
        if not 27<=len(rows)<=30 or len(set(r[0] for r in rows))!=len(rows):raise ValueError((path,len(rows)))
        for rank,pid,pos in rows:
            pid=int(pid)
            if pid in results:duplicates.add(pid)
            results[pid]=(org,int(rank),pos)
    return {k:v for k,v in results.items() if k not in duplicates}

@lru_cache(None)
def minors(year):
    stats={}
    for level in [11,12,13,14,16]:
        for side in ["pitching","hitting"]:
            src=folder/f"{year}-{level}-{side}.json"
            if not src.exists():continue
            obj=json.loads(src.read_bytes())["stats"][0]
            if obj["totalSplits"]!=len(obj["splits"]):raise ValueError(src)
            for row in obj["splits"]:
                n=row["stat"].get("battersFaced" if side=="pitching" else "plateAppearances") or 0
                pid=row["player"]["id"]
                if n>=30 and pid not in stats:stats[pid]=level
    return stats

# Traits are percentile ranks. Higher means more of the named trait.
PITCH=["fastball_extension","angle","fastball_velo","fastball_spin","whiff_percent","chase_percent","k_percent"]
BAT=["exit_velocity_max","hard_hit_percent","barrel_batted_rate","xwoba","xiso","bb_percent","speed_order"]
TRAITS=PITCH+BAT
@lru_cache(None)
def tracking(y):
    result={}
    angles={}
    with (folder/f"arm-{y}.csv").open(encoding="utf-8-sig") as f:
        for row in csv.DictReader(f):
            if row["arm_angle"]:angles[int(row["player_id"])]=float(row["arm_angle"])
    angle_dist=sorted(angles.values())
    for side,names in [("pitcher",PITCH),("batter",BAT)]:
        text=(folder/f"{side}-{y}.html").read_text(encoding="utf8")
        records=json.JSONDecoder().raw_decode(text.split("var leaderboard_data = ")[1])[0]
        for rec in records:
            if int(rec["year"])!=y:raise ValueError("Season mismatch")
            pid=int(rec["player_id"])
            for name in names:
                v=rec.get("percent_rank_"+name)
                if name=="speed_order":v=rec.get("percent_speed_order")
                if name=="angle" and pid in angles:v=percentile(angles[pid],angle_dist)
                if v is not None:result.setdefault(pid,{})[name]=float(v)
    return result

def draft_records(y):
    rounds=json.loads((folder/f"draft-{y}.json").read_bytes())["drafts"]["rounds"]
    for rnd in rounds:
        for rec in rnd["picks"]:
            if rec.get("isPass") or not rec.get("person"):continue
            person=rec["person"]
            pos=person.get("primaryPosition",{}).get("abbreviation")
            school=(rec.get("school") or {}).get("schoolClass") or ""
            if not rec.get("pickNumber") or rec["team"]["id"] not in SLUGS:continue
            yield int(rec["pickNumber"]),rec["team"]["id"],person["id"],pos,school

def depth():
    rows={}
    for org in SLUGS:
        src=folder/f"depth-2026-{org}.html"
        if not src.exists():continue
        for r in next_data(src,"depth-charts-all")["dataRoster"]:
            if not r["type"].startswith("mlb-") or not r.get("mlbamid"):continue
            rows[org,int(r["mlbamid"])]=[service_days(r.get("servicetime")),r.get("proj_PT"),r.get("proj_WAR"),r["loaddate"][:10]]
    return rows
