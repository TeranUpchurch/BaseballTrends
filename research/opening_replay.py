"""Walk-forward playing-time, move-risk and destination studies. Research cache only."""
from collections import Counter, defaultdict
from hashlib import sha256
from time import perf_counter

import numpy as np

from collect_playing_time import CACHE, jobs
from expanded_traits import TradeTraits
from landing import CLUBS, folder, read
from opening_data import labels, ledger, opportunity, position, predict, room, roster, workloads
from preference_replay import ARTIFACTS, fit_strength, signing_cases, trade_cases
from signing_benchmark import paired, ranks, reliability, score
from trait_validation import locked, write
from winter_lab import logistic


def coverage(profiles, ids):
    counts = Counter(total=len(ids))
    for pid in ids:
        p = profiles[pid]
        group = ("multi" if p.mlb.multi else "regular" if p.mlb.n >= 100 else "small") if p.mlb.n else (
            "minors" if p.minor.n else "previous" if p.previous else "roster_only")
        counts[group] += 1
    return dict(counts)


def quality(profiles, truth, projected):
    actual = dict(zip(profiles, truth))
    repeated = {pid: p.usage for pid, p in profiles.items()}
    result = {}
    for name, usage in [("repeat", repeated), ("projected", projected)]:
        by_position = Counter()
        errors = defaultdict(list)
        for pid, p in profiles.items():
            error = (usage[pid]-actual[pid])*p.unit
            by_position[p.club, p.pos] += error
            errors["BF" if p.pitch else "PA"].append(error)
        errors["position"] = list(by_position.values())
        result[name] = {k: [len(v), sum(map(abs, v)), sum(e*e for e in v)] for k,v in errors.items()}
    return result


def project_all(winter, seasons):
    past, boards, details = [], {}, {}
    for year in range(2021, 2026 if winter else 2027):
        players = roster(year, winter, CLUBS, seasons[year] if winter else None)
        # No label from the current fold is available when estimating its workloads.
        predicted, weights = predict(past, players) if past else (None, None)
        actual, conflicts = labels(year, winter, CLUBS)
        y = workloads(players, actual)
        past.extend((p.features(), t) for p,t in zip(players.values(), y))
        summary = dict(coverage=coverage(players, players), conflicts=conflicts)
        if predicted is not None:
            summary.update(weights=weights, accuracy=quality(players, y, predicted))
        details[year] = summary
        boards[year] = players, predicted
    for field in ("PA", "BF", "position"):
        for kind in ("repeat", "projected"):
            n, absolute, squared = np.sum([r["accuracy"][kind][field] for r in details.values() if "accuracy" in r], axis=0)
            print(field, kind, int(n), round(absolute/n, 3), round((squared/n)**.5, 3))
    return boards, details


def risk_replay(rows, boards, frozen, winter):
    ref = frozen["risk"]
    source = ref["baseline"]
    by_year = defaultdict(list)
    for year, pid, club, x, moved in rows:
        if boards[year][0][pid].club != club:
            raise ValueError("Roster origin changed")
        by_year[year].append((pid, x, moved))
    historical, tests, fits, fallback = [], [], {}, Counter()
    for year, cases in sorted(by_year.items()):
        players, _ = boards[year]
        if {pid for pid, _, _ in cases} != set(players):
            raise ValueError("Cutoff roster mismatch")
        usage = ledger(players, {pid: p.usage for pid,p in players.items()})
        matrix = []
        for pid, x, moved in cases:
            p = players[pid]
            # Deadline inputs use July 1 playoff pressure from this season.
            pressure = [] if winter else x[7:]
            crowding = -room(usage, p.club, p.pos)
            matrix.append((p.features()+pressure+[crowding, crowding*p.usage], moved))
        if historical:
            x_train, y_train = map(np.array, zip(*historical))
            x_test = np.array([r[0] for r in matrix])
            rates = {}
            fits[year] = {}
            for name, cols in [("workload", list(range(11))),
                               ("expanded", list(range(x_train.shape[1]-2))),
                               ("crowding", list(range(x_train.shape[1])))]:
                # Same regularization for all nested variants in each market.
                w = logistic(x_train[:, cols], y_train, .05 if winter else .015)
                fits[year][name] = w.tolist()
                rates[name] = 1/(1+np.exp(-(x_test[:, cols] @ w)))
            w = ref["folds"][str(year)][source]
            prior = (sum(y_train)+1)/(len(y_train)+2)
            for i, (pid, x, moved) in enumerate(cases):
                base = prior if x is None else 1/(1+np.exp(-np.dot(x, w)))
                values = {name: float(v[i]) for name,v in rates.items()}
                values["fill_only"] = values["expanded"] if x is None else base
                values["baseline"] = base
                tests.append((year, pid, moved, x is None, values))
                if x is None:
                    fallback.update(coverage(players, [pid]))
        historical.extend(matrix)
    years, ids, labels_, missing, predictions = zip(*tests)
    y, ids, years = map(np.array, (labels_, ids, years))
    result = dict(fits=fits, original_missing=dict(fallback), n=len(y), trades=int(y.sum()), scores={})
    loss = lambda k: (np.array([r[k] for r in predictions])-y)**2
    baseline = loss("baseline")
    if len(y) != ref["eligible"] or abs(baseline.mean()-ref["scores"][source]["brier"]) > 1e-10:
        raise ValueError("C1 trade risk changed")
    for key in predictions[0]:
        p = np.array([r[key] for r in predictions])
        brier = loss(key)
        hits = 0.
        for year in fits:
            proba = p[years == year]
            for v in proba[y[years == year] == 1]:
                hits += float(np.clip((100-sum(proba > v))/sum(proba == v), 0, 1))
        result["scores"][key] = dict(brier=float(brier.mean()), top100=hits,
            missing_brier=float(brier[list(missing)].mean()) if any(missing) else None,
            calibration=reliability(p, y), gain=paired(baseline-brier, ids, years),
            yearly={t: float(brier[years == t].mean()) for t in fits})
        print(key, round(brier.mean(), 7), round(hits, 2))
    return result


def candidate_features(data, market, year, pid, clubs, day, seasons):
    players, projected = data
    signing = market == "signing"
    if signing:
        s = seasons[year]
        pos = position(s["people"][pid]["pos"])
        changes = [r for r in s["events"] if r[0] >= f"{year}-11-01"]
    else:
        pos = players[pid].pos
        changes = []
    # Candidate removal also applies on a return to the original team.
    def signal(values, updates=()):
        return opportunity(ledger(players, values, updates, day, pid), clubs, pos)
    repeated = {i:p.usage for i,p in players.items()}
    limited = {i: v if players[i].mlb.n >= 100 and not players[i].mlb.multi else 0.
               for i, v in projected.items()}
    signals = dict(repeat=signal(repeated), limited=signal(limited), projected=signal(projected))
    if signing:
        signals["updated"] = signal(projected, changes)
        for mode in ("departures", "restored"):
            usage = ledger(players, projected, changes, day, pid, mode, s["people"])
            signals[mode] = opportunity(usage, clubs, pos)
    return signals


def replay(samples, expected):
    years, ids, clubs, y, base, features, old_missing = zip(*samples)
    years, ids, clubs, y, base, old_missing = map(np.array, (years, ids, clubs, y, base, old_missing))
    reference = ranks(base, y)
    for i, key in enumerate(("first", "five", "ten", "mean_rank", "log_loss")):
        if abs(reference[:, i].mean()-expected[key]) > 1e-9:
            raise ValueError("Frozen score changed: "+key)
    adjustments = {k: np.array([f[k] for f in features]) for k in features[0]}
    primary = "updated" if "updated" in adjustments else "projected"
    variants = {"baseline": base, **{k: base+.10*v for k,v in adjustments.items()}}
    if "expanded_traits" in adjustments:
        variants["joint"] = variants[primary]+.10*adjustments["expanded_traits"]
    variants["adaptive"], slopes = fit_strength(base, y, adjustments[primary], years)
    if old_missing.any():
        variants["fill_only"] = np.where(old_missing[:, None], variants[primary], base)
    result = dict(n=len(y), primary=primary, slopes=slopes, old_fallback=int(old_missing.sum()),
                  differentiated=int((np.ptp(adjustments[primary], axis=1)>0).sum()), scores={})
    for key, logits in variants.items():
        summary = score(logits, y, np.searchsorted(CLUBS, clubs), ids, years, reference)
        if old_missing.any():
            summary["fallback_subset"] = ranks(logits[old_missing], y[old_missing]).mean(axis=0).tolist()
        result["scores"][key] = summary
        print(key, round(float(summary["first"]*len(y)), 3), round(float(summary["five"]), 4),
              round(float(summary["log_loss"]), 6))
    return result


def build():
    start = perf_counter()
    seasons = {year:read(year) for year in range(2021, 2026)}
    traits = TradeTraits()
    inputs = {name: sha256((CACHE/name).read_bytes()).hexdigest() for name, _ in jobs(CLUBS)}
    result = dict(baselines=ARTIFACTS, inputs=inputs, workloads={}, risk={}, destinations={},
                  traits=traits.counts)
    periods = {}
    for period in ("winter", "deadline"):
        periods[period], result["workloads"][period] = project_all(period == "winter", seasons)
    for market in ("winter", "signing", "deadline"):
        winter = market != "deadline"
        boards = periods["winter" if winter else "deadline"]
        frozen = locked(folder, ARTIFACTS[market])
        samples = defaultdict(list)
        risk_rows, missing = [], set()
        cases = (signing_cases(frozen) if market == "signing" else
                 trade_cases(frozen, market, risk_rows=risk_rows, missing=missing))
        for task, model, year, pid, day, clubs, y, base in cases:
            if model == "need":
                continue
            signals = candidate_features(boards[year], market, year, pid, clubs, day, seasons)
            if market != "signing":
                signals.update(traits.signals(market, year, pid, clubs))
            samples[task, model].append((year, pid, clubs, y, base, signals, (year, pid) in missing))
        if market != "signing":
            print(market, "risk")
            result["risk"][market] = risk_replay(risk_rows, boards, frozen, winter)
        for (task, model), rows in samples.items():
            key = task+"/"+model
            expected = (frozen["targets"][task][model] if market == "signing"
                        else frozen["buyer"]["scores"][model])
            print(key, len(rows))
            report = replay(rows, expected)
            if market != "signing":
                covered = Counter()
                for year, pid, *_ in rows:
                    covered.update(coverage(boards[year][0], [pid]))
                report["coverage"] = dict(covered)
                print(covered)
            result["destinations"][key] = report
    print(traits.counts)
    print(write(folder, "openings-v1", result), round(perf_counter()-start, 1), "seconds")


if __name__ == "__main__":
    build()
