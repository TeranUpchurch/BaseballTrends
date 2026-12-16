"""C2: add one acquisition-history signal to frozen C1 destination logits."""
from collections import Counter
from hashlib import sha256
import json
from time import perf_counter

from trait_validation import History, distinct, load, locked, write

ARTIFACTS = {"signing": "winter-signings-v1-d6c6e311ff5a", "winter": "winter-v1-2aa1f266ca98",
             "deadline": "deadline-v1-6276eba949ac"}


def alignment(history, player, traits, clubs, market, shrink):
    """Missing measurements contribute no adjustment. Do not normalize by club coverage."""
    if not traits:
        return [0.0]*len(clubs)
    evidence = history.excluding(player)
    result = []
    for club in clubs:
        value = 0.
        for metric, rank in traits.items():
            deltas = distinct(evidence.get((club, market, metric), []))
            value += (rank-50)/25 * sum(deltas)/(len(deltas)+shrink)/10
        result.append(value/len(traits))
    return result


def signing_cases(frozen, *, designs=None):
    import numpy as np
    from landing import CLUBS
    from signing_benchmark import inputs

    rows, _ = inputs()
    keys = [[r[i] for r in rows] for i in (0, 3, 4, 2, 1)]
    if sha256(json.dumps(keys).encode()).hexdigest() != frozen["case_digest"]:
        raise ValueError("Signing cases changed")
    for year, dest, home, pid, day, x in rows:
        if year == 2021:
            continue
        if designs is not None:
            designs[year,pid] = x
        weights = frozen["folds"][str(year)]["weights"]
        base = x[:, :25] @ weights["full/combined"]
        yield "full", "combined", year, pid, day, CLUBS, dest, base
        if dest == home:
            continue
        clubs = [c for i, c in enumerate(CLUBS) if i != home]
        y = clubs.index(CLUBS[dest])
        yield "away", "combined", year, pid, day, clubs, y, np.delete(base, home)
        cols = frozen["models"]["rolling"][0]
        rolling = x[:, cols] @ weights["away/rolling"]
        yield "away", "rolling", year, pid, day, clubs, y, np.delete(rolling, home)


def trade_cases(frozen, market, *, risk_rows=None, missing=None, designs=None):
    import numpy as np
    from landing import CLUBS, read
    from trade_benchmark import season_rows

    seasons = {year: read(year) for year in range(2021, 2026)}
    prior = Counter()
    cases = []
    data = frozen["buyer"]
    for year in sorted(map(int, frozen["years"])):
        risk, buyers, _, roster = season_rows(year, market, seasons)
        if risk_rows is not None:
            risk_rows.extend(risk)
        if missing is not None:
            missing.update((year, pid) for _, pid, _, x, _ in buyers if x is None)
        cases.extend(roster)
        stamps = {pid: move[1] for _, pid, _, move in roster if move}
        for _, pid, source, x, dest in buyers:
            if year == 2021:
                continue
            if designs is not None:
                designs[year,pid] = x
            clubs = [c for c in CLUBS if c != source]
            for name in (("control", "need") if market == "winter" else ("need", "pressure")):
                cols = data["models"][name][0]
                base = (np.log([1+prior[c] for c in clubs]) if x is None else
                        np.array(x)[:, cols] @ data["folds"][str(year)][name])
                yield market, name, year, pid, stamps[pid], clubs, clubs.index(dest), base
        prior.update(r[-1] for r in buyers)
    if sha256(json.dumps(cases).encode()).hexdigest() != frozen["case_digest"]:
        raise ValueError("Trade cases changed")


def fit_strength(base, target, signal, years):
    """Nonnegative slope selected only on prior out-of-sample log loss."""
    import numpy as np
    from winter_lab import ranks

    out = base.copy()
    slopes = {}
    for year in sorted(set(years.tolist())):
        train, test = years < year, years == year
        grid = (0., .05, .1, .2, .4)
        slope = min(grid, key=lambda b: ranks(base[train]+b*signal[train], target[train])[:, 4].mean()) if train.any() else 0.
        slopes[year] = slope
        out[test] += slope*signal[test]
    return out, slopes


def placebo(base, target, full_signal, indices, observed, draws=999):
    """Assign each entire club profile to a random franchise across every test year."""
    import numpy as np
    from winter_lab import ranks

    rng = np.random.default_rng(20261215)
    better_first = better_loss = 0
    for _ in range(draws):
        shuffled = rng.permutation(full_signal.shape[1])[indices]
        fake = base + .1*np.take_along_axis(full_signal, shuffled, axis=1)
        stats = ranks(fake, target).mean(axis=0)
        better_first += int(stats[0] >= observed["first"]-1e-10)
        better_loss += int(stats[4] <= observed["log_loss"]+1e-10)
    return dict(draws=draws, first_at_least_as_good=(better_first+1)/(draws+1),
                loss_at_least_as_good=(better_loss+1)/(draws+1))


def evaluate(samples, expected):
    import numpy as np
    from landing import CLUBS
    from signing_benchmark import ranks, score

    years, ids, days, clubs, y, base, full_signal, full_strong = map(np.array, zip(*samples))
    indices = np.searchsorted(CLUBS, clubs)
    signal = np.take_along_axis(full_signal, indices, axis=1)
    strong = np.take_along_axis(full_strong, indices, axis=1)
    ref = ranks(base, y)
    for i, metric in enumerate(("first", "five", "ten", "mean_rank", "log_loss")):
        if abs(ref[:, i].mean()-expected[metric]) > 1e-9:
            raise ValueError("Failed to reproduce C1 "+metric)
    tuned, slopes = fit_strength(base, y, signal, years)
    covered = np.ptp(signal, axis=1)>0
    if np.any(years > np.array([int(d[:4]) for d in days])):
        raise ValueError("Invalid forecast year")
    result = dict(n=len(y), covered=int(covered.sum()), slopes=slopes, variants={})
    # Save equivalent paired comparisons even for players without a single tracked attribute.
    for key, z in [("baseline", base), ("fixed", base+.1*signal),
                   ("strong_shrinkage", base+.1*strong), ("prior_only_fit", tuned)]:
        scored = score(z, y, indices, ids, years, ref)
        scored["first_credit"] = float(scored["first"]*len(y))
        scored["first_by_year"] = {year: float(ranks(z[years == year], y[years == year])[:, 0].sum())
                                   for year in slopes}
        result["variants"][key] = scored
    result["placebo"] = placebo(base, y, full_signal, indices, result["variants"]["fixed"])
    return result


def build():
    from collections import defaultdict
    from landing import CLUBS, folder

    started = perf_counter()
    rows, profiles = load(folder)
    results = {}
    for market, filename in ARTIFACTS.items():
        frozen = locked(folder, filename)
        cases = signing_cases(frozen) if market == "signing" else trade_cases(frozen, market)
        samples = defaultdict(list)
        kind = "signing" if market == "signing" else "trade"
        histories = {}
        for task, model, year, pid, day, clubs, y, base in cases:
            if year not in histories:
                histories[year] = History([r for r in rows if r["market"] == kind], year)
            # Full-season traits in July would leak second-half information.
            traits = profiles.get((year-int(market == "deadline"), pid), {})
            features = [alignment(histories[year], pid, traits, CLUBS, kind, k) for k in (10, 40)]
            samples[task, model].append((year, pid, day, clubs, y, base, *features))
        for (task, model), sample in samples.items():
            expected = (frozen["targets"][task][model] if market == "signing"
                        else frozen["buyer"]["scores"][model])
            name = task+"/"+model
            result = results[name] = evaluate(sample, expected)
            print(name, result["n"], result["covered"], result["placebo"])
            for key, scores in result["variants"].items():
                print(key, *(round(float(scores[k]), 6) for k in ("first_credit", "five", "log_loss")),
                      scores["paired_first"]["gains"], scores["paired_first"]["losses"])
    print(write(folder, "preference-test-v1", dict(baselines=ARTIFACTS, results=results)),
          round(perf_counter()-started, 2), "seconds")


if __name__ == "__main__":
    build()
