"""Playing time after an overseas signing. Inputs stop at the first signing."""

import json
from collections import Counter
from math import exp, log1p
from random import Random
from statistics import mean

from arrival_sources import CACHE

METHODS = ("role", "contract", "workload", "full", "usage")
CUTOFF = 2025


def observed(r):
    line = r["target"]
    return (line["n"], line["role"]) if line else (0, None)


def weight(a, b, method):
    x, y = a["source"], b["source"]
    if x["role"] != y["role"]:
        return 0.0
    if method == "role":
        return 1.0
    if a["signing"]["minor"] != b["signing"]["minor"]:
        return 0.0
    if method == "contract":
        return 1.0
    distance = abs(x["n"] - y["n"]) / 300
    if x["age"] is not None and y["age"] is not None:
        distance += abs(x["age"] - y["age"]) / 6
    if method in ("full", "usage"):
        distance += abs(log1p(a["prior_n"] / 100) - log1p(b["prior_n"] / 100)) / 2
        distance += sum(abs(i - j) for i, j in zip(x["ranks"], y["ranks"])) / 180
        distance += 0.5 * (a["league"] != b["league"])
    if method == "usage" and x["role"] != "Hitter":
        distance += 2 * abs(a["usage"][0] - b["usage"][0]) + abs(a["usage"][1] - b["usage"][1]) / 6
    return exp(-distance)


def estimate(train, player, method):
    # One pseudo-season from the broader role pool prevents empty cells.
    peers = [r for r in train if r["source"]["role"] == player["source"]["role"]]
    if not peers:
        raise ValueError("No historical peers for this role")
    w = [weight(r, player, method) for r in peers]
    mass = sum(w)
    w = [(v + 1 / len(peers)) / (1 + mass) for v in w]
    outcomes = [observed(r) for r in peers]
    play = sum(v for v, (n, _) in zip(w, outcomes) if n)
    qualify = sum(v for v, (n, _) in zip(w, outcomes) if n >= 100)
    starter = sum(v for v, (_, role) in zip(w, outcomes) if role == "Starter")
    # 2020 was a 60-game season. Normalize volume only, preserving actual statuses.
    volume = sum(
        v * n * (162 / 60 if r["year"] == 2020 else 1) for v, (n, _), r in zip(w, outcomes, peers)
    )
    return {
        "play": min(play, 1.0),
        "qualify": min(qualify, 1.0),
        "starter": min(starter, 1.0),
        "volume": volume,
    }


def forecast(train, player):
    if any(r["year"] >= player["year"] for r in train):
        raise ValueError("Later outcomes cannot train this signing")
    return {m: estimate(train, player, m) for m in METHODS}


def losses(row, p):
    n, role = observed(row)
    result = {"play": (p["play"] - bool(n)) ** 2, "qualify": (p["qualify"] - (n >= 100)) ** 2}
    if row["source"]["role"] == "Hitter":
        result["pa"] = abs(p["volume"] - n)
    else:
        result["bf"] = abs(p["volume"] - n)
        start = p["starter"]
        relief = p["play"] - start
        absent = 1 - p["play"]
        result["pitch_path"] = (
            (absent - (not n)) ** 2
            + (relief - (role == "Reliever")) ** 2
            + (start - (role == "Starter")) ** 2
        )
        result["path_hit"] = int(
            max(((absent, None), (relief, "Reliever"), (start, "Starter")), key=lambda x: x[0])[1]
            == role
        )
        if n:
            conditional = start / p["play"] if p["play"] else 0.0
            result["starter"] = (conditional - (role == "Starter")) ** 2
            result["role_hit"] = int((conditional >= 0.5) == (role == "Starter"))
            result["relief_hit"] = int(role == "Reliever")
            result["same_hit"] = int(row["source"]["role"] == role)
    return result


def interval(pairs):
    rng = Random(2027)
    pools = list(pairs.values())
    draws = sorted(
        mean(x for pool in rng.choices(pools, k=len(pools)) for x in pool) for _ in range(2000)
    )
    return [round(draws[i], 4) for i in (49, 1949)]


def metrics(test, uncertainty=False):
    summary = {}
    for metric in sorted({key for r in test for key in r["errors"]["role"]}):
        pool = [r for r in test if metric in r["errors"]["role"]]
        line = {"n": len(pool)}
        for method in METHODS:
            line[method] = round(mean(r["errors"][method][metric] for r in pool), 5)
        if uncertainty:
            by_player = {}
            for r in pool:
                error = r["errors"]
                by_player.setdefault(r["mlbam"], []).append(
                    error["contract"][metric] - error["role"][metric]
                )
            line["contract_minus_role_95"] = interval(by_player)
            full = {}
            for r in pool:
                error = r["errors"]
                full.setdefault(r["mlbam"], []).append(
                    error["full"][metric] - error["role"][metric]
                )
            line["full_minus_role_95"] = interval(full)
        summary[metric] = line
    return summary


def evaluate(rows, omit_2020=False):
    train = [
        r
        for r in rows
        if not r["overlap"] and r["year"] < CUTOFF and not (omit_2020 and r["year"] == 2020)
    ]
    test = []
    for r in rows:
        if r["overlap"] or r["year"] < CUTOFF:
            continue
        predictions = forecast(train, r)
        test.append(
            {
                **r,
                "predictions": predictions,
                "errors": {k: losses(r, v) for k, v in predictions.items()},
            }
        )
    repeat = {r["mlbam"] for r in train}
    groups = {
        "new_ids": [r for r in test if r["mlbam"] not in repeat],
        "register": [r for r in test if r["signing"]["identity"] == "register"],
    }
    for key in ("year", "league"):
        for value in sorted({r[key] for r in test}):
            groups[value] = [r for r in test if r[key] == value]
    for minor in (True, False):
        groups["minor" if minor else "unmarked"] = [
            r for r in test if r["signing"]["minor"] == minor
        ]
    return {
        "train": len(train),
        "test": len(test),
        "unique": len({r["mlbam"] for r in test}),
        "opportunity": Counter(
            "zero" if not observed(r)[0] else "short" if observed(r)[0] < 100 else "qualified"
            for r in test
        ),
        "metrics": metrics(test, not omit_2020),
        "groups": {name: metrics(group) for name, group in groups.items()},
        "forecasts": test,
    }


if __name__ == "__main__":
    rows = json.loads((CACHE / "arrival-lines.json").read_bytes())
    report = evaluate(rows)
    report["without_2020"] = evaluate(rows, True)["metrics"]
    (CACHE / "opportunity.json").write_text(json.dumps(report, allow_nan=False), encoding="utf8")
    print(report["train"], report["test"], report["unique"], report["opportunity"])
    for name, line in report["metrics"].items():
        print(name, line)
