"""Build private, adjacent-season cohorts. No network or publication side effects."""

import argparse
import csv
import hashlib
import json
from collections import Counter, defaultdict
from pathlib import Path
from statistics import mean

from build_preview import percentile
from international import NPB_HISTORICAL, NPB_LINKS, leaderboard, name_key
from transition_sources import ROOT, inputs


def registry(folder):
    by_fg, by_mlb, npb = defaultdict(set), {}, defaultdict(set)
    for suffix in "0123456789abcdef":
        with (folder / f"people-{suffix}.csv").open(encoding="utf-8-sig") as f:
            for row in csv.DictReader(f):
                if row["key_fangraphs"] and row["key_npb"]:
                    npb[row["key_fangraphs"]].add(row["key_npb"])
                pid = row["key_mlbam"]
                if not pid:
                    continue
                if row["key_fangraphs"]:
                    by_fg[row["key_fangraphs"]].add(int(pid))
                if row["mlb_played_first"]:
                    by_mlb[int(pid)] = (int(row["birth_year"] or 0), int(row["mlb_played_first"]))
    return by_fg, by_mlb, npb


def line(pid, name, n, role, walks, strikeouts, power):
    values = [walks / n, strikeouts / n, power] if n else None
    return {"id": pid, "name": name, "n": n, "role": role, "values": values}


def role(pitch, starts, games):
    if not pitch:
        return "Hitter"
    return "Starter" if 2 * starts >= games else "Reliever"


def rank(rows):
    groups = defaultdict(list)
    for row in rows:
        if row["n"] >= 100:
            groups[row["role"]].append(row)
    for pool in groups.values():
        cols = list(map(sorted, zip(*(p["values"] for p in pool))))
        for p in pool:
            p["ranks"] = [percentile(x, col) for x, col in zip(p["values"], cols)]
    return rows


def mlb(folder, year, pitch):
    side = "pitching" if pitch else "hitting"
    data = json.loads((folder / f"{year}-{side}.json").read_bytes())["stats"][0]
    rows = {}
    if data["totalSplits"] != len(data["splits"]) or len(data["splits"]) < 300:
        raise ValueError(f"Incomplete MLB {year} {side}")
    for item in data["splits"]:
        player, s = item["player"], item["stat"]
        pid = player["id"]
        if pid in rows or int(item["season"]) != year:
            raise ValueError(f"Invalid MLB player-season {year} {pid}")
        n = s.get("battersFaced" if pitch else "plateAppearances", 0)
        if not n:
            continue
        power = (
            s["homeRuns"] / n
            if pitch
            else (s["totalBases"] - s["hits"]) / s["atBats"]
            if s["atBats"]
            else None
        )
        rows[pid] = line(
            pid,
            player["fullName"],
            n,
            role(pitch, s.get("gamesStarted"), s.get("gamesPitched")),
            s["baseOnBalls"],
            s["strikeOuts"],
            power,
        )
    rank(rows.values())
    return rows


def foreign(path, year, pitch):
    rows, seen = [], set()
    for s in leaderboard(path):
        uid = str(s["UPID"])
        if s["Season"] != year or uid in seen or uid in ("", "None"):
            raise ValueError(f"Invalid player-season {path.name} {uid}")
        seen.add(uid)
        n = s["TBF" if pitch else "PA"]
        if n < 100:
            continue
        p = line(
            uid,
            s["PlayerName"].strip(),
            n,
            role(pitch, s.get("GS"), s["G"]),
            s["BB"],
            s["SO"],
            s["HR"] / n if pitch else s["ISO"],
        )
        p["age"] = s["Age"]
        rows.append(p)
    return rank(rows)


def identify(player, year, names, fg, people):
    def compatible(pid):
        born = people.get(pid, (0, 0))[0]
        return born and player["age"] is not None and year - born - player["age"] in (0, 1)

    ids = fg.get(player["id"], set())
    if ids:
        if len(ids) == 1:
            pid = next(iter(ids))
            if pid not in people or compatible(pid):
                return pid, "register"
        return None, "conflict"
    key = name_key(player["name"])
    candidates = [pid for pid in names.get(key, []) if compatible(pid)]
    if key and len(candidates) == 1:
        return candidates[0], "name_age"
    return None, "ambiguous" if candidates else "unlinked"


def features(row, history, pitch):
    """Only source-year and earlier observations. No destination role or playing time."""
    year, pid, old = row["year"], row["mlbam"], row["source"]
    row["overlap"] = pid in history[year - 1, pitch]
    pool = [
        p for p in history[year - 1, pitch].values() if p["role"] == old["role"] and p["n"] >= 100
    ]
    cols = list(map(sorted, zip(*(p["values"] for p in pool))))
    row["base"] = list(map(mean, cols))
    row["mapped"] = [c[round((len(c) - 1) * r / 100)] for c, r in zip(cols, old["ranks"])]
    prior = [
        history[y, pitch][pid]
        for y in range(year - 4, year)
        if pid in history[y, pitch] and None not in history[y, pitch][pid]["values"]
    ]
    row["prior_n"] = sum(p["n"] for p in prior)
    row["prior"] = (
        [sum(p["values"][j] * p["n"] for p in prior) / row["prior_n"] for j in range(3)]
        if prior
        else None
    )


def build(folder):
    fg, people, npb = registry(folder)
    reviewed = NPB_HISTORICAL | NPB_LINKS
    rows = []
    history = {
        (y, pitch): mlb(folder, y, pitch) for y in range(2015, 2027) for pitch in (False, True)
    }
    for year in range(2018, 2026):
        for pitch in (False, True):
            target = history[year + 1, pitch]
            names = defaultdict(list)
            for pid, item in target.items():
                names[name_key(item["name"])].append(pid)
            batch = []
            for league in ["npb"] if year == 2018 else ["npb", "kbo"]:
                side = "pit" if pitch else "bat"
                for source in foreign(folder / f"{league}-{year}-{side}.html", year, pitch):
                    if league == "npb":
                        link = reviewed.get("npb:" + source["id"])
                        official = set(npb.get(source["id"], ()))
                        if link and link[0] == source["name"]:
                            official.add(link[1])
                        if len(official) == 1:
                            source["npb_id"] = official.pop()
                    pid, method = identify(source, year, names, fg, people)
                    if pid in target and name_key(source["name"]) != name_key(target[pid]["name"]):
                        pid, method = None, "conflict"
                    debut = people.get(pid, (0, None))[1]
                    batch.append(
                        {
                            "year": year + 1,
                            "league": league,
                            "source": source,
                            "method": method,
                            "mlbam": pid,
                            "target": target.get(pid),
                            "debut": debut,
                        }
                    )
            counts = Counter(row["mlbam"] for row in batch if row["target"])
            for row in batch:
                if counts[row["mlbam"]] > 1:
                    row.update(method="ambiguous", target=None)
                if row["target"]:
                    features(row, history, pitch)
                rows.append(row)
    return rows


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--folder", type=Path, default=ROOT)
    folder = parser.parse_args().folder
    rows = build(folder)
    manifest = {
        name: hashlib.sha256((folder / name).read_bytes()).hexdigest() for name, _ in inputs()
    }
    (folder / "cohort.json").write_text(
        json.dumps({"inputs": manifest, "rows": rows}, allow_nan=False), encoding="utf8"
    )
    print(len(rows), "source seasons", sum(bool(r["target"]) for r in rows), "linked MLB lines")
