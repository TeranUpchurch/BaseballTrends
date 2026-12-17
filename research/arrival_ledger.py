"""Match MLB signing events to prior-league performance independently of MLB outcomes."""

import json
from collections import Counter, defaultdict
from datetime import date, timedelta
from hashlib import sha256

from arrival_sources import CACHE, OPEN, ROOT, fetch, jobs
from international import leaderboard, name_key
from refresh_daily import API, SLUGS
from transition_dataset import features, mlb, registry
from transition_freeze import verified

DIGEST = "fee8b9b86bb323c63fb16d7440c4f074f3de073eca52954efe909e48a20f7100"


def signings(events, year):
    seen = set()
    for e in sorted(events, key=lambda e: (e["date"], e["id"])):
        pid = e.get("person", {}).get("id")
        if (
            not pid
            or e["typeCode"] != "SFA"
            or e.get("toTeam", {}).get("id") not in SLUGS
            or not f"{year - 1}-10-01" <= e["date"] < OPEN[year].isoformat()
            or pid in seen
        ):
            continue
        seen.add(pid)
        yield e


def candidates(profiles, events, year):
    by_name = defaultdict(list)
    for key, r in profiles.items():
        by_name[name_key(r["source"]["name"])].append(key)
    for e in signings(events, year):
        name = name_key(e["person"].get("fullName", ""))
        if name and name in by_name:
            yield e, by_name[name]


def matches(profiles, events, year, bios):
    result, rejected = {}, Counter()
    for e, keys in candidates(profiles, events, year):
        pid = e["person"]["id"]
        bio = bios.get(pid, {})
        birth = bio.get("birthDate")
        position = bio.get("primaryPosition", {}).get("type")
        if not birth or not position:
            rejected["missing_bio"] += 1
            continue
        eligible = []
        for key in keys:
            r = profiles[key]
            age = r["source"]["age"]
            if (
                r["mlbam"] in (None, pid)
                and r["method"] != "conflict"
                and age is not None
                and year - 1 - int(birth[:4]) - age in (0, 1)
                and (position == "Pitcher") == (r["source"]["role"] != "Hitter")
            ):
                eligible.append(key)
        if len(eligible) != 1:
            rejected["ambiguous_or_mismatch"] += 1
            continue
        key = eligible[0]
        if key in result:
            raise ValueError("Multiple MLB players for one overseas identity")
        day = e["date"]
        result[key] = {
            "mlbam": pid,
            "event": e["id"],
            "date": day,
            "club": e["toTeam"]["id"],
            "source": API + f"transactions?playerId={pid}&startDate={day}&endDate={day}",
            "minor": "minor league" in e["description"].lower(),
            "name": e["person"]["fullName"],
            "description": e["description"],
            "identity": "register" if profiles[key]["mlbam"] else "name_age_position",
        }
    return result, rejected


def historic_bios(ids, download):
    result = {}
    for i in range(0, len(ids), 40):
        batch = ",".join(map(str, ids[i : i + 40]))
        name = "players-" + sha256(batch.encode()).hexdigest()[:16] + ".json"
        if download:
            fetch(CACHE, API + "people?personIds=" + batch, name)
        result.update({p["id"]: p for p in json.loads((CACHE / name).read_bytes())["people"]})
    if set(result) != set(ids):
        raise ValueError("Incomplete MLB identity data")
    return result


def attach_usage(rows, path):
    """Add source workloads only, including relief frequency inside each role."""
    by_file = defaultdict(list)
    for row in rows:
        if row["source"]["role"] != "Hitter":
            by_file[path / f"{row['league']}-{row['year'] - 1}-pit.html"].append(row)
    for filename, group in by_file.items():
        stats = {str(s["UPID"]): s for s in leaderboard(filename)}
        for row in group:
            line = stats[row["source"]["id"]]
            if line["TBF"] != row["source"]["n"] or line["Season"] != row["year"] - 1:
                raise ValueError("Usage disagrees with source performance")
            row["usage"] = [line["GS"] / line["G"], line["TBF"] / line["G"]]


def historical(download=False):
    cohort = json.loads((ROOT / "cohort.json").read_bytes())["rows"]
    fg, _, _ = registry(ROOT)
    history = {(y, p): mlb(ROOT, y, p) for p in (False, True) for y in range(2015, 2027)}
    rows = []
    for year in range(2019, 2027):
        events = [
            e
            for name, _ in jobs(year)
            for e in json.loads((CACHE / name).read_bytes())["transactions"]
        ]
        profiles = {}
        for record in cohort:
            if record["year"] != year:
                continue
            # Never use a join inferred from a future MLB box score for admission.
            s = record["source"]
            side = "bat" if s["role"] == "Hitter" else "pit"
            key = f"{record['league']}:{s['id']}:{side}"
            ids = fg.get(s["id"], set())
            profiles[key] = {
                "year": year,
                "source": s,
                "league": record["league"],
                "mlbam": next(iter(ids)) if len(ids) == 1 else None,
                "method": "conflict" if len(ids) > 1 else "candidate",
            }
        ids = sorted({e["person"]["id"] for e, _ in candidates(profiles, events, year)})
        evidence, rejected = matches(profiles, events, year, historic_bios(ids, download))
        print(year, len(evidence), dict(rejected))
        for key, signing in evidence.items():
            p = profiles[key]
            p.update(key=key, signing=signing, mlbam=signing["mlbam"])
            pitch = key.endswith(":pit")
            features(p, history, pitch)
            p["target"] = history[year, pitch].get(p["mlbam"])
            rows.append(p)
    attach_usage(rows, ROOT)
    return rows


def transaction_window(stage, day):
    """Never treat gaps in the daily feed as days without arrivals."""
    cursor = date(2026, 10, 1)
    end = date.fromisoformat(day)
    events = []
    for path in sorted(stage.glob("transactions-*.json")):
        start, stop = map(date.fromisoformat, (path.stem[13:23], path.stem[-10:]))
        if stop < cursor:
            continue
        if start > cursor or stop > end:
            raise ValueError(f"Incomplete transaction window at {cursor}")
        events.extend(json.loads(path.read_bytes())["transactions"])
        cursor = stop + timedelta(days=1)
    if cursor <= end:
        raise ValueError(f"Missing transactions from {cursor}")
    return events


def current(stage, folder):
    profiles = verified(folder, DIGEST)
    day = json.loads((stage / "completed.json").read_bytes())["asOf"]
    events = transaction_window(stage, day)
    bios = {
        p["id"]: p for f in stage.glob("bios-*.json") for p in json.loads(f.read_bytes())["people"]
    }
    return matches(profiles, events, 2027, bios)
