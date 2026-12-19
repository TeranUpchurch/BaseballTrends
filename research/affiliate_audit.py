"""Reconcile season affiliate participation with dated parent rosters and performance coverage."""

import argparse
import json
from collections import Counter, defaultdict
from pathlib import Path

from coverage_report import TRACKING, check_rosters
from refresh_daily import SLUGS

LEVELS = {11: "AAA", 12: "AA", 13: "High-A", 14: "Single-A"}
COMPLEX = {
    "Dominican Summer League": "DSL",
    "Arizona Complex League": "ACL",
    "Florida Complex League": "FCL",
}


def reconcile(snapshot, stage):
    check_rosters(snapshot)
    day = snapshot["refresh"]["asOf"]
    if json.loads((stage / "completed.json").read_bytes())["asOf"] != day:
        raise ValueError("Audit requires matching roster and export dates")
    profiles = defaultdict(list)
    for p in snapshot["players"]:
        profiles[p["id"]].append(p)

    # Bios describe where a player appeared during a season. Never infer current rights.
    teams = {}
    for team in json.loads((stage / "teams.json").read_bytes())["teams"]:
        sport = team["sport"]["id"]
        if sport not in (*LEVELS, 16):
            continue
        org = team.get("parentOrgId")
        if org not in SLUGS:
            raise ValueError("Unknown parent organization")
        level = LEVELS[sport] if sport != 16 else COMPLEX[team["league"]["name"]]
        teams[team["id"]] = (sport, org, level)
    participants = defaultdict(set)
    for sport in (*LEVELS, 16):
        for person in json.loads((stage / f"bios-{sport}.json").read_bytes())["people"]:
            affiliate = person["currentTeam"]["id"]
            if teams[affiliate][0] != sport:
                raise ValueError("Affiliate level mismatch")
            participants[affiliate].add(person["id"])

    membership = defaultdict(set)
    for org in SLUGS:
        for row in json.loads((stage / f"roster-{org}.json").read_bytes())["roster"]:
            membership[row["person"]["id"]].add(org)

    status = Counter()
    for pid, clubs in membership.items():
        players = profiles[pid]
        if not players:
            status["absent"] += 1
        elif any(p["discoverable"] and p["org"] in clubs for p in players):
            status["listed"] += 1
        else:
            status["status_" + players[0].get("marketStatus", "unknown")] += 1
    affiliates = {}
    for team, (_, org, level) in teams.items():
        ids = participants[team]
        affiliates[team] = {
            "parent": org,
            "level": level,
            "season_ids": len(ids),
            "on_parent": sum(org in membership.get(pid, ()) for pid in ids),
            "same_club_visible": sum(
                any(p["discoverable"] and p["org"] == org for p in profiles[i]) for i in ids
            ),
        }
    coverage = Counter()
    for pid, players in profiles.items():
        for p in players:
            if not p["discoverable"] or not p["activeRoster"]:
                continue
            level = p.get("rookieLeague") or p["level"]
            role = (
                "Hitter"
                if p["role"] == "Hitter"
                else "Unknown"
                if p["role"] == "Unknown"
                else "Pitcher"
            )
            coverage[level, role, "total"] += 1
            category = "ranked" if p.get("ranks") else "line" if p.get("stats") else "empty"
            coverage[level, role, category] += 1
            for measure in TRACKING.get(role, ()):
                if p.get("tracking", {}).get(measure):
                    coverage[level, role, measure] += 1
    groups = {}
    for (level, role, metric), n in sorted(coverage.items()):
        groups.setdefault(f"{level}/{role}", {})[metric] = n
    # Multiple source rosters can legitimately overlap after a move. Count unique
    # current organizations per identity across all roles in the final directory.
    assigned = {pid: {p["org"] for p in rows if p["org"] is not None}
                for pid, rows in profiles.items()}
    return {
        "day": day,
        "conflicting_current": sum(len(clubs) > 1 for clubs in assigned.values()),
        "multiple_resolved_one": sum(len(clubs) > 1 and len(assigned[pid]) == 1
                                     for pid, clubs in membership.items()),
        "teams": affiliates,
        "status": status,
        "multiple_parents": sum(len(v) > 1 for v in membership.values()),
        "groups": groups,
    }


def write_report(snapshot, stage, folder):
    data = reconcile(snapshot, stage)
    folder.mkdir(exist_ok=True, parents=True)
    path = folder / (data["day"] + "-affiliates.json")
    path.write_text(json.dumps(data, indent=2), encoding="utf8")
    return data


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("stage", type=Path)
    args = parser.parse_args()
    s = json.loads(args.source.read_text(encoding="utf8").split("=", 1)[1].strip().rstrip(";"))
    from minor_lines import attach

    attach(s, args.source.resolve().parents[1] / "data")
    data = write_report(
        s, args.stage, Path(__file__).resolve().parents[1] / "data" / "affiliate-audits"
    )
    print(data["day"], data["status"], "multiple parents", data["multiple_parents"])
    print("Team counts", Counter(t["level"] for t in data["teams"].values()))
    print("Empty affiliates", sum(not t["season_ids"] for t in data["teams"].values()))
    for k, v in data["groups"].items():
        print(k, v)
