"""Private, dated playing-time trial. Only the distribution among alternative clubs changes."""
from collections import Counter
from datetime import date
import math

from opening_data import opportunity, position
from two_stage import allocate

WEIGHT = .10
ROLES = {"INF": ("1B", "2B", "3B", "SS"), "OF": ("OF",)}


def positions(label):
    # Keep all outfield assignments in one bucket. Each player's shares sum to one.
    slots = []
    for item in label.split("/"):
        slots.extend(ROLES.get(item, (position(item),)))
    return tuple(dict.fromkeys(slots))


def dated_loads(context, clubs, day):
    snapshot = date.fromisoformat(day)
    result = {}
    for club in clubs:
        rows = context["clubs"][str(club)]["depth"]
        if not rows:
            raise ValueError("Missing projected depth")
        for row in rows:
            pid = int(row["mlbamid"])
            projected = row["proj_PT"]
            age = (snapshot-date.fromisoformat(row["loaddate"][:10])).days
            if (pid in result or not 0 <= age <= 7 or projected is None or
                    not math.isfinite(projected) or projected < 0):
                raise ValueError("Inconsistent or undated depth chart")
            slots = positions(row["position"])
            if not slots or not set(slots) <= {"SP", "RP", "C", "1B", "2B", "SS", "3B", "OF", "DH"}:
                raise ValueError("Review unrecognized depth chart role")
            full = {"SP": 155, "RP": 60}.get(slots[0], 600)
            result[pid] = (club, slots, min(1.5, projected/full))
    return result


def projected_board(loads, exclude, split):
    board = Counter()
    for pid, (club, slots, value) in loads.items():
        if pid == exclude or (not split and len(slots) > 1):
            continue
        for pos in slots:
            board[club, pos] += value/len(slots)
    return board


def forecasts(params, day, context, controls):
    clubs = params["clubs"]
    loads = dated_loads(context, clubs, day)
    records = {}
    for key, baseline in controls.items():
        origin, role = params["roster"][key][:2]
        away = [c for c in clubs if c != origin]
        rolling = dict(baseline["rolling"])
        if set(rolling) != set(clubs) or origin not in rolling or not role:
            raise ValueError("Missing matching forecast or position")
        result = {"rolling": baseline["rolling"]}
        for name, split in (("primary_slots", False), ("shared_slots", True)):
            board = projected_board(loads, int(key), split)
            gap = opportunity(board, away, position(role))
            logits = {c: math.log(rolling[c])+WEIGHT*g for c,g in zip(away, gap, strict=True)}
            result[name] = allocate(origin, rolling[origin], logits)
        records[key] = result
    return records
