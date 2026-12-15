"""Private free-agent substitution model. No future signings define the available pool."""
from collections import Counter
from datetime import date, timedelta
import math

from two_stage import allocate
from vacancies import features, project
from winter import player_signals


def profiles(people):
    result = {}
    for pid, p in people.items():
        signals = player_signals(p)
        result[str(pid)] = [p["club"], p["pos"], *signals[3:5], *signals[-3:]]
    return result


def similarity(a, b):
    if a[1] != b[1]:
        return 0
    distance = sum((x-y)**2 for x, y in zip(a[2:], b[2:], strict=True))
    return math.exp(-distance/4)


def market(events, season, cutoff):
    """Latest known state only. A signing also removes the player from every other club's pool."""
    pool = {}
    for day, _, pid, kind, club, _ in events:
        if day >= cutoff:
            break
        if day < f"{season}-10-01":
            continue
        key = str(pid)
        if kind in ("Declared Free Agency", "Released"):
            pool[key] = (0, day)
        elif kind == "Signed as Free Agent" and club:
            pool[key] = (club, day)
        else:
            pool.pop(key, None)
    return pool


def signals(players, pool, pid, clubs, rolling, cutoff):
    """Distribute each rival across plausible buyers, reserving extra demand at his own club."""
    key = str(pid)
    player = players[key]
    pressure, home, filled, recent, departed = (Counter() for _ in range(5))
    today = date.fromisoformat(cutoff)
    for other, (destination, stamp) in pool.items():
        if other == key or other not in players:
            continue
        rival = players[other]
        weight = similarity(player, rival)
        if not weight:
            continue
        origin = rival[0]
        if destination:
            filled[destination] += weight
            age = (today-date.fromisoformat(stamp)).days
            recent[destination] += weight * 2**(-age/14)
            if origin != destination:
                departed[origin] += weight
            continue
        home[origin] += weight
        # Higher quality and workload make financial capacity more relevant.
        tier = max(0, min(2, 1 + .5*(rival[2]+rival[3])))
        demand = [math.exp(.5*row[0]+.25*tier*row[2])*(4 if c == origin else 1)
                  for c, row in zip(clubs, rolling, strict=True)]
        total = sum(demand)
        for c, value in zip(clubs, demand):
            pressure[c] += weight*value/total
    return [[math.log1p(pressure[c]), home[c], filled[c], recent[c], departed[c]] for c in clubs]


def forecast(params, events, context, day, pid, price, inputs, origin, controls):
    cutoff = (date.fromisoformat(day)+timedelta(days=1)).isoformat()
    opening = project(params, events, f'{params["season"]}-11-01', pid)
    current = project(params, events, cutoff, pid)
    rolling = features(params, pid, price, opening, current)
    pool = market(events, params["season"], cutoff)
    extra = signals(params["profiles"], pool, pid, params["clubs"], rolling, cutoff)
    rows = [x+r+e for x, r, e in zip(inputs, rolling, extra, strict=True)]
    result = {k: controls[k] for k in ("two-stage", "hybrid", "rolling", "changes")}
    stay = dict(result["two-stage"])[origin]
    for label, spec in params["models"].items():
        logits = {c: sum(row[i]*w for i, w in zip(spec["cols"], spec["weights"], strict=True))
                  for c, row in zip(params["clubs"], rows, strict=True) if c != origin}
        result[label] = allocate(origin, stay, logits)
    return result


def impacts(root, snapshot, batch):
    """Remove one signing at a time and re-score only substitutes, holding later moves fixed."""
    from destinations import CODES
    from office import matching_stage
    from shadow import priced
    from two_stage import conditional
    from vacancies import transactions
    import json
    import re

    year = snapshot["season"]
    day = snapshot["refresh"]["asOf"]
    folder = root/"backtest/history"
    params = json.loads((folder/f"competition-{year}.json").read_bytes())
    landing = json.loads((folder/f"landing-{year}.json").read_bytes())[2]
    players = params["profiles"]
    codes = {c: code for code, c in CODES.items()}
    names = {str(p["id"]): re.sub(r"[^\w .’'-]", "", p["name"]) for p in snapshot["players"]}
    prices = {str(p["id"]): p["forecast"]["price"] for p in snapshot["players"] if p.get("forecast") and p["free"]}
    events = transactions(matching_stage(snapshot, root), year)
    pool = market(events, year, (date.fromisoformat(day)+timedelta(days=1)).isoformat())
    lines = ["", "## Signing effects", "",
             "Largest shift per signing among currently tracked substitutes, conditional on leaving.",
             "Each replay leaves one signing unsigned and keeps other moves fixed. These are model estimates.",
             "", "| Date | Signing | Similar player | Club | If unsigned | Now | Shift (pp) |",
             "|---|---|---|---|---:|---:|---:|"]
    for signed, (club, stamp) in sorted(pool.items(), key=lambda item: item[1][1], reverse=True):
        if club not in codes or signed not in players or stamp < f"{year}-11-01":
            continue
        alternate = []
        for event in events:
            d, i, p, kind, _, src = event
            if str(p) == signed and d == stamp and kind == "Signed as Free Agent":
                event = (d, i, p, "Declared Free Agency", 0, src)
            alternate.append(event)
        best = None
        for key, controls in batch.items():
            if key == signed or not similarity(players[key], players[signed]):
                continue
            origin, inputs = landing[key]
            trial = forecast(params, alternate, None, day, int(key), prices[key],
                             list(priced(inputs, prices[key])), origin, controls)
            before = dict(conditional(trial["competition"], origin))
            for c, now in conditional(controls["competition"], origin):
                delta = now-before[c]
                if best is None or abs(delta) > best[0]:
                    best = (abs(delta), f"| {stamp} | {names.get(signed, signed)} to {codes[club]} | "
                            f"{names.get(key, key)} | {codes[c]} | {before[c]:.3%} | {now:.3%} | {100*delta:+.3f} |")
        if best:
            lines.append(best[1])
    return "\n".join(lines)+"\n"
