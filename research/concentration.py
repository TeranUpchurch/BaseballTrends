"""Walk-forward free-agent destination sensitivity, with all 30 clubs eligible."""
from collections import Counter
import numpy as np
from landing import CLUBS, design, evidence, read, targets
from winter import MARKET
from winter_lab import logistic, ranks


def small_samples(season):
    """Extra position workloads for one-team players below the 100 PA/BF threshold."""
    from collections import defaultdict
    import json
    import destinations as d

    people = {}
    for name, _ in d.stats_jobs(season["year"]):
        for row in json.loads((d.cache / name).read_bytes())["stats"][0]["splits"]:
            pid = row["player"]["id"]
            if pid in season["people"] or row["numTeams"] != 1:
                continue
            stat = row["stat"]
            pitching = "pitching" in name
            n = stat.get("battersFaced" if pitching else "plateAppearances") or 0
            if not 0 < n < 100 or (pid in people and people[pid]["n"] >= n):
                continue
            pos = d.zone(row.get("position", {}).get("abbreviation"))
            if pitching:
                pos = "Starter" if 2*stat["gamesStarted"] >= stat["gamesPitched"] else "Reliever"
            people[pid] = dict(club=row["team"]["id"], role=pos if pitching else "Hitter", n=n, pos=pos)
    state = d.context((people, {}, {}), season["events"], f'{season["year"]}-11-01', season["year"])
    totals = defaultdict(int)
    for key, players in state[0].items():
        totals[key] = sum(p["n"] for _, p in players)
    return totals


def wider_workload(x, raw, player, extra):
    from destinations import standard
    from winter import player_signals

    alt = np.array(x)
    usage = [r[1] - extra[c, player["pos"]] for c, r in zip(CLUBS, raw)]
    _, hit, starter, volume, *_ = player_signals(player)
    alt[:, [1, 16, 17, 18]] = np.outer(standard(usage), [1, volume, hit, starter])
    return alt


def winters():
    seasons = {y: read(y) for y in range(2021, 2026)}
    for year, season in seasons.items():
        prior = evidence(seasons, year)
        extra = small_samples(season)
        for pid, (trade, club, _) in targets(season).items():
            if trade or pid not in season["people"]:
                continue
            x, raw = design(season, pid, False, prior)
            yield year, x, CLUBS.index(club), CLUBS.index(season["people"][pid]["club"]), pid, wider_workload(x, raw, season["people"][pid], extra)


def variants(x, y, test, population):
    full = list(range(25))
    for name, cols in (("Combined", full), ("Winter", MARKET),
                       ("Destination", [1, 3, 4, 5, 6, 8, 9])):
        weights = logistic(x[:, :, cols], y, .1 if name == 'Destination' else .5)
        z = test[:, :, cols] @ weights
        yield name, z
        wins = [cols.index(i) for i in (6, 7, 14, 15) if i in cols]
        need = [cols.index(i) for i in (0, 1, 2, 10, 16, 17, 18, 21) if i in cols]
        for label, idx in (("record", wins), ("need", need), ("both", wins+need)):
            yield name+" half "+label, z - .5 * test[:, :, cols][:, :, idx] @ weights[idx]
        yield name+" no record", z - test[:, :, cols][:, :, wins] @ weights[wins]
        # Offset persistent club popularity using only previous winters.
        offsets = (x[:, :, cols] @ weights).mean(0)
        yield name+" centered", z - .5 * offsets
        yield name+" softer", z * .65
        # All eligible MLB profiles, without future market labels or projected salary.
        mean = (population[:, :, cols] @ weights).mean(0)
        for strength in (.25, .5, .75):
            yield name+f" exposure {strength}", z - strength * mean
        # A partial correction for systematic under/overprediction of actual club volume.
        logits = x[:, :, cols] @ weights
        probs = np.exp(logits - logits.max(1, keepdims=True))
        expected = (probs / probs.sum(1, keepdims=True)).sum(0)
        observed = np.bincount(y, minlength=len(CLUBS))
        residual = np.log((observed+20)/(expected+20))
        yield name+" residual", z + residual
        yield name+" residual + exposure", z + residual - .5 * mean
    yield "Uniform", np.zeros_like(z)


def run():
    years, x, y, origin, players, wider = map(np.array, zip(*winters()))
    results = {}
    seasons = {y: read(y) for y in range(2021, 2026)}
    for year in range(2022, 2026):
        season = seasons[year]
        evidence_before = evidence(seasons, year)
        for p in season["people"].values():
            p["price"] = None
        population = np.array([design(season, pid, False, evidence_before)[0] for pid in season["people"]])
        train, test = years < year, years == year
        candidates = dict(variants(x[train], y[train], x[test], population))
        for name, cols in (("Combined", list(range(25))), ("Winter", MARKET)):
            alt = wider[:, :, cols]
            candidates[name+" extra workload"] = alt[test] @ logistic(alt[train], y[train], .5)
        for name, z in candidates.items():
            top = np.isclose(z, z.max(1, keepdims=True), rtol=0, atol=1e-9)
            credit = top / top.sum(1, keepdims=True)
            results.setdefault(name, []).extend(np.column_stack((ranks(z, y[test]), credit)))
    mask = years > 2021
    actual, prior, yr = y[mask], origin[mask], years[mask]
    print("Actual LAA", Counter(yr[actual == CLUBS.index(108)]))
    # Cluster paired differences by player so repeat signings stay together.
    ids, groups = np.unique(players[mask], return_inverse=True)
    print("signings, players", mask.sum(), len(ids))
    for name, values in results.items():
        rows = np.array(values)
        print(name)
        base = name.split()[0]
        diff = rows[:, :2] - np.array(results[base])[:, :2]
        n = len(ids)
        centered = diff - diff.mean(0)
        totals = np.zeros((n, 2))
        np.add.at(totals, groups, centered)
        radius = 1.96 * np.sqrt((totals**2).sum(0) * n / (n-1)) / len(rows)
        print("paired pp", (100*diff.mean(0)).round(2), "radius", (100*radius).round(2))
        for label, m in (("early", yr < 2025), ("latest", yr == 2025),
                         ("all", yr > 2021), ("changed", actual != prior)):
            scores = rows[m].mean(0)
            print(label, m.sum(), *scores[[0, 1, 4]].round(5), "LAA picks",
                  round(rows[m, 5+CLUBS.index(108)].sum(), 2), "max share", round(scores[5:].max(), 4),
                  "annual peak", round(np.mean([rows[m & (yr == year), 5:].mean(0).max() for year in np.unique(yr[m])]), 4))


if __name__ == "__main__":
    run()
