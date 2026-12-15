"""Private conditional destination models with pre-winter player and club context."""
from two_stage import allocate

STATES = "CA AZ MD MA IL OH OH CO MI TX MO CA DC NY CA PA CA WA CA MO FL TX ON MN PA GA IL FL NY WI".split()
# Destination, first November in office, previous club and seasons of overlap.
OFFICES = [(116, 2022, 137, 2020, 2022), (121, 2023, 158, 2016, 2022),
           (111, 2023, 112, 2019, 2023), (146, 2024, 139, 2009, 2023),
           (138, 2025, 111, 2020, 2023)]


def ties(year, pid, people, staff, clubs):
    state, stops = people[str(pid)]
    history = {(y, c) for y, c in stops if y < year}
    known = set()
    for y, c in history:
        if year-4 <= y:
            known.update(staff.get(f"{y}-{c}", []))
    links = {club for club, first, old, start, end in OFFICES if first <= year
             and any(c == old and start <= y <= end for y, c in history)}
    return [[int(region == state), int(any(team == c for _, team in history)),
             min(3, len(known.intersection(staff[f"{year}-{c}"]))), int(c in links)]
            for c, region in zip(clubs, STATES, strict=True)]


def additions(ties, club, price, quality):
    spend, term, wins, trend = club
    tier = min(3, (price-10)/10) if price else 0
    return [*ties, spend, term, spend*tier, term*tier, wins, trend, wins*quality, trend*quality]


def forecast(params, pid, price, origin, controls):
    import math
    key = str(pid)
    result = {k: controls[k] for k in ("two-stage", "hybrid", "rolling", "changes", "competition+changes")}
    stay = dict(result["two-stage"])[origin]
    base = dict(result["rolling"])
    extras = [additions(t, club, price, params["quality"][key])
              for t, club in zip(params["ties"][key], params["club"], strict=True)]
    for name, spec in params["models"].items():
        logits = {c: math.log(base[c]) + sum(row[i]*w for i, w in zip(spec["cols"], spec["weights"], strict=True))
                  for c, row in zip(params["clubs"], extras, strict=True) if c != origin}
        result[name] = allocate(origin, stay, logits)
    return result
