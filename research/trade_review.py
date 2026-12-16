"""Private C3 buyer trials using immutable November 1 and July 1 snapshots."""
import argparse
from collections import Counter, defaultdict
from contextlib import closing
from datetime import date
import gzip
import json
import math
from pathlib import Path
import random
from statistics import fmean

from prospective import MARKETS, ROOT, SLUGS, audit, measure, pacific_today
from release_review import metrics, readonly

FIRST_YEAR = 2027
CONTROL, TRIAL = "control", "package"
MODELS = (CONTROL, TRIAL)


def windows(market, end, deadlines):
    for year in range(FIRST_YEAR, int(end[:4]) + 1):
        if market == "winter":
            start, stop = f"{year}-11-01", f"{year+1}-02-28"
        else:
            start, stop = f"{year}-07-01", deadlines.get(str(year))
            if stop and (date.fromisoformat(stop).isoformat() != stop or not start < stop <= f"{year}-08-15"):
                raise ValueError("Invalid official deadline")
        if start <= end:
            yield year, start, stop


def components(events):
    """Conservatively cluster same-day linked club pairs, including unscored legs."""
    groups = {}
    for day, _, source, club in events:
        if source not in SLUGS or club not in SLUGS or source == club:
            continue
        clubs = groups.get((day, source), {source}) | groups.get((day, club), {club})
        for c in clubs:
            groups[day, c] = clubs
    return {key: (key[0], min(clubs)) for key, clubs in groups.items()}


def score(ranks, source, dest):
    p = dict(ranks)
    if (len(ranks) != 29 or set(p) != set(SLUGS) - {source} or
            not all(v > 0 for v in p.values()) or not math.isclose(sum(p.values()), 1)):
        raise ValueError("Invalid buyer probabilities")
    return (*measure(ranks, dest)[:2], -math.log(p[dest]), max(p.values()))


def cohort(db, start, stop):
    audit(db, start)
    blob, = db.execute("SELECT context FROM days WHERE day=?", (start,)).fetchone()
    context = json.loads(gzip.decompress(blob))
    versions = context.get("modelVersions")
    if not versions:
        raise ValueError("Missing frozen model versions")
    codes = [versions[2][MARKETS[1].index(k)] for k in MODELS]
    if any(v % 10000 != 100 for v in codes) or codes[0] != codes[1]:
        raise ValueError("Register a new trial for a changed trade revision")
    roles = {int(pid): role or "unknown" for pid, _, _, role, _ in context["roster"]}
    players = {}
    for pid, raw in db.execute("SELECT player,payload FROM predictions WHERE day=?", (start,)):
        p = json.loads(gzip.decompress(raw))
        if p["trade"]:
            players[pid] = p
    events = db.execute("SELECT day,player,source,club FROM outcomes WHERE trade=1 AND day>? AND day<=? "
                        "ORDER BY day,player,club", (start, stop)).fetchall()
    keys = components(events)
    counts = Counter((d, p) for d, p, *_ in events)
    seen, rows, excluded = {}, [], Counter()
    for d, pid, source, dest in events:
        if pid in seen:
            if d != seen[pid]:
                excluded["later_trade"] += 1
            continue
        seen[pid] = d
        if counts[d, pid] != 1 or source not in SLUGS or dest not in SLUGS or source == dest:
            excluded["ambiguous"] += 1
        elif pid not in players:
            excluded["untracked"] += 1
        elif players[pid]["origin"] != source:
            excluded["wrong_origin"] += 1
        else:
            models = players[pid]["models"]
            pair = tuple(score(models[m], source, dest) for m in MODELS) if all(m in models for m in MODELS) else None
            rows.append((keys[d, source], roles.get(pid, "unknown"), pair))
    return rows, dict(versions=codes, tracked=len(players), excluded=excluded)


def grouped(rows):
    deals = defaultdict(list)
    for key, _, pair in rows:
        deals[key].append(pair)
    # Never change the composition of a package to hide missing forecasts.
    return [pairs for pairs in deals.values() if all(pairs)]


def stats(rows, reveal=False):
    groups = grouped(rows)
    n = sum(map(len, groups))
    out = dict(eligible=len(rows), paired=n, deals=len(groups), missing=len(rows)-n)
    if groups and reveal:
        # One vote per deal. Compute calibration over actual player-level top shares.
        for i, model in enumerate(MODELS):
            scores = [metrics([pair[i] for pair in group]) for group in groups]
            out[model] = {k: fmean(s[k] for s in scores) for k in ("first", "five", "loss")}
            out[model]["player_calibration"] = metrics([pair[i] for g in groups for pair in g])["calibration"]
    return out


def decide(rows, years):
    groups = grouped(rows)
    gains = [fmean(a[2] - b[2] for a, b in g) for g in groups]
    rng = random.Random(20261216)
    draws = sorted(fmean(rng.choices(gains, k=len(groups))) for _ in range(10000))
    total = stats(rows, True)
    a, b = total[CONTROL], total[TRIAL]
    checks = dict(loss=draws[249] > 0, beats_uniform=b["loss"] < math.log(29),
                  coverage=total["paired"] / total["eligible"] >= .95,
                  repeated=sum(y[TRIAL]["loss"] < y[CONTROL]["loss"] for y in years if y["deals"]) >= 2,
                  first=b["first"] > a["first"], five=b["five"] >= a["five"] - .01,
                  calibration=b["player_calibration"] <= a["player_calibration"] + .01)
    return dict(status="manual review" if all(checks.values()) else "hold",
                checks=checks, loss_reduction_95=[draws[249], draws[9749]])


def market_report(db, market, end, deadlines):
    seasons, rows = {}, []
    result = dict(status="collecting", seasons=seasons)
    for year, start, stop in windows(market, end, deadlines):
        if not stop:
            result.update(status="awaiting official deadline", year=year)
            break
        if not db.execute("SELECT 1 FROM days WHERE day=?", (start,)).fetchone():
            seasons[year] = {"missing_cutoff": start}
            continue
        if end <= stop:
            result.update(active=start)
            break
        cases, meta = cohort(db, start, stop)
        seasons[year] = dict(meta, **stats(cases), start=start, stop=stop)
        rows.extend(cases)
        if len(grouped(rows)) >= 150 and sum(s.get("deals", 0) > 0 for s in seasons.values()) >= 2:
            valid = [s for s in seasons.values() if "start" in s]
            for s in valid:
                s.update(stats([r for r in rows if s["start"] < r[0][0] <= s["stop"]], True))
            result.update(decide(rows, valid))
            break
    reveal = "checks" in result
    incomplete = {key for key, _, pair in rows if not pair}
    role_rows = defaultdict(list)
    for key, role, pair in rows:
        role_rows[role].append((key, role, None if key in incomplete else pair))
    result.update(total=stats(rows, reveal), roles={r: stats(subset, reveal) for r, subset in role_rows.items()})
    return result


def run(folder):
    path = folder / "official-deadlines.json"
    deadlines = json.loads(path.read_bytes()) if path.exists() else {}
    with closing(readonly(folder / "prospective.sqlite3")) as db:
        latest = db.execute("SELECT MAX(day) FROM days").fetchone()[0]
        if not latest:
            raise ValueError("Empty archive")
        end = min(latest, pacific_today().isoformat())
        return dict(as_of=end, models=MODELS, **{m: market_report(db, m, end, deadlines)
                                                for m in ("winter", "deadline")})


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, default=ROOT / "data")
    print(json.dumps(run(parser.parse_args().data), indent=2, allow_nan=False))
