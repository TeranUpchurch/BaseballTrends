"""Build the local 2025 research snapshot from MLB's seasonal feeds."""
import argparse
import csv
import json
from bisect import bisect_left, bisect_right
from collections import defaultdict
from pathlib import Path
from urllib.request import urlopen
from urllib.parse import urlencode

LEVELS = {1: "MLB", 11: "AAA", 12: "AA", 13: "High-A", 14: "Single-A", 16: "Rookie"}
API = "https://statsapi.mlb.com/api/v1/"
TRANSACTIONS = "transactions-2025-11-04.json"


def urls():
    for sport in LEVELS:
        yield f"{sport}-teams.json", API + f"teams?sportId={sport}&season=2025"
        for group, suffix in [("hitting", "stats"), ("pitching", "pitching")]:
            query = urlencode(dict(stats="season", group=group, sportIds=sport, season=2025,
                                   playerPool="ALL", gameType="R", limit=5000))
            yield f"{sport}-{suffix}.json", API + "stats?" + query
    savant = "https://baseballsavant.mlb.com/leaderboard/"
    yield "savant-discipline.csv", savant + "custom?year=2025&type=batter&filter=&min=100&selections=pa,oz_swing_percent,whiff_percent&csv=true"
    yield "savant-direction.csv", savant + "batted-ball?type=batter&year=2025&seasonStart=2025&seasonEnd=2025&min=1&csv=true"
    for pitch in ("FF", "SI", "FC", "SL", "ST", "CU", "KC", "CH", "FS", "SV"):
        filename = "savant-movement.csv" if pitch == "FF" else f"savant-movement-{pitch}.csv"
        yield filename, savant + f"pitch-movement?year=2025&min=1&pitch_type={pitch}&csv=true"
    yield TRANSACTIONS, API + "transactions?startDate=11/04/2025&endDate=11/04/2025&sportId=1"


def read(cache, name, key):
    return json.loads((cache / name).read_bytes())[key]


def percentile(value, dist):
    return 50 * (bisect_left(dist, value) + bisect_right(dist, value)) / len(dist)


def collect(cache, historical_elections=True):
    orgs = {r["id"]: r["name"] for r in read(cache, "1-teams.json", "teams")}
    elections = {r["person"]["id"] for r in (read(cache, TRANSACTIONS, "transactions") if historical_elections else [])
                 if r["typeDesc"] == "Declared Free Agency" and r["effectiveDate"] == "2025-11-04"}
    profiles = {}
    affiliations = defaultdict(set)
    for sport, level in LEVELS.items():
        parents = {r["id"]: r.get("parentOrgId", r["id"])
                   for r in read(cache, f"{sport}-teams.json", "teams")}
        for suffix in ("stats", "pitching"):
            group = read(cache, f"{sport}-{suffix}.json", "stats")[0]
            if group["totalSplits"] != len(group["splits"]):
                raise ValueError(f"Incomplete {level} {suffix} response")
            cohorts = defaultdict(list)
            for row in group["splits"]:
                player = row["player"]
                pid = player["id"]
                stats = row["stat"]
                org = parents.get(row.get("team", {}).get("id"))
                affiliations[pid].add(org if row.get("numTeams") == 1 else None)
                if suffix == "stats":
                    role = "Hitter"
                    n = stats["plateAppearances"]
                    if n < 100 or not stats["atBats"]:
                        continue
                    values = [stats["baseOnBalls"]/n, stats["strikeOuts"]/n,
                              (stats["totalBases"]-stats["hits"])/stats["atBats"]]
                else:
                    n = stats["battersFaced"]
                    if n < 100:
                        continue
                    role = "Starter" if 2 * stats["gamesStarted"] >= stats["gamesPitched"] else "Reliever"
                    values = [stats["baseOnBalls"]/n, stats["strikeOuts"]/n, stats["homeRuns"]/n]
                cohorts[role].append(dict(id=pid, name=player["fullName"], role=role, level=level,
                                          sample=n, values=values, elected=pid in elections))
            for role, cohort in cohorts.items():
                references = [sorted(p["values"][j] for p in cohort) for j in range(3)]
                for p in cohort:
                    p["ranks"] = [round(percentile(v, d), 5) for v, d in zip(p["values"], references)]
                    p["values"] = [round(v, 6) for v in p["values"]]
                    key = (p["id"], "bat" if role == "Hitter" else "arm")
                    profiles.setdefault(key, p)  # Levels are ordered from highest to lowest.
    for p in profiles.values():
        org_ids = affiliations[p["id"]]
        p["org"] = next(iter(org_ids)) if len(org_ids) == 1 else None
    return {"orgs": orgs, "players": list(profiles.values())}


def tracked_profiles(cache, snapshot):
    def source(name):
        with (cache / name).open(encoding="utf-8-sig", newline="") as f:
            yield from csv.DictReader(f)

    hitters = {p["id"]: p for p in snapshot["players"] if p["level"] == "MLB" and p["role"] == "Hitter"}
    arms = {p["id"]: p for p in snapshot["players"] if p["level"] == "MLB" and p["role"] != "Hitter"}
    air = {}
    for r in source("savant-direction.csv"):
        if not r["pull_air_rate"] or int(r["bbe"]) < 50:
            continue
        pid, value = int(r["id"]), float(r["pull_air_rate"])
        if pid in air and abs(air[pid] - value) > 1e-6:
            raise ValueError(f"Conflicting pull-air measurements for {pid}")
        air[pid] = value

    groups = defaultdict(list)
    for r in source("savant-discipline.csv"):
        pid = int(r["player_id"])
        if pid in hitters and pid in air and r["oz_swing_percent"] and r["whiff_percent"]:
            values = [float(r["oz_swing_percent"])/100, 1-float(r["whiff_percent"])/100, air[pid]]
            groups["tracked", "Hitter"].append((hitters[pid], values))

    for filename, _ in urls():
        if not filename.startswith("savant-movement"):
            continue
        for r in source(filename):
            pid = int(r["pitcher_id"])
            fields = ("avg_speed", "pitcher_break_z_induced", "pitcher_break_x")
            if pid not in arms or int(r["pitches_thrown"]) < 50 or not all(r[f] for f in fields):
                continue
            values = [float(r[f]) for f in fields]
            values[2] = abs(values[2])
            groups[r["pitch_type"], arms[pid]["role"]].append((arms[pid], values))
    for (preset, _), members in groups.items():
        distributions = [sorted(vals[j] for _, vals in members) for j in range(3)]
        for player, vals in members:
            player.setdefault("tracking", {})[preset] = {
                "values": [round(v, 6) for v in vals],
                "ranks": [round(percentile(v, dist), 5) for v, dist in zip(vals, distributions)]
            }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    parser.add_argument("--fetch", action="store_true", help="Download missing seasonal source files")
    args = parser.parse_args()
    if args.fetch:
        args.cache.mkdir(parents=True, exist_ok=True)
        for name, url in urls():
            dest = args.cache / name
            if not dest.exists():
                with urlopen(url, timeout=40) as response:
                    data = response.read()
                if name.endswith(".json"):
                    json.loads(data)
                dest.write_bytes(data)
    snapshot = collect(args.cache)
    tracked_profiles(args.cache, snapshot)
    out = Path(__file__).resolve().parents[1] / "preview" / "snapshot.js"
    out.write_text("window.fitSnapshot=" + json.dumps(snapshot, separators=(",", ":")) + ";\n", encoding="utf-8")
    print(f"{len(snapshot['players'])} role profiles, {len(snapshot['orgs'])} organizations")


if __name__ == "__main__":
    main()
