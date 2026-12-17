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


SCENARIO_MODELS = ("competition", "competition+changes")


def signing_reversal(events, pid, stamp, club):
    """Reject ambiguous event histories instead of undoing two agreements at once."""
    alternative = list(events)
    indices = [i for i, (d, _, player, kind, destination, _) in enumerate(events)
               if d == stamp and str(player) == pid and kind == "Signed as Free Agent" and destination == club]
    if len(indices) != 1:
        raise ValueError("Expected one matching signing")
    i = indices[0]
    d, seq, player, _, _, src = events[i]
    alternative[i] = (d, seq, player, "Declared Free Agency", 0, src)
    return alternative


def verify_baseline(controls, replay):
    for label in SCENARIO_MODELS:
        expected, actual = dict(controls[label]), dict(replay[label])
        if expected.keys() != actual.keys() or any(not math.isclose(v, actual[c], rel_tol=0, abs_tol=1e-10)
                                                  for c, v in expected.items()):
            raise ValueError("Unchanged market does not reproduce frozen forecast")


def scenario_changes(controls, alternate, origin):
    """Conditional probability shifts for identical player and destination pairs."""
    from two_stage import conditional

    changes = []
    flips = []
    for label in SCENARIO_MODELS:
        now = dict(conditional(controls[label], origin))
        before = dict(conditional(alternate[label], origin))
        if before.keys() != now.keys():
            raise ValueError("Scenario club mismatch")
        changes.append({c: (before[c], v, 100*(v-before[c])) for c, v in now.items()})
        flips.append(next(iter(before)) != next(iter(now)))
    return changes, flips


def stability(rows, flips):
    """Do not count small, numerically unstable shifts as directional agreement."""
    from statistics import median
    lines = ["", "### Scenario sensitivity", "",
             "Compare Rolling + both with Changes + both for the same signing, substitute and club.",
             "Each signing is reversed independently. The comparisons overlap and are not independent trials.",
             "", f"{len(flips)} signing/substitute pairs. Conditional first choices changed in "
             f"{sum(a for a, _ in flips)} and {sum(b for _, b in flips)} pairs respectively.",
             "", "| Minimum absolute shift in first model (pp) | Destinations | Same direction | Both clear threshold |",
             "|---:|---:|---:|---:|"]
    for threshold in (.01, .05, .10, .25, .50):
        eligible = [(x,y) for x,y in rows if abs(x) >= threshold]
        agree = sum(x*y > 0 for x,y in eligible)
        robust = sum(x*y > 0 and abs(y) >= threshold for x,y in eligible)
        lines.append(f"| {threshold:.2f} | {len(eligible)} | {agree} | {robust} |")
    if rows:
        lines.append(f"\nMedian absolute shift across {len(rows)} destinations was "
                     f"{median(abs(x) for x,_ in rows):.5f} pp in the first model.")
    return lines


def impacts(root, snapshot, batch, *, collect=None):
    """Remove one signing at a time and re-score only substitutes, holding later moves fixed."""
    from destinations import CODES
    from office import matching_stage
    from shadow import priced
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
    def replay(stream, key):
        origin, inputs = landing[key]
        return forecast(params, stream, None, day, int(key), prices[key],
                        list(priced(inputs, prices[key])), origin, batch[key])

    for key, controls in batch.items():
        verify_baseline(controls, replay(events, key))
    shifts, flips = [], []
    lines = ["", "## Signing effects", "",
             "Scenario · Largest shift per signing among currently tracked substitutes, conditional on leaving.",
             "Each replay leaves one signing unsigned and keeps other moves fixed. These are model estimates.",
             "", "| Date | Signing | Similar player | Club | If unsigned | Now | Shift (pp) |",
             "|---|---|---|---|---:|---:|---:|"]
    for signed, (club, stamp) in sorted(pool.items(), key=lambda item: item[1][1], reverse=True):
        if club not in codes or signed not in players or stamp < f"{year}-11-01":
            continue
        alternate = signing_reversal(events, signed, stamp, club)
        best = None
        for key, controls in batch.items():
            if key == signed or not similarity(players[key], players[signed]):
                continue
            origin = landing[key][0]
            (primary, other), changed = scenario_changes(controls, replay(alternate, key), origin)
            flips.append(changed)
            for c, (before, now, delta) in primary.items():
                shifts.append((delta, other[c][2]))
                if collect is not None:
                    collect[signed, stamp, club, key, c] = delta
                if best is None or abs(delta) > best[0]:
                    best = (abs(delta), f"| {stamp} | {names.get(signed, signed)} to {codes[club]} | "
                            f"{names.get(key, key)} | {codes[c]} | {before:.3%} | {now:.3%} | {delta:+.3f} |")
        if best:
            lines.append(best[1])
    summary = stability(shifts, flips)
    if collect is not None:
        return "\n".join(summary)
    lines.extend(summary)
    return "\n".join(lines)+"\n"
