"""Walk-forward vacancy and payroll ablations on new-club signings."""
import hashlib
import json

import numpy as np

from concentration import winters
from fit_two_stage import destinations, paired_delta
from landing import CLUBS, folder, read
from vacancies import features, project, seed
from winter_lab import logistic, ranks


def sample(with_date=False):
    seasons = {y: read(y) for y in range(2021, 2026)}
    params = {y: dict(seed(s), clubs=CLUBS) for y, s in seasons.items()}
    dates = {}
    for year, s in seasons.items():
        for stamp, _, pid, kind, club, _ in s["events"]:
            if stamp >= f"{year}-11-01" and kind == "Signed as Free Agent" and club in CLUBS:
                dates.setdefault((year, pid), (stamp, club))
    for year, x, y, home, pid, _ in winters():
        day, club = dates[year, pid]
        assert CLUBS[y] == club
        p, s = params[year], seasons[year]
        opening = project(p, s["events"], f"{year}-11-01", pid)
        rolling = project(p, s["events"], day, pid)
        price = s["people"][pid]["price"]
        row = (year, y, home, pid, x, features(p, pid, price, opening, opening),
               features(p, pid, price, opening, rolling))
        yield (*row, day) if with_date else row


def build():
    years, y, home, ids, x, fixed, live = map(np.array, zip(*sample()))
    moving = y != home
    fields = {"opening": np.concatenate((x, fixed), axis=2),
              "rolling": np.concatenate((x, live), axis=2)}
    models = {}
    results = {}
    for name, state, extra in [
            ("two-stage", "opening", []), ("opening", "opening", [25, 26, 27, 28, 31]),
            ("vacancy", "rolling", [25, 26, 29]), ("payroll", "rolling", [27, 28, 30]),
            ("rolling", "rolling", [25, 26, 27, 28, 31]),
            ("changes", "rolling", list(range(25, 32)))]:
        cols = list(range(25))+extra
        a, b = destinations(fields[state][moving][:, :, cols], y[moving], home[moving])
        t = years[moving]
        scores = []
        for year in range(2022, 2026):
            train, test = t < year, t == year
            w = logistic(a[train], b[train], 2.)
            scores.extend(ranks(a[test]@w, b[test]))
        results[name] = np.array(scores)
        if extra:
            models[name] = dict(state=state, cols=cols, weights=logistic(a, b, 2.).tolist())
    models["chart"] = dict(models["rolling"], state="chart")
    hybrid = []
    for year in range(2022, 2026):
        train, test = years < year, (years == year) & moving
        a, b = destinations(x[test], y[test], home[test])
        hybrid.extend(ranks(a@logistic(x[train], y[train], .5), b))
    results["hybrid"] = np.array(hybrid)
    held = moving & (years > 2021)
    for year in (0, 2022, 2023, 2024, 2025):
        mask = years[held] == year if year else years[held] > 0
        print(year or "pooled", mask.sum())
        for name, scores in results.items():
            delta = scores[mask, 4]-results["two-stage"][mask, 4]
            print(name, scores[mask].mean(0).round(5), paired_delta(delta, ids[held][mask]))
    source = (folder/"landing-2026.json").read_bytes()
    params = dict(seed(read(2026)), source=hashlib.sha256(source).hexdigest(), clubs=CLUBS, models=models)
    (folder/"vacancy-2026.json").write_text(json.dumps(params, sort_keys=True, allow_nan=False), encoding="ascii")


if __name__ == "__main__":
    build()
