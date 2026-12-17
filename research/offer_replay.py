"""Winter package retrieval from pre-winter roster and performance proxies only."""
from collections import Counter, defaultdict
from datetime import date
import json
import math
from pathlib import Path
import subprocess

from collect_lab import CACHE
from destinations import transaction_jobs
from intel_seasons import folder, read
from refresh_daily import SLUGS

ROOT = Path(__file__).resolve().parents[1]
LEVELS = {11: "AAA", 12: "AA", 13: "High-A", 14: "Single-A", 16: "Rookie"}


def winter_events(year):
    events = {}
    for name, _ in transaction_jobs(date(year, 11, 1), date(year+1, 2, 28)):
        for event in json.loads((folder.parent / name).read_bytes())["transactions"]:
            if event["typeDesc"] == "Trade":
                events[event["id"], (event.get("person") or {}).get("id")] = event
    return list(events.values())


def affiliates(year):
    teams = json.loads((CACHE / f"teams-{year}.json").read_bytes())["teams"]
    parent = {t["id"]: t["parentOrgId"] for t in teams if t.get("parentOrgId") in SLUGS}
    orgs, lines = defaultdict(set), {}
    for sport, level in LEVELS.items():
        for side in ("pitching", "hitting"):
            stats = json.loads((folder / f"{year}-{sport}-{side}.json").read_bytes())["stats"][0]
            if len(stats["splits"]) != stats["totalSplits"]:
                raise ValueError("Incomplete minor league season")
            for record in stats["splits"]:
                pid = record["player"]["id"]
                club = parent.get(record.get("team", {}).get("id"))
                orgs[pid].add(club)
                stat = record["stat"]
                n = stat.get("plateAppearances" if side == "hitting" else "battersFaced") or 0
                if club and n >= 30 and pid not in lines:
                    lines[pid] = (club, level, sport)
    return {pid: row for pid, row in lines.items() if len(orgs[pid]) == 1}


def players(year):
    data = read(year)
    roster = []
    for club in SLUGS:
        for row in json.loads((CACHE / f"oct-{year}-{club}.json").read_bytes())["roster"]:
            roster.append((row["person"]["id"], club))
    counts = Counter(pid for pid, _ in roster)
    rows = {}
    for pid, club in roster:
        p = data["people"].get(pid)
        if counts[pid] != 1 or not p or p["club"] != club:
            continue
        bat = p["role"] == "Hitter"
        quality = (p["quality"] - (.72 if bat else -4.3)) / (.14 if bat else 1.8)
        n = p["n"]
        proxy = math.sqrt(n) * (1 + .27 * max(-2, min(2, quality)) * n / (n+150))
        rows[pid] = dict(id=pid, org=club, level="MLB", value=proxy)
    for pid, (club, rank, _, level) in data["prospects"].items():
        if pid in counts or level not in LEVELS:
            continue
        tier = 24 if rank <= 3 else 11 if rank <= 10 else 5 if rank <= 20 else 3
        value = tier * {11: 1, 12: .85, 13: .65, 14: .52, 16: .38}[level]
        rows[pid] = dict(id=pid, org=club, level=LEVELS[level], value=value)
    narrow = list(rows.values())
    ownership = dict(roster)
    for pid, (club, level, sport) in affiliates(year).items():
        if pid in rows or counts[pid] > 1 or ownership.get(pid, club) != club:
            continue
        prospect = data["prospects"].get(pid)
        if prospect and prospect[0] != club:
            continue
        if pid in data["people"] and data["people"][pid]["club"] != club:
            continue
        value = {11: 1, 12: .85, 13: .65, 14: .52, 16: .38}[sport]
        rows[pid] = dict(id=pid, org=club, level=level, value=value)
    return narrow, list(rows.values())


def season(year):
    from office import player_packages
    events = winter_events(year)
    participants = defaultdict(set)
    for e in events:
        for key in ("fromTeam", "toTeam"):
            club = (e.get(key) or {}).get("id")
            if club in SLUGS:
                participants[e["id"]].add(club)
    complex_ids = {k for k, v in participants.items() if len(v) > 2}
    packages = player_packages((e for e in events if e["id"] not in complex_ids), set(SLUGS))
    narrow, expanded = players(year)
    return dict(year=year, players=narrow, expanded=expanded, packages=packages,
                events=len({e["id"] for e in events}), multi=len(complex_ids))


if __name__ == "__main__":
    years = [season(y) for y in range(2021, 2026)]
    subprocess.run(["node", str(ROOT / "research/score_offers.cjs")], check=True,
                   input=json.dumps(years, allow_nan=False).encode())
