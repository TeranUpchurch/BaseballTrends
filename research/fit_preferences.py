"""Learn regularized adjustments to rolling logits on preceding winters only."""
import hashlib
import json
from collections import Counter
import numpy as np

from destinations import standard
from fit_two_stage import destinations, paired_delta
from fit_vacancies import sample
from intel_data import next_data
from landing import CLUBS, folder, read
from preferences import ties, additions
from winter import player_signals
from winter_lab import logistic, ranks


def club_rows(year, seasons):
    rows = []
    for c in CLUBS:
        records = next_data(folder/f"pay-{year}-{c}.html", "roster-resource/payroll")["dataContract"]
        summaries = [r["contractSummary"] for r in records]
        org = Counter(s["SigningTeamID"] for s in summaries if s.get("SigningTeamID")).most_common(1)[0][0]
        deals = {r["ContractId"]: r for r in summaries if r["SigningTeamID"] == org
                 and r["ContractType"] == "Free Agent" and r.get("YearsTotal") and r.get("AAV")
                 and f"{year-3}-11-01" <= (r.get("ContractDate") or "") < f"{year}-11-01"}
        money = sum(r["AAV"]/1e6 for r in deals.values())
        length = (sum(min(8, r["YearsTotal"]) for r in deals.values())+6)/(len(deals)+3)
        wins = seasons[year]["wins"][c]
        prior = seasons.get(year-1, seasons[year])["wins"][c]
        rows.append([np.log1p(money), length, .7*wins+.3*prior, wins-prior])
    return list(map(list, zip(*(standard(col) for col in zip(*rows)))))


def offset(x, y, z):
    # Newton updates for penalized conditional logistic regression with fixed base scores.
    w = np.zeros(x.shape[-1])
    ridge = .25*np.eye(len(w))
    for _ in range(15):
        logits = z+x@w
        p = np.exp(logits-logits.max(1, keepdims=True))
        p /= p.sum(1, keepdims=True)
        mean = np.einsum("ij,ijk->ik", p, x)
        centered = x-mean[:, None, :]
        h = np.einsum("ij,ijk,ijl->kl", p, centered, centered)/len(y)+ridge
        step = np.linalg.solve(h, centered[np.arange(len(y)), y].mean(0)-ridge@w)
        w += step
        if np.linalg.norm(step) < 1e-8:
            break
    return w


def build():
    people, staff = json.loads((folder/"ties.json").read_bytes())
    seasons = {year: read(year) for year in range(2021, 2027)}
    clubs = {year: club_rows(year, seasons) for year in seasons}
    samples = []
    for year, y, home, pid, x, _, live in sample():
        if y == home:
            continue
        p = seasons[year]["people"][pid]
        extra = [additions(t, c, p["price"], player_signals(p)[4])
                 for t, c in zip(ties(year, pid, people, staff, CLUBS), clubs[year])]
        samples.append((year, y, home, pid, np.column_stack((x, live, extra))))
    years, y, home, ids, x = map(np.array, zip(*samples))
    a, b = destinations(x, y, home)
    base = a[:, :, list(range(25))+[25, 26, 27, 28, 31]]
    results, models = {}, {}
    for year in range(2022, 2027):
        train, test = years < year, years == year
        z = base@logistic(base[train], b[train], 2.)
        for name, cols in {"rolling": [], "birthplace": [0], "connections": [1, 2, 3],
                           "contracts": [4, 5, 6, 7], "window": [8, 9, 10, 11],
                           "preferences": list(range(12))}.items():
            scores = results.setdefault(name, np.zeros((len(y), 5)))
            matrix = a[:, :, 32:][:, :, cols]
            w = offset(matrix[train], b[train], z[train]) if cols else np.zeros(0)
            if year == 2026:
                if cols:
                    models[name] = dict(cols=cols, weights=w.tolist())
            else:
                scores[test] = ranks(z[test]+matrix[test]@w, b[test])
    for yr in (0, 2022, 2023, 2024, 2025):
        mask = years == yr if yr else years > 2021
        for name, scores in results.items():
            delta = scores[mask, 0]-results["rolling"][mask, 0]
            if not yr or name in ("rolling", "preferences"):
                print(yr, name, scores[mask].mean(0).round(5), paired_delta(delta*100, ids[mask]))
    current = seasons[2026]["people"]
    params = dict(season=2026, clubs=CLUBS, models=models, club=clubs[2026],
                  quality={pid: player_signals(p)[4] for pid, p in current.items()},
                  ties={pid: ties(2026, pid, people, staff, CLUBS) for pid in current},
                  source=hashlib.sha256((folder/"landing-2026.json").read_bytes()).hexdigest())
    (folder/"preferences-2026.json").write_text(json.dumps(params, sort_keys=True, allow_nan=False), encoding="ascii")


if __name__ == "__main__":
    build()
