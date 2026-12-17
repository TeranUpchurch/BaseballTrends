"""Offline walk-forward projections of next-year MLB rates, conditional on playing."""

import argparse
import json
from collections import Counter
from hashlib import sha256
from math import ceil, sqrt
from pathlib import Path
from random import Random
from statistics import mean

from transition_sources import ROOT

METHODS = ("base", "raw", "mapped", "delta", "half", "history", "ridge")
CUTOFF = 2025


# Fixed units for combined error: .02 BB, .05 K, .05 ISO or .01 HR/BF.
def scales(hitter):
    return (0.02, 0.05, 0.05 if hitter else 0.01)


def hitting(row):
    return row["source"]["role"] == "Hitter"


def predictors(row, j):
    scale = scales(hitting(row))[j]
    center = row["base"][j]
    weight = row["prior_n"] / (row["prior_n"] + 400)
    prior = (row["prior"][j] - center) / scale if row["prior"] else 0
    return [
        1.0,
        (row["mapped"][j] - center) / scale,
        float(row["league"] == "kbo"),
        float(row["source"]["role"] == "Reliever"),
        weight * prior,
        weight,
    ]


def dot(a, b):
    return sum(x * y for x, y in zip(a, b))


def ridge(x, y, penalty=10.0):
    """Coordinate descent on six fixed features, with a penalized intercept."""
    coef = [0.0] * 6
    for _ in range(200):
        change = 0.0
        for j in range(len(coef)):
            residual = [b - dot(a, coef) + coef[j] * a[j] for a, b in zip(x, y)]
            col = [a[j] for a in x]
            new = dot(col, residual) / (dot(col, col) + penalty)
            change = max(change, abs(new - coef[j]))
            coef[j] = new
        if change < 1e-9:
            return coef
    raise ValueError("Ridge failed to converge")


def fit(train, hitter):
    result = []
    for j, scale in enumerate(scales(hitter)):
        delta = (
            mean(r["target"]["values"][j] - r["source"]["values"][j] for r in train)
            if train
            else 0.0
        )
        x = [predictors(r, j) for r in train]
        y = [(r["target"]["values"][j] - r["base"][j]) / scale for r in train]
        result.append((delta, ridge(x, y)))
    return result


def project(row, model):
    prediction = {m: [] for m in METHODS}
    for j, (delta, coef) in enumerate(model):
        base, raw, mapped = row["base"][j], row["source"]["values"][j], row["mapped"][j]
        half = (base + mapped) / 2
        weight = row["prior_n"] / (row["prior_n"] + 400)
        history = half + weight * (row["prior"][j] - half) if row["prior"] else half
        learned = base + dot(predictors(row, j), coef) * scales(hitting(row))[j]
        for method, value in zip(METHODS, (base, raw, mapped, raw + delta, half, history, learned)):
            ceiling = 3.0 if hitting(row) and j == 2 else 1.0
            prediction[method].append(max(0.0, min(ceiling, value)))
    return prediction


def replay(rows, minimum=100):
    eligible = [
        r
        for r in rows
        if r["target"]
        and not r["overlap"]
        and r["target"]["n"] >= minimum
        and None not in r["target"]["values"]
    ]
    out = []
    for year in sorted({r["year"] for r in eligible}):
        for hitter in (True, False):
            group = [r for r in eligible if hitting(r) == hitter]
            train = [r for r in group if r["year"] < min(year, CUTOFF)]
            model = fit(train, hitter)
            for r in group:
                if r["year"] != year:
                    continue
                pred = project(r, model)
                out.append(
                    {
                        "year": year,
                        "id": r["mlbam"],
                        "hitter": hitter,
                        "league": r["league"],
                        "prior": r["debut"] is not None and r["debut"] < year,
                        "switch": r["target"]["role"] != r["source"]["role"],
                        "registered": r["method"] == "register",
                        "train": len(train),
                        "actual": r["target"]["values"],
                        "predicted": pred,
                    }
                )
    return out


def residuals(r, m):
    return [x - y for x, y in zip(r["predicted"][m], r["actual"])]


def loss(r, m):
    return mean(abs(e) / s for e, s in zip(residuals(r, m), scales(r["hitter"])))


def paired(rows, m):
    """Resample player IDs together, keeping all of a player's observations."""
    grouped = {}
    for r in rows:
        grouped.setdefault(r["id"], []).append(loss(r, m) - loss(r, "base"))
    rng = Random(1729)
    groups = list(grouped.values())
    draws = sorted(
        mean(v for g in rng.choices(groups, k=len(groups)) for v in g) for _ in range(2000)
    )
    return [round(draws[i], 4) for i in (49, 1949)]


def measures(rows, detail=False):
    if not rows:
        return {"n": 0}
    summary = {"n": len(rows)}
    for m in METHODS:
        result = {"error": round(mean(loss(r, m) for r in rows), 4)}
        if detail:
            result["change95"] = paired(rows, m)
            for hitter, label in ((True, "hitters"), (False, "pitchers")):
                errors = [residuals(r, m) for r in rows if r["hitter"] == hitter]
                if errors:
                    result[label] = {
                        "n": len(errors),
                        "mae": [round(mean(map(abs, c)), 6) for c in zip(*errors)],
                        "bias": [round(mean(c), 6) for c in zip(*errors)],
                        "rmse": [round(sqrt(mean(e * e for e in c)), 6) for c in zip(*errors)],
                    }
        summary[m] = result
    return summary


def uncertainty(forecasts):
    """Check empirical per-stat ranges on later years without recalibrating them."""
    result = {}
    for hitter, label in ((True, "hitters"), (False, "pitchers")):
        past = [r for r in forecasts if r["year"] < CUTOFF and r["train"] and r["hitter"] == hitter]
        test = [r for r in forecasts if r["year"] >= CUTOFF and r["hitter"] == hitter]
        if not past or not test:
            continue
        index = ceil(0.8 * (len(past) + 1)) - 1
        if index >= len(past):
            continue
        radii = [sorted(abs(residuals(r, "ridge")[j]) for r in past)[index] for j in range(3)]
        covered = [sum(abs(residuals(r, "ridge")[j]) <= radii[j] for r in test) for j in range(3)]
        result[label] = {
            "calibration": len(past),
            "n": len(test),
            "radius": radii,
            "covered": covered,
        }
    return result


def evaluate(rows):
    forecasts = replay(rows)
    test = [r for r in forecasts if r["year"] >= CUTOFF]
    short = [r for r in replay(rows, 25) if r["year"] >= CUTOFF]
    splits = {str(y): [r for r in forecasts if r["year"] == y] for y in range(2019, 2027)}
    for key in ("prior", "switch", "hitter", "registered"):
        for value in (True, False):
            splits[f"{key}_{value}"] = [r for r in test if r[key] == value]
    for league in ("npb", "kbo"):
        splits[league] = [r for r in test if r["league"] == league]
    splits["min25"] = short
    if not test:
        raise ValueError("No eligible evaluation seasons")
    changes = [loss(r, "ridge") - loss(r, "base") for r in test]
    loo = [(sum(changes) - x) / (len(changes) - 1) for x in changes] if len(changes) > 1 else []
    return {
        "intervals": uncertainty(forecasts),
        "wins": sum(x < 0 for x in changes),
        "omit_one_range": [min(loo), max(loo)] if loo else [],
        "test": measures(test, True),
        "splits": {k: measures(v, k in ("npb", "kbo")) for k, v in splits.items()},
        "development": measures([r for r in forecasts if r["year"] < CUTOFF and r["train"]]),
        "links": Counter(r["method"] for r in rows),
        "forecasts": forecasts,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--folder", type=Path, default=ROOT)
    folder = parser.parse_args().folder
    raw = (folder / "cohort.json").read_bytes()
    report = evaluate(json.loads(raw)["rows"])
    report["digest"] = sha256(raw).hexdigest()
    (folder / "evaluation.json").write_text(json.dumps(report, allow_nan=False), encoding="utf8")
    print("Input", report["digest"])
    print("group n", *METHODS)
    for label, stats in [
        ("development", report["development"]),
        ("test", report["test"]),
        *report["splits"].items(),
    ]:
        print(label, stats["n"], *(v["error"] for k, v in stats.items() if k != "n"))
