"""Offline rolling selection of re-signing and conditional destination models."""
import hashlib
import json
import numpy as np

from concentration import winters
from landing import CLUBS, folder, read
from winter import player_signals, MARKET
from winter_lab import logistic, ranks

FULL = list(range(25))
PLAYER = list(range(25, 35))
HOME = [0, 1, 2, 3, 6, 8, 9, 10, 11, 20, 21]
PENALTIES = (.1, .5, 2.)


def return_fit(inputs, labels, cols, penalty):
    """Ridge logistic regression with an unpenalized intercept."""
    x = np.column_stack([np.ones(len(inputs)), inputs[:, cols]])
    weights = np.zeros(x.shape[1])
    ridge = np.diag([0] + [penalty]*len(cols))
    for _ in range(30):
        prob = 1/(1+np.exp(-(x@weights)))
        gradient = x.T@(prob-labels)/len(x) + ridge@weights
        hessian = (x.T*(prob*(1-prob)))@x/len(x) + ridge
        step = np.linalg.solve(hessian, gradient)
        weights -= step
        if np.linalg.norm(step) < 1e-9:
            break
    return weights


def destinations(x, y, origin):
    if np.any(y == origin):
        raise ValueError("Re-signings cannot train the destination stage")
    clubs = np.arange(x.shape[1])
    keep = clubs != origin[:, None]
    return x[keep].reshape(len(y), len(clubs)-1, -1), y-(y > origin)


def tune(years, home, x, y, origin):
    returned = y == origin
    ret = {}
    move = {}
    for year in (2022, 2023, 2024):
        train, test = years < year, years == year
        for group, cols in (("player", PLAYER), ("club", HOME), ("both", HOME+PLAYER), ("full", FULL+PLAYER)):
            for reg in PENALTIES:
                w = return_fit(home[train], returned[train], cols, reg)
                z = w[0] + home[test][:, cols]@w[1:]
                ret.setdefault((group, tuple(cols), reg), []).extend(np.logaddexp(0, z)-returned[test]*z)
        a, b = train & ~returned, test & ~returned
        xa, ya = destinations(x[a], y[a], origin[a])
        xb, yb = destinations(x[b], y[b], origin[b])
        for group, cols in (("full", FULL), ("winter", MARKET), ("depth", [1, 3, 6, 8, 9, 20, 21])):
            for reg in PENALTIES:
                w = logistic(xa[:, :, cols], ya, reg)
                z = xb[:, :, cols]@w
                move.setdefault((group, tuple(cols), reg), []).extend(ranks(z, yb)[:, 4])
    def best(results):
        key = min(results, key=lambda k: np.mean(results[k]))
        print("Selected", key[0], key[2], round(np.mean(results[key]), 5))
        return list(key[1]), key[2]
    return best(ret), best(move)


def fit(home, x, y, origin, config):
    (rc, rp), (mc, mp) = config
    stay = y == origin
    a, b = destinations(x[~stay], y[~stay], origin[~stay])
    return dict(returnCols=rc, returnWeights=return_fit(home, stay, rc, rp).tolist(),
                moveCols=mc, moveWeights=logistic(a[:, :, mc], b, mp).tolist())


def paired_delta(delta, ids):
    """Paired loss change with repeated signings grouped by player."""
    players, groups = np.unique(ids, return_inverse=True)
    n = len(players)
    residuals = np.bincount(groups, weights=delta-delta.mean())
    radius = 1.96*np.sqrt((residuals@residuals)*n/(n-1))/len(delta)
    return np.round([delta.mean(), delta.mean()-radius, delta.mean()+radius], 5)


def evaluate(years, home, x, y, origin, ids, config):
    from two_stage import variants
    history = []
    for year in range(2022, 2026):
        a, b = years < year, years == year
        params = fit(home[a], x[a], y[a], origin[a], config)
        baseline = x[b] @ logistic(x[a], y[a], .5)
        rate = (y[a] == origin[a]).mean()
        boosted = baseline + np.eye(30)[origin[b]]*np.log(29*rate/(1-rate))
        for i, idx in enumerate(np.where(b)[0]):
            result = variants(params, CLUBS, CLUBS[origin[idx]], x[idx], home[idx, 25:],
                              list(zip(CLUBS, np.exp(baseline[i]))))
            history.append([baseline[i], boosted[i], *[np.log([dict(row)[c] for c in CLUBS])
                                                     for row in result.values()]])
    keep = years > 2021
    yr, target, prev = years[keep], y[keep], origin[keep]
    moved = target != prev
    for label, mask in (("pooled", yr > 0), ("latest", yr == 2025)):
        print(label, mask.sum(), "signings,", (mask & moved).sum(), "movers")
        losses = {}
        for name, z in zip(("combined", "boosted", "two-stage", "hybrid"), np.array(history).transpose(1, 0, 2)):
            p = np.exp(z-z.max(1, keepdims=True))
            home_p = (p/p.sum(1, keepdims=True))[np.arange(len(z)), prev]
            losses[name] = (home_p[mask]-(~moved)[mask])**2
            brier = losses[name].mean()
            m = mask & moved
            away, dest = destinations(z[m, :, None], target[m], prev[m])
            print(name, "return Brier", round(brier, 5), "away", ranks(away[:, :, 0], dest).mean(0)[[0,1,4]].round(5),
                  "overall", ranks(z[mask], target[mask]).mean(0)[[0,1,4]].round(5))
        prior = np.array([(y[years<t] == origin[years<t]).mean() for t in yr[mask]])
        losses["base rate"] = (prior-(~moved)[mask])**2
        print("base-rate Brier", round(losses["base rate"].mean(), 5))
        for ref in ("boosted", "base rate"):
            print("Brier delta vs", ref, paired_delta(losses["two-stage"]-losses[ref], ids[keep][mask]))


def build():
    years, x, y, origin, ids, _ = map(np.array, zip(*winters()))
    seasons = {year: read(year)["people"] for year in range(2021, 2027)}
    signals = [player_signals(seasons[t][pid])[1:] for t, pid in zip(years, ids)]
    home = np.column_stack((x[np.arange(len(x)), origin], signals))
    config = tune(years, home, x, y, origin)
    evaluate(years, home, x, y, origin, ids, config)
    params = fit(home, x, y, origin, config)
    source = (folder/"landing-2026.json").read_bytes()
    params.update(source=hashlib.sha256(source).hexdigest(), clubs=CLUBS, season=2026,
                  players={pid: player_signals(p)[1:] for pid, p in seasons[2026].items()})
    (folder/"two-stage-2026.json").write_text(json.dumps(params, sort_keys=True, allow_nan=False), encoding="ascii")


if __name__ == "__main__":
    build()
