"""C3 registration 1. Aggregate, read-only, private. No publication hooks."""
import argparse
from bisect import bisect_left
from collections import Counter, defaultdict
from contextlib import closing
from datetime import date
import gzip
import json
import math
from pathlib import Path
import random
import sqlite3
from statistics import fmean

from prospective import ROOT, SLUGS, audit, measure, pacific_today
from shadow import OPENINGS, VACANCY, load_day

START = "2026-12-16"
CONTROL = "vacancy-v1"
TRIAL = "dated-openings-v1"
VARIANT = "shared_slots"


def winter(day):
    d = date.fromisoformat(day)
    if d.month >= 11:
        return d.year
    if d.month <= 2:
        return d.year - 1
    return None


def agreements(path):
    result = {}
    if path.exists():
        for pid, moved, agreed in json.loads(path.read_bytes()):
            key = (int(pid), moved)
            if (date.fromisoformat(agreed).isoformat() != agreed or date.fromisoformat(moved).isoformat() != moved
                    or agreed > moved or key in result):
                raise ValueError("Invalid or duplicate agreement cutoff")
            result[key] = agreed
    return result


def score(ranking, origin, dest):
    weights = dict(ranking)
    if (len(ranking) != len(SLUGS) or set(weights) != set(SLUGS)
            or not all(v > 0 for v in weights.values()) or not math.isclose(sum(weights.values()), 1)):
        raise ValueError("Invalid club distribution")
    weights.pop(origin)
    total = sum(weights.values())
    first, five, *_ = measure(list(weights.items()), dest)
    return first, five, -math.log(weights[dest] / total), max(weights.values()) / total


def batch(public, private, day):
    audit(public, day)
    context = public.execute("SELECT context FROM days WHERE day=?", (day,)).fetchone()[0]
    roles = {int(p): role for p, _, _, role, _ in json.loads(gzip.decompress(context))["roster"]}
    control = load_day(public, private, day, CONTROL) or {}
    trial = load_day(public, private, day, TRIAL) or {}
    if trial and control:
        params = private.execute("SELECT DISTINCT params FROM runs WHERE day=? AND version IN (?,?)",
                                 (day, CONTROL, TRIAL)).fetchall()
        if len(params) != 1:
            raise ValueError("Different parameter sets")
    return roles, control, trial


def pairs(public, private, end, cutoffs, excluded):
    days = [r[0] for r in public.execute("SELECT day FROM days WHERE day BETWEEN ? AND ? ORDER BY day",
                                         (START, end))]
    moves = public.execute("SELECT day,player,trade,club FROM outcomes WHERE day BETWEEN ? AND ? "
                           "ORDER BY day,player,club", (START, end)).fetchall()
    counts = Counter((day, pid) for day, pid, *_ in moves)
    previous, pending = {}, defaultdict(list)
    for moved, pid, trade, dest in moves:
        last = previous.get(pid)
        previous[pid] = moved
        if trade or winter(moved) is None:
            continue
        cutoff = cutoffs.get((pid, moved), moved)
        idx = bisect_left(days, cutoff)
        if counts[moved, pid] > 1 or not idx or (last and last > days[idx-1]):
            excluded["ambiguous_or_no_prior_day"] += 1
            continue
        pending[days[idx-1]].append((winter(moved), pid, dest))

    for day, events in sorted(pending.items()):
        roles, control, trial = batch(public, private, day)
        for year, pid, dest in events:
            raw = public.execute("SELECT payload FROM predictions WHERE day=? AND player=?", (day, pid)).fetchone()
            row = json.loads(gzip.decompress(raw[0])) if raw else None
            if not row or row["trade"] or row["origin"] == dest:
                excluded["untracked_or_return"] += 1
                continue
            key, origin = str(pid), row["origin"]
            baseline = control.get(key, {}).get("rolling")
            candidate = trial.get(key, {})
            role = roles.get(pid) or "unknown"
            if not baseline or VARIANT not in candidate:
                reason = "missing_trial" if baseline else "missing_rolling"
                yield year, pid, role, reason, None
                continue
            if baseline != candidate["rolling"] or dict(baseline)[origin] != dict(candidate[VARIANT])[origin]:
                raise ValueError("Inconsistent control or return share")
            yield year, pid, role, None, (score(baseline, origin, dest), score(candidate[VARIANT], origin, dest))


def metrics(rows):
    first, five, loss, _ = zip(*rows)
    bins = Counter()
    for hit, _, _, top in rows:
        bins[sum(top >= edge for edge in (.05, .1, .2))] += top - hit
    return dict(first=fmean(first), five=fmean(five), loss=fmean(loss),
                calibration=sum(map(abs, bins.values())) / len(rows))


def interval(rows):
    # Resample players with all their decisions, preserving each matched pair.
    groups = defaultdict(list)
    for _, pid, _, _, (a, b) in rows:
        groups[pid].append(b[0] - a[0])
    values = [(sum(v), len(v)) for v in groups.values()]
    rng = random.Random(20261216)
    draws = []
    for _ in range(10000):
        gains, counts = zip(*rng.choices(values, k=len(values)))
        draws.append(sum(gains) / sum(counts))
    draws.sort()
    return [draws[249], draws[9749]]


def summary(rows, reveal):
    matched = [r[-1] for r in rows if r[-1]]
    out = dict(eligible=len(rows), paired=len(matched), missing=Counter(r[3] for r in rows if r[3]))
    if matched and reveal:
        out["rolling"], out[VARIANT] = map(metrics, zip(*matched))
    return out


def report(rows, asof):
    # Fix the first qualifying end of February even when run years later.
    boundary = None
    for y in sorted({r[0] for r in rows}):
        if asof < f"{y+1}-03-01":
            continue
        complete = [r for r in rows if r[0] <= y and r[-1]]
        if len(complete) >= 200 and len({r[0] for r in complete}) >= 2:
            boundary = y
            rows = [r for r in rows if r[0] <= y]
            break
    reveal = boundary is not None
    out = dict(status="collecting", through_winter=boundary, total=summary(rows, reveal),
               start=START, control=CONTROL, trial=TRIAL, variant=VARIANT)
    for i, name in [(0, "winters"), (2, "roles")]:
        out[name] = {k: summary([r for r in rows if r[i] == k], reveal) for k in sorted({r[i] for r in rows})}
    if reveal:
        total = out["total"]
        a, b = total["rolling"], total[VARIANT]
        out["first_gain_95"] = interval(complete)
        checks = dict(coverage=total["paired"] / total["eligible"] >= .95,
                      first=out["first_gain_95"][0] > 0,
                      repeat=sum(w[VARIANT]["first"] > w["rolling"]["first"]
                                 for w in out["winters"].values() if w["paired"]) >= 2,
                      five=b["five"] >= a["five"] - .01,
                      loss=b["loss"] <= a["loss"] + .01,
                      calibration=b["calibration"] <= a["calibration"] + .01)
        out.update(checks=checks, status="manual review" if all(checks.values()) else "hold")
    return out


def readonly(path):
    db = sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True)
    db.execute("BEGIN")
    return db


def health(public, private, end):
    versions = {v for v, in private.execute("SELECT DISTINCT version FROM runs WHERE day BETWEEN ? AND ?",
                                             (START, end)) if v.startswith(("vacancy-v", "dated-openings-v"))}
    if versions - {CONTROL, TRIAL} or (VACANCY, OPENINGS) != (CONTROL, TRIAL):
        raise ValueError("Re-register changed model revisions")
    days = {d for d, in public.execute("SELECT day FROM days WHERE day BETWEEN ? AND ?", (START, end))}
    result = {}
    for version in (CONTROL, TRIAL):
        saved = {d for d, in private.execute("SELECT day FROM runs WHERE version=? AND day<=?", (version, end))}
        result[version] = dict(latest=max(saved, default=None), missing_days=len(days - saved))
    return result


def run(folder):
    with closing(readonly(folder / "prospective.sqlite3")) as public, closing(
            readonly(folder / "shadow.sqlite3")) as private:
        latest = public.execute("SELECT MAX(day) FROM days").fetchone()[0]
        if not latest:
            raise ValueError("Empty archive")
        end = min(latest, pacific_today().isoformat())
        captures = health(public, private, end)
        excluded = Counter()
        dates = agreements(folder / "review-agreements.json")
        rows = list(pairs(public, private, end, dates, excluded))
        return dict(report(rows, end), as_of=end, captures=captures, exclusions_to_date=excluded,
                    agreement_overrides=len(dates))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, default=ROOT / "data")
    print(json.dumps(run(parser.parse_args().data), indent=2, allow_nan=False))
