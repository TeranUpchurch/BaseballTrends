"""Private destination experiments. Projected coverage and cost use pre-move inputs."""
from collections import Counter
from datetime import date, timedelta
import json

from destinations import standard, timeline, zone
from winter_market import terms


def seed(season):
    """One row per tracked player. Money is in millions, workload in regular-player equivalents."""
    people = season["people"]
    rows = {}
    for club, salaries in season["pay"].items():
        for pid, pay in salaries.items():
            if pid not in people and pay["fixed"]:
                rows[str(pid)] = [club, "", 0, 1, pay["fixed"][0]]
    for pid, p in people.items():
        c = p["club"]
        pay = season["pay"][c].get(pid, {})
        years, cost = terms(pay)
        retain = 1 if pay.get("fixed") else .65 if years is None else .9 if years else .15
        full = {"Starter": 650, "Reliever": 250}.get(p["pos"], 600)
        workload = min(1, .8*p["n"]/full + .1)
        rows[str(pid)] = [c, p["pos"], workload, retain, cost or .8]
    return dict(roster=rows, budgets={str(c): b for c, b in season["budgets"].items()},
                season=season["year"])


def project(params, events, cutoff, exclude):
    """Use the latest known assignment strictly before cutoff. Never count the candidate."""
    changes = {}
    for stamp, _, pid, kind, club, _ in events:
        if stamp >= cutoff:
            break
        if stamp >= f'{params["season"]}-10-01':
            changes[str(pid)] = club if kind in ("Trade", "Claimed Off Waivers", "Signed as Free Agent") else 0
    coverage, bill = Counter(), Counter()
    for key, (club, pos, load, retain, cost) in params["roster"].items():
        if key == str(exclude):
            continue
        if key in changes:
            club, retain = changes[key], 1
        if club:
            coverage[club, pos] += load*retain
            bill[club] += cost*retain
    return coverage, bill


def chart(context, params, exclude):
    """Use archived playing time and forward payroll only in prospective experiments."""
    coverage, bill = Counter(), {}
    for c in params["clubs"]:
        club = context["clubs"][str(c)]
        amount = club["payroll"][str(params["season"]+1)]["estPayroll"]
        if not amount or amount <= 0 or not club["depth"]:
            raise ValueError("Incomplete forward payroll or projected lineup")
        bill[c] = amount/1e6
        for p in club["depth"]:
            if str(p["mlbamid"]) == str(exclude):
                continue
            pos = {"SP": "Starter", "RP": "Reliever"}.get(p["position"], zone(p["position"]))
            full = {"Starter": 155, "Reliever": 60}.get(pos, 600)
            coverage[c, pos] += min(1, max(0, p["proj_PT"] or 0)/full)
    return coverage, bill


def features(params, pid, price, opening, current):
    clubs = params["clubs"]
    pos = params["roster"][str(pid)][1]
    load, bill = current
    slots = {"OF": 3, "Starter": 5, "Reliever": 8}.get(pos, 1)
    tier = min(3, (price-10)/10) if price else 0
    gap = standard([max(0, slots-load[c, pos]) for c in clubs])
    room = standard([params["budgets"][str(c)]-bill[c] for c in clubs])
    changed = standard([opening[0][c, pos]-load[c, pos] for c in clubs])
    spent = standard([bill[c]-opening[1][c] for c in clubs])
    return [[g, g*tier, r, r*tier, d, s, g*r] for g, r, d, s in zip(gap, room, changed, spent)]


def transactions(stage, year):
    files = sorted(stage.glob("transactions-*.json"))
    if not files:
        raise ValueError("Missing transaction feed")
    raw = {(e["id"], (e.get("person") or {}).get("id")): e
           for path in files for e in json.loads(path.read_bytes())["transactions"]}
    return sorted(timeline(raw.values(), year))


def forecast(params, events, context, day, pid, price, inputs, origin, controls):
    from two_stage import allocate

    opening = project(params, events, f'{params["season"]}-11-01', pid)
    cutoff = (date.fromisoformat(day)+timedelta(days=1)).isoformat()
    states = {"opening": opening, "rolling": project(params, events, cutoff, pid),
              "chart": chart(context, params, pid)}
    result = dict(controls)
    stay = dict(controls["two-stage"])[origin]
    for label, spec in params["models"].items():
        extra = features(params, pid, price, opening, states[spec["state"]])
        rows = [list(x)+z for x, z in zip(inputs, extra, strict=True)]
        logits = {c: sum(row[i]*w for i, w in zip(spec["cols"], spec["weights"], strict=True))
                  for c, row in zip(params["clubs"], rows, strict=True) if c != origin}
        result[label] = allocate(origin, stay, logits)
    return result
