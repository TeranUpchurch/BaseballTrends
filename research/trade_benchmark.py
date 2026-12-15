"""Point-in-time trade evaluation. Run locally with the historical cache and NumPy."""
from collections import Counter, defaultdict
import hashlib
import json

from evaluation_rules import contract, reliability_svg


CASE_DIGEST = {
    "winter": "896ed82a482bcb4644a453820f9c05097281d67be63438aad807c1dcf820eb05",
    "deadline": "fd2ed6c004561ab3f415c2433007321a3ef5f066b035e77371448d8b966f5778",
}


def risk_set(roster, events, clubs, start, end):
    """One eligible player per cutoff, first observed transfer out of that club."""
    counts = Counter(pid for pid, _, _ in roster)
    pool = {pid: (org, x) for pid, org, x in roster if pid and counts[pid] == 1 and org in clubs}
    audit = Counter(roster_rows=len(roster), excluded_roster_rows=len(roster)-len(pool))
    moves = {}
    for day, event, pid, kind, buyer, source in sorted(events):
        if kind != "Trade" or not start <= day <= end:
            continue
        if not pid or buyer not in clubs or source not in clubs or source == buyer:
            audit["invalid_trade_rows"] += 1
        elif pid not in pool or source != pool[pid][0]:
            audit["outside_cutoff_club"] += 1
        elif pid in moves:
            audit["repeat"] += 1
        else:
            moves[pid] = (buyer, day, event)
    return [(pid, org, x, moves.get(pid)) for pid, (org, x) in sorted(pool.items())], dict(audit)


def collect():
    from collect_lab import CACHE
    from refresh_daily import API, SLUGS, download_all
    download_all(CACHE, [(f"oct-{y}-{c}.json", API+f"teams/{c}/roster?rosterType=40Man&date={y}-10-31&season={y}")
                         for y in range(2021, 2026) for c in SLUGS])


def season_rows(year, market, seasons):
    from collect_lab import CACHE
    from deadline import season, CUTOFF
    from exchange import context, features
    from intel_study import risk_vector, evidence
    from landing import CLUBS, design, folder
    from destinations import timeline
    from datetime import date, timedelta

    winter = market == "winter"
    club_rows = []
    for c in CLUBS:
        path = CACHE / (("oct" if winter else "july")+f"-{year}-{c}.json")
        rows = json.loads(path.read_bytes())["roster"]
        if not 20 <= len(rows) <= 65:
            raise ValueError(f"Check roster {path.name}")
        club_rows.extend((r["person"]["id"], c, r) for r in rows)
    if winter:
        start, end = f"{year}-11-01", f"{year+1}-02-28"
        s = seasons[year]
        events = s["events"]
        state, prior = context(s, {}), evidence(seasons, year)
    else:
        start, end = f"{year}-07-02", f"{year}-{CUTOFF[year]}"
        events = []
        for day in ("01", "29"):
            first = date.fromisoformat(f"{year}-07-{day}")
            path = folder.parent / f"transactions-{first}-{first+timedelta(days=27)}.json"
            events.extend(timeline(json.loads(path.read_bytes())["transactions"], year))
        rates, data = season(year)
        profiles = {pid: x for pid, _, x, _ in data}
    pool, audit = risk_set(club_rows, events, CLUBS, start, end)
    risk, buyers, manifest = [], [], []
    workload = Counter()
    if not winter:
        for pid, c, r, _ in pool:
            workload[c, r["position"]["type"]] += profiles[pid][5]
    for pid, org, row, move in pool:
        if winter:
            p = s["people"].get(pid)
            pay = s["pay"][org].get(pid)
            valid = p and p["club"] == org
            x = (risk_vector(p, pay) if valid and pay and pay["annual"] is not None
                 and pay["service"] is not None else None)
        else:
            x = profiles[pid]
        risk.append((year, pid, org, x, int(bool(move))))
        manifest.append([year, pid, org, move])
        if not move:
            continue
        clubs = [c for c in CLUBS if c != org]
        if winter:
            z = None
            if valid:
                base, _ = design(s, pid, True, prior)
                values, _ = features(s, pid, base, state, {}, {})
                z = [v[:15] for c, v in zip(CLUBS, values.tolist()) if c != org]
        else:
            pos = row["position"]["type"]
            z = [[-workload[c, pos]/10, rates[c][2], rates[c][2]*x[5], rates[c][2]*x[6]]
                 for c in clubs]
        buyers.append((year, pid, org, z, move[0]))
    audit.update(start=start, end=end, at_risk=len(risk), traded=len(buyers),
                 missing_risk=sum(r[3] is None for r in risk),
                 missing_buyer=sum(r[3] is None for r in buyers))
    return risk, buyers, audit, manifest


def evaluate(market, rows, binary):
    import numpy as np
    from landing import CLUBS
    from signing_benchmark import paired, reliability, score, ranks
    from winter_lab import logistic

    years, ids, sources, _, labels = zip(*rows)
    years, ids, labels = map(np.array, (years, ids, labels))
    test = years > 2021
    available = np.array([r[3] is not None for r in rows])
    template = next(r[3] for r in rows if r[3] is not None)
    x = np.array([r[3] if r[3] is not None else np.zeros_like(template) for r in rows])
    if not np.isfinite(x).all():
        raise ValueError("Incomplete training matrix")
    winter = market == "winter"
    if binary:
        specs = {"profile": (list(range(11 if winter else 7)), .05 if winter else .015),
                 "eligibility" if winter else "pressure": (list(range(x.shape[-1])), .05 if winter else .015)}
        baseline = "eligibility" if winter else "pressure"
    else:
        specs = {"need": ([0], .1)}
        if winter:
            specs.update(control=([0, 3, 6, 7], .1), package=(list(range(15)), .5))
        else:
            specs.update(odds=([1], .1), pressure=([0, 1, 2, 3], .1))
        baseline = "control" if winter else "need"
        clubs = np.array([[c for c in CLUBS if c != org] for org in sources])
        if not np.all((clubs == labels[:, None]).sum(axis=1) == 1):
            raise ValueError("Buyer outside choice set")
        targets = (clubs == labels[:, None]).argmax(axis=1)
    out = {k: np.zeros(len(rows) if binary else (len(rows), 29)) for k in ["uniform", "prior", *specs]}
    weights = {}
    for t in sorted(set(years[test].tolist())):
        train, check = years < t, years == t
        a, b = train & available, check & available
        if not a.any():
            raise ValueError("Empty training fold")
        if binary:
            out["uniform"][check] = .5
            out["prior"][check] = (labels[train].sum()+1)/(train.sum()+2)
        else:
            counts = Counter(labels[train])
            out["prior"][check] = np.log([[1+counts[c] for c in row] for row in clubs[check]])
        weights[t] = dict(training=sorted(set(years[train].tolist())))
        for name, (cols, reg) in specs.items():
            matrix = x[..., cols]
            w = logistic(matrix[a], labels[a] if binary else targets[a], reg)
            weights[t][name] = w.tolist()
            out[name][check] = out["prior"][check]
            pred = matrix[b] @ w
            out[name][b] = 1/(1+np.exp(-pred)) if binary else pred
    target = market + ("_move" if binary else "_buyer")
    result = dict(contract=contract(target), models=specs, baseline=baseline, folds=weights,
                  features=hashlib.sha256(x.tobytes()+available.tobytes()).hexdigest(),
                  fallback="Earlier winters or deadlines in the same market, add one per choice",
                  eligible=int(test.sum()), prior_fallback=int((test & ~available).sum()), scores={})
    if binary:
        obs = labels[test]
        ref = (out[baseline][test]-obs)**2
        for name, v in out.items():
            loss = (v[test]-obs)**2
            result["scores"][name] = dict(brier=float(loss.mean()), calibration=reliability(v[test], obs),
                paired_gain=paired(ref-loss, ids[test], years[test]),
                by_year={t: float(loss[years[test] == t].mean()) for t in weights})
    else:
        indices = np.searchsorted(CLUBS, clubs[test])
        ref = ranks(out[baseline][test], targets[test])
        result["actual"] = dict(Counter(map(int, labels[test])))
        for name, z in out.items():
            result["scores"][name] = score(z[test], targets[test], indices, ids[test], years[test], ref)
    return result


def build():
    from landing import read, folder
    seasons = {y: read(y) for y in range(2021, 2026)}
    for market in ("winter", "deadline"):
        risk, buyers, years, cases = [], [], {}, []
        for year in range(2021, 2026 if market == "winter" else 2027):
            a, b, years[year], roster = season_rows(year, market, seasons)
            risk.extend(a)
            buyers.extend(b)
            cases.extend(roster)
        digest = hashlib.sha256(json.dumps(cases).encode()).hexdigest()
        if digest != CASE_DIGEST[market]:
            raise ValueError("Changed risk set or outcomes. Audit and register a new cohort.")
        report = dict(version="trade-v1", years=years, cases=cases, case_digest=digest,
                      risk=evaluate(market, risk, True), buyer=evaluate(market, buyers, False))
        payload = json.dumps(report, sort_keys=True, allow_nan=False).encode()
        path = folder / f"{market}-v1-{hashlib.sha256(payload).hexdigest()[:12]}.json"
        if not path.exists():
            path.write_bytes(payload)
        path.with_suffix(".svg").write_text(reliability_svg(report["risk"]["scores"], "Trade"), encoding="utf8")
        print(path.name)
        for k in ("risk", "buyer"):
            r = report[k]
            print(k, r["eligible"], r["prior_fallback"])
            for name, scores in r["scores"].items():
                print(name, *(round(float(scores[m]), 6) for m in ("brier", "first", "five", "log_loss") if m in scores))


if __name__ == "__main__":
    import sys
    if "--collect" in sys.argv:
        collect()
    build()
