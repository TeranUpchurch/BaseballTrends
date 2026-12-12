"""Build reusable season-level Statcast additions. Raw CSV and aggregates stay local."""
import argparse
import csv
import gzip
import json
import math
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from pathlib import Path
from urllib.parse import urlencode

from build_current import write_snapshot
from build_preview import percentile
from fetch_current import API, fetch
from triple_a import CONTACT, MISSES

ROOT = Path(__file__).resolve().parents[1]
PITCHES = set("FF SI FC SL ST CU KC CH FS SV CS EP KN FO SC FA".split())
ZONE = {str(i) for i in range(1,10)}
OUTSIDE = {"11","12","13","14"}


def download(cache, year):
    cache.mkdir(parents=True,exist_ok=True)
    error=fetch(cache,("schedule.json",API+f"schedule?sportId=1&season={year}&gameType=R"))
    if error:
        raise ValueError(error)
    dates=[day["date"] for day in json.loads((cache/"schedule.json").read_bytes())["dates"] if day["games"]]
    start,end=map(date.fromisoformat,(min(dates),max(dates)))
    jobs=[]
    while start<=end:
        stop=min(start+timedelta(days=2),end)
        if any(str(start)<=day<=str(stop) for day in dates):
            params=dict(all="true",type="details",hfGT="R|",player_type="pitcher",game_date_gt=start,game_date_lt=stop)
            jobs.append((f"mlb-{start}-{stop}.csv.gz","https://baseballsavant.mlb.com/statcast_search/csv?"+urlencode(params)))
        start=stop+timedelta(days=1)
    with ThreadPoolExecutor(max_workers=3) as pool:
        errors=[e for e in pool.map(lambda job:fetch(cache,job),jobs) if e]
    if errors:
        raise RuntimeError(errors[:3])


def measure(counter, key, value):
    if value not in ("",None):
        number=float(value)
        if math.isfinite(number):
            counter[key]+=number
            counter[key+"_n"]+=1


def record(row, hitter, pitcher, pitch):
    desc=row["description"]
    if desc.startswith("automatic_"):
        return
    swing=desc in CONTACT or desc in MISSES
    miss=desc in MISSES
    inside=row["zone"] in ZONE
    outside=row["zone"] in OUTSIDE
    for c in (hitter,pitcher,pitch):
        c["pitches"]+=1
        c["swings"]+=swing
        c["miss"]+=miss
        c["called"]+=desc=="called_strike"
        if inside:
            c["in"]+=1
            c["zSwing"]+=swing
            c["zContact"]+=desc in CONTACT
        elif outside:
            c["out"]+=1
            c["chase"]+=swing
            c["oContact"]+=desc in CONTACT
    if row["pitch_number"]=="1":
        hitter["first"]+=1
        hitter["firstSwing"]+=swing
    if desc=="hit_into_play":
        for c in (hitter,pitcher):
            ev=row.get("launch_speed")
            if ev:
                measure(c,"ev",ev)
                c["peak"]=max(c["peak"],float(ev))
                c["hard"]+=float(ev)>=95
            angle=row.get("launch_angle")
            if angle:
                measure(c,"angle",angle)
                c["sweet"]+=8<=float(angle)<=32
            if row.get("bb_type"):
                c["bbe"]+=1
                c[row["bb_type"]]+=1
            if row.get("launch_speed_angle") in {"1","2","3","4","5","6"}:
                c["classified"]+=1
                c["barrel"]+=row["launch_speed_angle"]=="6"
            measure(c,"xwobacon",row.get("estimated_woba_using_speedangle"))
    for field in ("release_pos_z","release_pos_x","arm_angle","effective_speed","release_extension","release_spin_rate"):
        value=row.get(field)
        if value and field=="release_pos_x":
            value=abs(float(value))
        measure(pitch,field,value)
        measure(pitcher,field,value)
    if all(row.get(k) for k in ("release_speed","pfx_x","pfx_z")):
        pitch["move"]+=1
        pitch["velocity"]+=float(row["release_speed"])
        pitch["vertical"]+=float(row["pfx_z"])*12
        pitch["horizontal"]+=float(row["pfx_x"])*12


def summarize(cache,level,year):
    prefix=level.lower()
    schedule=json.loads((cache/"schedule.json").read_bytes())
    games={str(g["gamePk"]) for d in schedule["dates"] for g in d["games"]
           if g["gameType"]=="R" and g["status"]["detailedState"] in ("Final","Completed Early","Game Over")}
    if not games:
        raise ValueError("No completed games")
    bat,pit,by_pitch=defaultdict(Counter),defaultdict(Counter),defaultdict(Counter)
    observed=set()
    total=0
    last=""
    for path in sorted(cache.glob(f"{prefix}-{year}-*.csv.gz")):
        start=path.name[4:14]
        stop=path.name[15:25]
        if start<=last:
            raise ValueError("Overlapping Statcast windows")
        last=stop
        seen=set()
        with gzip.open(path,"rt",encoding="utf-8-sig",newline="") as raw:
            reader=csv.DictReader(raw)
            if not {"game_pk","release_extension","release_spin_rate","description","pitch_type","zone","game_date"}<=set(reader.fieldnames or []):
                raise ValueError(f"Missing Statcast columns in {path.name}")
            for row in reader:
                game=row["game_pk"]
                if game not in games or row["game_type"]!="R":
                    continue
                if not start<=row["game_date"]<=stop:
                    raise ValueError(f"Unexpected date in {path.name}")
                key=game,row["at_bat_number"],row["pitch_number"]
                if key in seen:
                    continue
                seen.add(key)
                observed.add(game)
                pid=row["pitcher"]
                record(row,bat[row["batter"]],pit[pid],by_pitch[pid+":"+row["pitch_type"]])
            if reader.line_num>=25001:
                raise ValueError(f"Check for a truncated export: {path.name}")
        total+=len(seen)
    if len(observed)<len(games)*.99:
        raise ValueError(f"{level} tracking covers only {len(observed)}/{len(games)} completed games")
    return dict(coverage=dict(pitches=total,games=len(observed),scheduled=len(games)),bat=bat,pit=pit,types=by_pitch)


def metrics(totals,player):
    pid=str(player["id"])
    bat=player["role"]=="Hitter"
    raw=totals["bat" if bat else "pit"].get(pid)
    data={}
    if not raw:
        return data
    c=Counter(raw)

    def put(name,*parts):
        if all(part is not None for part in parts):
            data[name]=([round(part[0],5) for part in parts],[part[1] for part in parts])

    def ratio(value,n,minimum=50):
        return (value/n,n) if n>=minimum else None

    def mean(counter,key):
        return ratio(counter[key],counter[key+"_n"])

    if bat:
        put("decisions",ratio(c["swings"],c["pitches"]),ratio(c["firstSwing"],c["first"]),ratio(c["zSwing"],c["in"]))
        put("zonecontact",ratio(c["zContact"],c["zSwing"]),ratio(c["oContact"],c["chase"]),ratio(c["miss"],c["swings"]))
        if c["ev_n"]>=50:
            put("peakEV",(c["peak"],c["ev_n"]))
    else:
        put("command",ratio(c["in"],c["in"]+c["out"]),ratio(c["chase"],c["out"]),ratio(c["called"]+c["miss"],c["pitches"]))
        put("misses",ratio(c["miss"],c["swings"]),ratio(c["miss"],c["pitches"]),ratio(c["zContact"],c["zSwing"]))
        put("allowed",mean(c,"ev"),ratio(c["hard"],c["ev_n"]),ratio(c["barrel"],c["classified"]))
        # Combine pitch observations, not the means of qualified pitch types.
        fastballs = [totals["types"].get(pid+":"+code, {}) for code in ("FF", "SI", "FT", "FA")]
        put("fastball", ratio(sum(a.get("velocity", 0) for a in fastballs),
                              sum(a.get("move", 0) for a in fastballs)))
        put("extensionAll",mean(c,"release_extension"))
        put("delivery",mean(c,"release_pos_z"),mean(c,"release_pos_x"),mean(c,"release_extension"))
        put("arm",mean(c,"arm_angle"))
        for code in PITCHES:
            a=Counter(totals["types"].get(pid+":"+code,{}))
            if a["pitches"]<50:
                continue
            ext,spin=mean(a,"release_extension"),mean(a,"release_spin_rate")
            put("release_"+code,ext,spin)
            put("extension_"+code,ext)
            put("spin_"+code,spin)
            put("usage_"+code,ratio(a["pitches"],c["pitches"]))
            put("whiff_"+code,ratio(a["miss"],a["swings"],20))
            put("location_"+code,ratio(a["in"],a["in"]+a["out"]),ratio(a["called"]+a["miss"],a["pitches"]))
            put("origin_"+code,mean(a,"release_pos_z"),mean(a,"release_pos_x"))
            put("effective_"+code,mean(a,"effective_speed"))
            if a["move"]>=50:
                movement=[ratio(a["velocity"],a["move"]),ratio(a["vertical"],a["move"]),ratio(abs(a["horizontal"]),a["move"])]
                put(code,*movement)
                put("shape_"+code,*movement[1:])
                put("velocity_"+code,movement[0])
    put("trajectory",mean(c,"angle"),ratio(c["sweet"],c["angle_n"]))
    put("balltypes",*(ratio(c[k],c["bbe"]) for k in ("ground_ball","line_drive","fly_ball","popup")))
    put("expectedContact",mean(c,"xwobacon"))
    return data


def enrich(snapshot, levels):
    cohorts=defaultdict(list)
    for p in snapshot["players"]:
        splits = p.setdefault("statcastSplits", {})
        for level, totals in levels.items():
            splits.pop(level, None)
            measured = metrics(totals, p)
            if not measured:
                continue
            primary = p["level"] == level and p.get("performanceYear") == snapshot["season"]
            tracking = p.setdefault("tracking", {}) if primary else splits.setdefault(level, {})
            for key, (values, sample) in measured.items():
                cohorts[level,p["role"],key].append((tracking,values,sample))
        if not splits:
            p.pop("statcastSplits")
    for (_,_,key),rows in cohorts.items():
        dist=[sorted(col) for col in zip(*(values for _,values,_ in rows))]
        for tracking,values,sample in rows:
            ranks=[round(percentile(x,d),4) for x,d in zip(values,dist)]
            tracking[key]=dict(values=values,ranks=ranks,n=sample)
    snapshot["coverage"]["statcast"]={level:data["coverage"] for level,data in levels.items()}


def apply_cached(snapshot, cache):
    levels = {key: json.loads(gzip.decompress((cache/(key+".json.gz")).read_bytes()))
              for key in ("MLB", "AAA")}
    enrich(snapshot, levels)


def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("phase",choices=["download","aggregate","apply"])
    cli.add_argument("--cache",type=Path,default=ROOT/"data/statcast/2026")
    cli.add_argument("--aaa",type=Path)
    cli.add_argument("--level",choices=["AAA","MLB"])
    args=cli.parse_args()
    year=2026
    args.cache.mkdir(parents=True,exist_ok=True)
    if args.phase=="download":
        download(args.cache,year)
    elif args.phase=="aggregate":
        for level,folder in [("AAA",args.aaa),("MLB",args.cache)]:
            if args.level and level!=args.level:
                continue
            if not folder:
                cli.error("Provide --aaa with the Triple-A pitch cache")
            data=summarize(folder,level,year)
            print(level,data["coverage"],flush=True)
            (args.cache/(level+".json.gz")).write_bytes(gzip.compress(json.dumps(data).encode()))
    else:
        from datetime import datetime,timezone
        from build_public import pages_export
        snapshot=json.loads((ROOT/"preview/current.js").read_text(encoding="utf8").split("=",1)[1].strip().rstrip(";"))
        if snapshot["season"]!=year:
            raise ValueError("Season mismatch")
        from leadership import attach
        attach(snapshot)
        apply_cached(snapshot, args.cache)
        snapshot["refresh"]["completedAt"]=datetime.now(timezone.utc).isoformat()
        pages_export(snapshot)
        write_snapshot(args.cache,snapshot)
        print(snapshot["coverage"]["statcast"])


if __name__=="__main__":
    main()
