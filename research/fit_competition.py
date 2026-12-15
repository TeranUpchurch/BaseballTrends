"""Walk-forward tests of free-agent competition on identical new-club decisions."""
import hashlib
import json

import numpy as np

from competition import market, profiles, signals
from fit_two_stage import destinations, paired_delta
from fit_vacancies import sample
from landing import CLUBS, folder, read
from vacancies import seed
from winter_lab import logistic, ranks


def cases():
    seasons = {y: read(y) for y in range(2021, 2026)}
    players = {y: profiles(s["people"]) for y, s in seasons.items()}
    for year, y, home, pid, x, _, live, day in sample(with_date=True):
        if home == y:
            continue
        pool = market(seasons[year]["events"], year, day)
        extra = signals(players[year], pool, pid, CLUBS, live, day)
        yield year, y, home, pid, np.column_stack((x, live, extra))


def build():
    years, y, home, ids, x = map(np.array, zip(*cases()))
    a, b = destinations(x, y, home)
    base = list(range(25))+[25, 26, 27, 28, 31]
    models, results = {}, {}
    for name, cols in {
        "rolling": base, "changes": list(range(32)),
        "available": base+[32, 33], "signed": base+[34, 35, 36],
        "competition": base+list(range(32, 37)),
        "competition+changes": list(range(37)),
    }.items():
        matrix = a[:, :, cols]
        scores = np.zeros((len(y), 5))
        for year in range(2022, 2026):
            train, test = years < year, years == year
            w = logistic(matrix[train], b[train], 2.)
            scores[test] = ranks(matrix[test]@w, b[test])
        results[name] = scores
        if name not in ("rolling", "changes"):
            models[name] = dict(cols=cols, weights=logistic(matrix, b, 2.).tolist())
    for year in (0, 2022, 2023, 2024, 2025):
        mask = years == year if year else years > 2021
        print(year or "pooled", mask.sum())
        for name, scores in results.items():
            ref = "changes" if name.endswith("+changes") else "rolling"
            delta = scores[mask, 0]-results[ref][mask, 0]
            print(name, scores[mask].mean(0).round(5), "gained/lost", (delta>0).sum(), (delta<0).sum(),
                  "first pp", paired_delta(100*delta, ids[mask]))
    season = read(2026)
    source = (folder/"landing-2026.json").read_bytes()
    params = dict(seed(season), source=hashlib.sha256(source).hexdigest(), clubs=CLUBS,
                  profiles=profiles(season["people"]), models=models)
    (folder/"competition-2026.json").write_text(json.dumps(params, sort_keys=True, allow_nan=False), encoding="ascii")


if __name__ == "__main__":
    build()
