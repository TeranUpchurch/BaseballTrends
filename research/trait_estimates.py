"""Private B2 matched trait estimates. No organization rankings."""
from collections import Counter, defaultdict
import hashlib
import json
import math
from statistics import mean

from acquisition_cohort import comparisons

PITCH = ("fastball_extension", "angle", "ff_ivb", "ff_usage", "sinker_usage", "breaking_usage")
BAT = ("chase", "contact", "pull_air", "speed_order", "fielding")


def collect():
    from collect_lab import CACHE
    from refresh_daily import download_all
    root = "https://baseballsavant.mlb.com/leaderboard/"
    jobs = []
    for y in range(2021, 2026):
        jobs.extend([
            (f"direction-{y}.csv", root+f"batted-ball?type=batter&year={y}&seasonStart={y}&seasonEnd={y}&min=1&csv=true"),
            (f"discipline-{y}.csv", root+f"custom?year={y}&type=batter&filter=&min=100&selections=pa,oz_swing_percent,whiff_percent&csv=true"),
        ])
    download_all(CACHE, jobs)


def enrich(rows, year):
    from mechanics import metrics, table
    from exchange import fielders
    from build_preview import percentile

    raw = defaultdict(dict)
    for pid, r in metrics(year).items():
        for i, key in [(1, "ff_ivb"), (20, "ff_usage"), (21, "sinker_usage"), (23, "breaking_usage")]:
            if i in r:
                raw[pid][key] = r[i]
    for r in table("direction", year):
        if int(r["year"]) != year:
            raise ValueError("Wrong direction season")
        if int(r["bbe"]) >= 50 and r["pull_air_rate"]:
            raw[int(r["id"])]["pull_air"] = float(r["pull_air_rate"])
    for r in table("discipline", year):
        if int(r["year"]) != year:
            raise ValueError("Wrong discipline season")
        if int(r["pa"]) >= 100:
            pid = int(r["player_id"])
            if r["oz_swing_percent"]:
                raw[pid]["chase"] = float(r["oz_swing_percent"])
            if r["whiff_percent"]:
                raw[pid]["contact"] = 100-float(r["whiff_percent"])
    for pid, r in fielders(year).items():
        if r[13] is not None:
            raw[pid]["fielding"] = r[13]  # fielding runs rate percentile within position
    dist = defaultdict(list)
    for vals in raw.values():
        for metric, value in vals.items():
            dist[metric].append(value)
    for values in dist.values():
        values.sort()
    for r in rows:
        if r["year"] != year:
            continue
        names = BAT if r["role"] == "Hitter" else PITCH
        traits = {k: v for k, v in r["traits"].items() if k in names}
        for k, v in raw[r["pid"]].items():
            if k in names:
                traits[k] = v if k == "fielding" else percentile(v, dist[k])
        r["traits"] = traits


def estimate(group):
    # An individual who moved twice gets only one vote per club, market and trait.
    people = defaultdict(list)
    for p in group:
        people[p["pid"]].append(p)
    def average(key):
        return mean(mean(r[key] for r in events) for events in people.values())
    observed, reference = average("value"), average("reference")
    n = len(people)
    result = dict(n=n, seasons=sorted({p["year"] for p in group}), observed=observed,
                  reference=reference, gap=observed-reference, shrunk=(observed-reference)*n/(n+10))
    if n >= 3 and len(result["seasons"]) >= 2:
        deltas = [mean(r["value"]-r["reference"] for r in events) for events in people.values()]
        se = math.sqrt(sum((v-result["gap"])**2 for v in deltas)/(n*(n-1)))
        result["player_se"] = se
        omitted = [mean(mean(r["value"]-r["reference"] for r in events if r["year"] != y)
                        for events in people.values() if any(r["year"] != y for r in events))
                   for y in result["seasons"]]
        result["omit_year_range"] = [min(omitted), max(omitted)]
        result["stable_sign"] = min(omitted)*max(omitted) > 0
    return result


def build():
    from intel_seasons import folder
    src = folder/"cohort-v1-4dc0637298e5.json"
    content = src.read_bytes()
    if not hashlib.sha256(content).hexdigest().startswith("4dc0637298e5"):
        raise ValueError("Run and verify B1 before B2")
    rows = [r for r in json.loads(content)["rows"] if r["market"] in ("signing", "trade") and r["level"] == "MLB"]
    for year in range(2021, 2026):
        enrich(rows, year)
    groups = defaultdict(list)
    for pair in comparisons(rows):
        if pair["n"] >= 3:
            groups[pair["club"], pair["market"], pair["metric"]].append(pair)
    results = [dict(club=c, market=m, trait=k, **estimate(g)) for (c, m, k), g in sorted(groups.items())]
    payload = json.dumps(dict(source=src.name, estimates=results, evidence=[groups[k] for k in sorted(groups)]),
                         sort_keys=True, allow_nan=False).encode()
    path = folder / f"traits-v1-{hashlib.sha256(payload).hexdigest()[:12]}.json"
    if not path.exists():
        path.write_bytes(payload)
    print(path.name, len(results), Counter(r["trait"] for r in results))
    for n in (3, 5, 8, 10):
        enough = [r for r in results if r["n"] >= n and len(r["seasons"]) >= 3]
        print(n, len(enough), sum(r["stable_sign"] for r in enough), Counter(r["market"] for r in enough))


if __name__ == "__main__":
    import sys
    if "--collect" in sys.argv:
        collect()
    build()
