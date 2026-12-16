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


def demand_report(context, day, params, batch, names, events):
    """Private descriptive companion to the signing-by-signing counterfactuals."""
    from collections import Counter
    from datetime import timedelta
    from destinations import CODES
    from opening_data import room
    clubs = params["clubs"]
    codes = {club:code for code,club in CODES.items()}
    loads = dated_loads(context, clubs, day)
    board = projected_board(loads, None, True)
    roles = ("C","1B","2B","SS","3B","OF","SP","RP")
    start = (date.fromisoformat(day)-timedelta(days=29)).isoformat()
    signed = Counter()
    roster = params["roster"]
    for stamp,_,pid,kind,club,_ in events:
        if start<=stamp<=day and kind=="Signed as Free Agent" and str(pid) in roster:
            signed[club,position(roster[str(pid)][1])] += 1
    gaps = {}
    for role in roles:
        avg = sum(room(board,c,role) for c in clubs)/len(clubs)
        for c in clubs:
            gaps[c,role] = room(board,c,role)-avg
    lines = ["", "## Remaining demand by club", "",
             "Largest two positive gaps in projected playing time relative to the league at each role. "
             "Coverage gaps are in percentage points of role capacity. Multi-position time is split equally. "
             "The chart is partial. These are estimates, not reported interest.",
             "", "Signings count tracked players in the past 30 days. Candidates are available external "
             "free agents in the frozen forecast with that role. The example has the highest shared-slot "
             "destination probability for this club among them.",
             "", "| Club | Role | Gap | Signings | Candidates | Example |", "|---|---|---:|---:|---:|---|"]
    for c in clubs:
        positions = sorted((r for r in roles if gaps[c,r]>.005),key=lambda r:-gaps[c,r])
        for role in positions[:2]:
            options = [(dict(row["shared_slots"])[c],names[key]) for key,row in batch.items()
                       if key in names and roster[key][0]!=c and position(roster[key][1])==role]
            best = max(options)[1] if options else "—"
            lines.append(f"| {codes[c]} | {role} | {gaps[c,role]*100:.1f} | "
                         f"{signed[c,role]} | {len(options)} | {best} |")
        if not positions:
            lines.append(f"| {codes[c]} | No positive gap | — | — | — | — |")
    return "\n".join(lines)+"\n"
