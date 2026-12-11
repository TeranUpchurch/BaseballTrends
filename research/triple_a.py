"""Aggregate measured Triple-A pitches for the regular-season fit profiles."""
import csv
import gzip
import math
from collections import Counter, defaultdict

CONTACT = {"hit_into_play", "foul", "foul_tip", "foul_bunt", "bunt_foul_tip", "foul_pitchout"}
MISSES = {"swinging_strike", "swinging_strike_blocked", "missed_bunt", "swinging_pitchout"}


def aggregate(cache, schedule):
    games = {str(g["gamePk"]) for d in schedule["dates"] for g in d["games"]
             if g["gameType"] == "R" and g["status"]["abstractGameState"] == "Final"
             and g["status"]["detailedState"] in ("Final", "Completed Early", "Game Over")}
    hitters, pitches, observed = defaultdict(Counter), defaultdict(Counter), set()
    count = 0
    for path in sorted(cache.glob("aaa-*.csv.gz")):
        seen = set()
        with gzip.open(path, "rt", encoding="utf-8-sig", newline="") as raw:
            reader = csv.DictReader(raw)
            required = {"game_pk", "pitcher", "batter", "pfx_x", "description"}
            if not required.issubset(reader.fieldnames or ()):
                raise ValueError(f"Invalid tracking columns: {path.name}")
            for row in reader:
                game = row["game_pk"]
                if game not in games or row["game_type"] != "R":
                    continue
                key = game, row["at_bat_number"], row["pitch_number"]
                if key in seen:
                    continue
                seen.add(key)
                observed.add(game)
                count += 1
                bat = hitters[int(row["batter"])]
                desc = row["description"]
                swing = desc in CONTACT or desc in MISSES
                if swing:
                    bat["swings"] += 1
                    bat["contact"] += desc in CONTACT
                if row["zone"] in {"11", "12", "13", "14"}:
                    bat["outside"] += 1
                    bat["chase"] += swing
                if desc == "hit_into_play":
                    if all(row[k] for k in ("bb_type", "stand", "hc_x", "hc_y")):
                        angle = math.degrees(math.atan2(float(row["hc_x"])-125.42, 198.27-float(row["hc_y"])))
                        pull = angle < -15 if row["stand"] == "R" else angle > 15
                        bat["located"] += 1
                        bat["pulledAir"] += pull and row["bb_type"] in {"line_drive","fly_ball","popup"}
                    if row["launch_speed"]:
                        speed = float(row["launch_speed"])
                        bat["ev"] += speed
                        bat["measured"] += 1
                        bat["hard"] += speed >= 95
                    if row["launch_speed_angle"] in {"1","2","3","4","5","6"}:
                        bat["classified"] += 1
                        bat["barrel"] += row["launch_speed_angle"] == "6"
                if row["pitch_type"]:
                    pit = pitches[int(row["pitcher"]), row["pitch_type"]]
                    if all(row[c] for c in ("release_speed", "pfx_x", "pfx_z")):
                        pit["n"] += 1
                        pit["velocity"] += float(row["release_speed"])
                        pit["horizontal"] += float(row["pfx_x"])*12
                        pit["vertical"] += float(row["pfx_z"])*12
                    for field in ("release_extension", "release_spin_rate"):
                        if row[field]:
                            pit[field] += float(row[field])
                            pit[field+"_n"] += 1
        if len(seen) >= 25000:
            raise ValueError(f"Possible truncated pitch export: {path.name}")
    if len(observed) < .95*len(games):
        raise ValueError(f"Triple-A game coverage below 95%: {len(observed)}/{len(games)}")
    return hitters, pitches, {"games": len(observed), "scheduled": len(games), "pitches": count}
