"""Build private, dated acquisition cohorts without changing production fit scores."""
from collections import Counter, defaultdict
import hashlib
import json
import math

MARKETS = {"Signed as Free Agent": "signing", "Trade": "trade"}
LEVELS = {11: "AAA", 12: "AA", 13: "High-A", 14: "A", 16: "Rookie"}


def minor_profiles(folder, year):
    # Highest qualified level. Never treat minor-league lines as MLB tracking.
    out = {}
    for level, label in LEVELS.items():
        for side, field in (("pitching", "battersFaced"), ("hitting", "plateAppearances")):
            src = folder / f"{year}-{level}-{side}.json"
            stats = json.loads(src.read_bytes())["stats"][0]
            if len(stats["splits"]) != stats["totalSplits"]:
                raise ValueError(f"Partial file {src.name}")
            for line in stats["splits"]:
                n = line["stat"].get(field) or 0
                if n >= 30:
                    role = "Pitcher" if side == "pitching" else "Hitter"
                    out.setdefault(line["player"]["id"], (label, role, n))
    return out


def cohort(season, clubs, metrics, minor, audit):
    year = season["year"]
    people = season["people"]
    start, end = f"{year}-11-01", f"{year+1}-02-28"
    seen = set()

    def profile(pid, market, club, date, **extra):
        p = people.get(pid)
        values = {}
        if p:
            level, role, pos, n = "MLB", p["role"], p["pos"], p["n"]
            raw = season["traits"].get(pid, {})
            for key in metrics[role == "Hitter"]:
                value = raw.get(key)
                if value is not None and math.isfinite(value) and 0 <= value <= 100:
                    values[key] = value
        else:
            level, role, n = minor.get(pid, ("unknown", "unknown", None))
            pos = role
        return dict(year=year, market=market, club=club, pid=pid, date=date, level=level,
                    role=role, position=pos, workload=n, traits=values, **extra)

    for pid, p in sorted(people.items()):
        if pid and p["club"] in clubs:
            yield profile(pid, "roster", p["club"], None)

    for pick, club, pid, pitch, hs in sorted(season["draft"]):
        if not pid or club not in clubs or not 1 <= pick <= 300:
            audit["invalid_draft"] += 1
            continue
        if ("draft", pid) in seen:
            audit["duplicate_draft"] += 1
            continue
        seen.add(("draft", pid))
        traits = {"pitch": 100*pitch}
        if hs is not None:
            traits["high_school"] = 100*hs
        yield dict(year=year, market="draft", club=club, pid=pid, level="draft", date=None,
                   role="Pitcher" if pitch else "Hitter", pick=pick, traits=traits)

    # An explicit trade source overrides season affiliation. Remember intervening
    # arrivals for later signings, even when the earlier move was a waiver.
    previous = {pid: p["club"] for pid, p in people.items()}
    for day, event, pid, kind, club, source in sorted(season["events"]):
        if not start <= day <= end or not pid or club not in clubs:
            if start <= day <= end and kind in MARKETS:
                audit["missing_player_or_club"] += 1
            continue
        if kind == "Claimed Off Waivers":
            previous[pid] = club
            continue
        if kind not in MARKETS:
            continue
        key = (day, pid, kind, club)
        if key in seen:
            audit["duplicate_event"] += 1
            continue
        seen.add(key)
        origin = source if source in clubs else previous.get(pid)
        previous[pid] = club
        if origin == club:
            audit["same_club"] += 1
            continue
        if origin is None:
            audit["unknown_origin"] += 1
        yield profile(pid, MARKETS[kind], club, day, origin=origin, event=event)


def stratum(row):
    if row["market"] == "draft":
        return row["year"], "draft", (row["pick"]-1)//30
    n = row["workload"]
    return (row["year"], row["market"], row["level"], row["role"], row["position"],
            None if n is None else int(n >= 200)+int(n >= 400))


def comparisons(rows):
    groups = defaultdict(list)
    for r in rows:
        if r.get("origin", True) is not None:
            groups[stratum(r)].append(r)
    for group in groups.values():
        for r in group:
            for metric, value in r["traits"].items():
                peers = {p["pid"]: p["traits"][metric] for p in group
                         if p["club"] != r["club"] and p["pid"] != r["pid"] and metric in p["traits"]}
                if peers:
                    yield dict(year=r["year"], market=r["market"], club=r["club"], pid=r["pid"],
                               event=r.get("event"), metric=metric, value=value, n=len(peers),
                               reference=sum(peers.values())/len(peers))


def coverage(rows):
    counts = defaultdict(Counter)
    for row in rows:
        c = counts[row["year"], row["market"], row["role"], row["level"]]
        c["total"] += 1
        c["missing_all_traits"] += not row["traits"]
        c["unknown_origin"] += row.get("origin", True) is None
        c.update(row["traits"].keys())
    return [dict(year=y, market=m, role=r, level=l, **c) for (y, m, r, l), c in sorted(counts.items())]


def build():
    from intel_data import BAT, PITCH, SLUGS
    from intel_seasons import folder, read
    audit = Counter()
    rows = []
    for year in range(2021, 2026):
        season = read(year)
        if season["year"] != year:
            raise ValueError("Mismatched season")
        rows.extend(cohort(season, SLUGS, (PITCH, BAT), minor_profiles(folder, year), audit))
    pairs = list(comparisons(rows))
    report = dict(version="cohort-v1", audit=audit, coverage=coverage(rows), rows=rows, pairs=pairs)
    payload = json.dumps(report, sort_keys=True, allow_nan=False).encode()
    path = folder / f"cohort-v1-{hashlib.sha256(payload).hexdigest()[:12]}.json"
    if not path.exists():
        path.write_bytes(payload)
    print(path.name, audit)
    for market in ("roster", "signing", "trade", "draft"):
        subset = [r for r in rows if r["market"] == market]
        print(market, len(subset), len({r["club"] for r in subset}), Counter(r["level"] for r in subset),
              "measured", sum(bool(r["traits"]) for r in subset),
              "matched", len({(p["year"], p["pid"], p["event"]) for p in pairs if p["market"] == market}))


if __name__ == "__main__":
    build()
