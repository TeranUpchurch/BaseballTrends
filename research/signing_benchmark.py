"""Private exploratory signing benchmark. No writes to published model inputs."""
import hashlib
import json
from collections import Counter

import numpy as np

from competition import market, profiles, signals
from evaluation_rules import TARGETS, check_cases, contract, reliability_svg
from fit_two_stage import destinations, return_fit
from winter import player_signals
from fit_vacancies import sample
from intel_study import targets
from landing import CLUBS, folder, read
from winter_lab import logistic, ranks

VERSION = "winter-signings-v1"
BASE = list(range(25)) + [25, 26, 27, 28, 31]
MODELS = {
    "need": ([1], .1), "combined": (list(range(25)), .5),
    "rolling": (BASE, 2.), "changes": (list(range(32)), 2.),
    "competition_changes": (list(range(37)), 2.),
}


def inputs():
    seasons = {y: read(y) for y in range(2021, 2026)}
    people = {y: profiles(s["people"]) for y, s in seasons.items()}
    expected = {(year, pid) for year, s in seasons.items()
                for pid, (trade, _, _) in targets(s).items() if not trade}
    rows = []
    for year, y, home, pid, x, _, live, day in sample(with_date=True):
        pool = market(seasons[year]["events"], year, day)
        extra = signals(people[year], pool, pid, CLUBS, live, day)
        rows.append((year, y, home, pid, day, np.column_stack((x, live, extra))))
    return rows, Counter(year for year, _ in check_cases(rows, expected))


def probabilities(z):
    p = np.exp(z - z.max(axis=1, keepdims=True))
    return p / p.sum(axis=1, keepdims=True)


def reliability(p, actual):
    # Top-choice probabilities are mostly below 10%, so use fine bins there.
    groups = np.digitize(p, [.04, .06, .08, .1, .15, .2, .3, .5, .75])
    return [dict(n=int(m.sum()), predicted=float(p[m].mean()), observed=float(actual[m].mean()))
            for k in np.unique(groups) for m in [groups == k]]


def paired(delta, ids, years):
    # Crossed cluster weights keep every appearance of a player and winter together.
    rng = np.random.default_rng(41)
    def weights(key):
        groups, index = np.unique(key, return_inverse=True)
        return rng.exponential(size=(2000, len(groups)))[:, index]
    w = weights(ids) * weights(years)
    draws = (w @ delta) / w.sum(axis=1)
    return dict(gains=int((delta > 1e-9).sum()), losses=int((delta < -1e-9).sum()),
                mean=float(delta.mean()), interval=np.quantile(draws, [.025, .975]).tolist())


def score(z, y, clubs, ids, years, reference):
    p = probabilities(z)
    table = ranks(z, y)
    top = z >= z.max(axis=1, keepdims=True) - 1e-9
    shares = top / top.sum(axis=1, keepdims=True)
    counts = np.bincount(clubs.ravel(), weights=shares.ravel(), minlength=len(CLUBS))
    return dict(zip(("first", "five", "ten", "mean_rank", "log_loss"), table.mean(axis=0)),
                calibration=reliability(p.max(axis=1), table[:, 0]),
                favorites=dict(zip(CLUBS, counts)), hhi=float(sum((counts/len(y))**2)),
                paired_first=paired(table[:, 0]-reference[:, 0], ids, years),
                paired_loss_gain=paired(reference[:, 4]-table[:, 4], ids, years),
                winters={str(t): table[years == t].mean(axis=0).tolist() for t in np.unique(years)})


def evaluate(rows, excluded):
    years, y, home, ids, days, x = map(np.array, zip(*rows))
    if not np.isfinite(x).all() or x.shape[1:] != (30, 37):
        raise ValueError("Incomplete comparator inputs")
    report = dict(version=VERSION, missing_profiles=excluded, folds={}, targets={})
    full = {name: np.zeros(x.shape[:2]) for name in ("uniform", "frequency", "need", "combined")}
    away = {name: np.zeros((len(y), 29)) for name in (*full, "rolling", "changes", "competition_changes")}
    stay = y == home
    rates = np.zeros(len(y))
    learned = np.zeros(len(y))
    seasons = {t: read(t)["people"] for t in set(years.tolist())}
    features = np.array([player_signals(seasons[t][pid])[1:] for t, pid in zip(years, ids)])
    report["register"] = [contract(name) for name in TARGETS]
    report["eligibility"] = "First November-February signing or trade is a signing with MLB profile"
    report["missing"] = "Exclude missing profiles jointly, retain existing design imputations"
    report["fallback"] = "Report unavailable for incomplete folds, no substitution"
    report["club_order"] = CLUBS
    report["baseline"] = "Combined, no return bonus"
    report["winter_counts"] = {t: dict(eligible=int((years == t).sum()),
                                       returns=int(((years == t) & stay).sum()),
                                       excluded=excluded[t]) for t in range(2021, 2026)}
    report["feature_digest"] = hashlib.sha256(x.tobytes()+features.tobytes()).hexdigest()
    report["return_fit"] = dict(inputs="player_signals without intercept", penalty=.1)
    for t in range(2022, 2026):
        train, test = years < t, years == t
        if not train.any() or not test.any():
            raise ValueError("Missing winter")
        rates[test] = (stay[train].sum()+1)/(train.sum()+2)
        beta = return_fit(features[train], stay[train], list(range(features.shape[1])), .1)
        learned[test] = 1/(1+np.exp(-(beta[0]+features[test] @ beta[1:])))
        weights = {"return/player": beta.tolist()}
        for conditional, scores in [(False, full), (True, away)]:
            a, b = train.copy(), test.copy()
            if conditional:
                a &= ~stay
                b &= ~stay
            candidates = np.broadcast_to(np.arange(len(CLUBS)), (b.sum(), len(CLUBS)))
            if conditional:
                candidates = candidates[candidates != home[b, None]].reshape(-1, 29)
            scores["frequency"][b] = np.log(1+np.bincount(y[a], minlength=30)[candidates])
            for name in scores.keys() - {"uniform", "frequency"}:
                cols, penalty = MODELS[name]
                matrix = x[:, :, cols]
                # Combined uses all signing decisions, then masks home for movers.
                if conditional and name == "combined":
                    scores[name][b] = np.take_along_axis(full[name][b], candidates, axis=1)
                    continue
                tx, ty = destinations(matrix[a], y[a], home[a]) if conditional else (matrix[a], y[a])
                w = logistic(tx, ty, penalty)
                weights[("away/" if conditional else "full/")+name] = w.tolist()
                logits = matrix[b] @ w
                scores[name][b] = np.take_along_axis(logits, candidates, axis=1)
        report["folds"][t] = dict(training=sorted(set(years[train].tolist())), weights=weights,
                                  return_rate=float(rates[test][0]))
    test = years > 2021
    # No fitted predictions exist for the initial training winter.
    test_rows = np.flatnonzero(test)
    for label, prob in [("prior_hybrid", rates), ("hybrid", learned)]:
        other = probabilities(full["combined"][test])
        other[np.arange(len(other)), home[test]] = 0
        other *= ((1-prob[test]) / other.sum(axis=1))[:, None]
        other[np.arange(len(other)), home[test]] = prob[test]
        full[label] = np.zeros_like(full["combined"])
        full[label][test] = np.log(other)
    full["return_bonus"] = full["combined"].copy()
    for t in range(2022, 2026):
        idx = test_rows[years[test] == t]
        rate = stay[years < t].mean()
        full["return_bonus"][idx, home[idx]] += np.log(29*rate/(1-rate))
    for name, mask, scores in [("full", test, full), ("away", test & ~stay, away)]:
        clubs = np.broadcast_to(np.arange(30), (mask.sum(), 30))
        target = y[mask]
        if name == "away":
            clubs = clubs[clubs != home[mask, None]].reshape(-1, 29)
            target = target - (target > home[mask])
        ref = ranks(scores["combined"][mask], target)
        result = {k: score(z[mask], target, clubs, ids[mask], years[mask], ref) for k, z in scores.items()}
        result["eligible"] = int(mask.sum())
        result["excluded_returns"] = int((test & ~mask).sum())
        result["actual"] = dict(zip(CLUBS, np.bincount(y[mask], minlength=30).tolist()))
        report["targets"][name] = result
    incumbent = probabilities(full["combined"])[np.arange(len(y)), home]
    binary = dict(eligible=int(test.sum()), returns=int(stay[test].sum()))
    for name, values in [("uniform", np.full(len(y), 1/30)), ("prior", rates), ("combined", incumbent), ("player", learned)]:
        p, obs = values[test], stay[test]
        loss = (p-obs)**2
        binary[name] = dict(brier=float(loss.mean()), calibration=reliability(p, obs),
                            paired_brier_gain=paired((incumbent[test]-obs)**2-loss, ids[test], years[test]))
    report["targets"]["return"] = binary
    report["case_digest"] = hashlib.sha256(json.dumps([a.tolist() for a in (years, ids, days, home, y)]).encode()).hexdigest()
    return report


if __name__ == "__main__":
    result = evaluate(*inputs())
    # Guard against silent changes in the inspected cohort or feature alignment.
    if result["case_digest"] != "eef7650b447293a16242df1a78c767d6ec41a7c4600c8bac2216cf5c91ddd9db":
        raise ValueError("Signing cohort changed. Audit the source and version a new replay.")
    result["models"] = MODELS
    result["sources"] = {y: hashlib.sha256((folder/f"season-{y}.json").read_bytes()).hexdigest()
                         for y in range(2021, 2026)}
    payload = json.dumps(result, sort_keys=True, allow_nan=False, indent=2)
    path = folder / f"{VERSION}-{hashlib.sha256(payload.encode()).hexdigest()[:12]}.json"
    if not path.exists():
        path.write_text(payload, encoding="utf8")
    path.with_suffix(".svg").write_text(reliability_svg(result["targets"]["return"]), encoding="utf8")
    print(path.name, result["missing_profiles"])
    for name, group in result["targets"].items():
        print(name, group["eligible"])
        for model, r in group.items():
            if isinstance(r, dict) and "calibration" in r:
                print(model, [round(float(r[k]), 5) for k in ("first", "five", "ten", "mean_rank", "log_loss", "brier") if k in r])
