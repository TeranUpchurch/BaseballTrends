"""Season build for measured Triple-A and Florida State League contact."""
import argparse
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
import csv
import gzip
import json

from fetch_current import API, feeds, fetch
from park_lab import CACHE, contact, effects_for, reference

ROOT = CACHE/"spray"


def schedule(level):
    teams = None
    if level == "fsl":
        teams = {t["id"] for t in json.loads((ROOT/"teams.json").read_bytes())["teams"]
                 if t["league"]["id"] == 123}
        if len(teams) != 10:
            raise ValueError("Review Florida State League assignments")
    path = ROOT/("schedule.json" if level=="aaa" else "single.json")
    return {str(g["gamePk"]): d["date"] for d in json.loads(path.read_bytes())["dates"]
            for g in d["games"] if g["gameType"]=="R" and g["status"]["abstractGameState"]=="Final"
            and (teams is None or g["teams"]["home"]["team"]["id"] in teams)}


def jobs(level, games):
    for name,url in feeds():
        if name.startswith("aaa-") and any(name[4:14]<=d<=name[15:25] for d in games.values()):
            yield (name,url) if level=="aaa" else (name.replace("aaa-","fsl-"),url.replace("AAA%7C","A%7C"))


def collect():
    ROOT.mkdir(exist_ok=True)
    sources = [("schedule.json",API+"schedule?sportId=11&season=2026&gameType=R"),
               ("single.json",API+"schedule?sportId=14&season=2026&gameType=R"),
               ("teams.json",API+"teams?sportId=14&season=2026")]
    for batch in (sources, None):
        if batch is None:
            batch = [item for level in ("aaa","fsl") for item in jobs(level,schedule(level))]
        with ThreadPoolExecutor(3) as pool:
            errors = [e for e in pool.map(lambda item:fetch(ROOT,item),batch) if e]
        if errors:
            raise ValueError(errors[:3])


def located(rows, games, seen):
    for r in rows:
        game = r["game_pk"]
        if game not in games or r["game_type"]!="R" or r["type"]!="X":
            continue
        key = game,r["at_bat_number"],r["pitch_number"]
        if key in seen:
            continue
        point = contact(r)
        if point and 0 < point[1] <= 600 and 0 < point[2] < 150 and abs(point[3]) <= 90:
            seen.add(key)
            yield int(r["batter"]),point


def build():
    by_id = defaultdict(list)
    counts = Counter()
    for level in ("aaa","fsl"):
        games, seen = schedule(level), set()
        for name,_ in jobs(level,games):
            with gzip.open(ROOT/name,"rt",encoding="utf-8-sig") as f:
                for pid,point in located(csv.DictReader(f),games,seen):
                    by_id[pid].append(point)
                    if level=="aaa":
                        counts[pid]+=1
        observed = len({key[0] for key in seen})
        print(level,len(seen),observed,len(games),flush=True)
        if observed < .75*len(games) or not games:
            raise ValueError("Review tracking coverage")
    cells,sums,mlb = reference()
    if sum(map(len,mlb.values()))<90000:
        raise ValueError("Missing MLB contact reference")
    result = {pid:[counts[pid],effects_for(points,mlb.get(pid,[]),cells,sums),points]
              for pid,points in by_id.items() if len(points)>=30}
    print("Eligible",len(result),flush=True)
    tmp = CACHE/"minor-spray.tmp"
    tmp.write_text(json.dumps(result,separators=(",",":"),allow_nan=False))
    tmp.replace(CACHE/"minor-spray.json")


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--collect",action="store_true")
    if parser.parse_args().collect:
        collect()
    build()
