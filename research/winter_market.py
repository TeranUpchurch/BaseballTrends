"""Pre-winter, candidate-specific trade signals. No transaction outcomes as inputs."""
from collections import Counter
from itertools import combinations

from destinations import standard, zone

# Columns appended to the shared 14-column replay matrix.
BLOCKS = {"Control": [14, 15], "Room": [16, 17], "Depth": [18], "Return": [19, 20]}
VARIANTS = {
    " + ".join(keys): [0] + [i for key in keys for i in BLOCKS[key]]
    for size in range(1, 5) for keys in combinations(BLOCKS, size)
}


def terms(pay):
    fixed = pay.get("fixed", [])
    days = pay.get("service")
    # Opening service plus one assumed season. Unknown terms get neutral interactions.
    years = max(len(fixed), max(0, 5 - days // 172) if days is not None else 0)
    cost = fixed[0] if fixed else pay.get("annual")
    return (years if fixed or days is not None else None), cost


def signals(season, pid, seller, clubs, x):
    import numpy as np

    player = season["people"][pid]
    pos = player["pos"]
    years, salary = terms(season["pay"][seller].get(pid, {}))
    short = 0 if years is None else 1 - min(years, 6) / 3
    cost = min(salary or 0, 30) / 10
    depth, prospects = Counter(), Counter()
    positions = set()
    for key, p in season["people"].items():
        if key == pid:
            continue
        team, slot = p["club"], p["pos"]
        positions.add(slot)
        remaining, _ = terms(season["pay"][team].get(key, {}))
        retention = .5 if remaining is None else float(remaining > 0)
        depth[team, slot] += retention * min(p["n"], 650)
    for key, (team, rank, slot, level) in season["prospects"].items():
        if key == pid:
            continue
        value = (1 if level in (11, 12) else .5) / rank ** .55
        if slot in ("RHP", "LHP", "P"):
            for role in ("Starter", "Reliever"):
                prospects[team, role] += value / 2
        else:
            prospects[team, zone(slot)] += value

    def room(team):
        guarantees = sum(r["fixed"][0] for key, r in season["pay"][team].items()
                         if key != pid and r["fixed"])
        return season["budgets"][team] - guarantees

    def relative(slot):
        return standard([depth[c, slot] for c in [seller, *clubs]])

    farm, spare = Counter(), Counter()
    for slot in sorted(positions):
        source, *buyers = relative(slot)
        hole = max(0, -source)
        for c, surplus in zip(clubs, buyers):
            farm[c] += hole * prospects[c, slot]
            spare[c] += hole * max(0, surplus)
    space = np.array(standard([room(c) for c in clubs]))
    return np.column_stack((x, x[:, 0] * short, x[:, 1] * short, space, space * cost,
                            standard([-depth[c, pos] for c in clubs]),
                            standard([farm[c] for c in clubs]), standard([spare[c] for c in clubs])))
