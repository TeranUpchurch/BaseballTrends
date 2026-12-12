"""Cache pre-season MLB moves separately from the rolling free-agent ledger."""
import json
from datetime import date, timedelta

from refresh_daily import API, ACQUISITIONS, ROOT, SLUGS, download_all, read_json

CACHE = ROOT / "data/leadership"


def build_history():
    CACHE.mkdir(parents=True, exist_ok=True)
    moves = set()
    for year in range(2025, 2005, -1):
        teams = f"teams-{year}.json"
        jobs = [(teams, API+f"teams?sportIds=1,11,12,13,14,16&season={year}")]
        start = date(year, 1, 1)
        while start.year == year:
            end = min(start+timedelta(days=59), date(year, 12, 31))
            jobs.append((f"moves-{start}.json", API+f"transactions?startDate={start}&endDate={end}"))
            start = end+timedelta(days=1)
        download_all(CACHE, jobs)
        parents = dict(zip(SLUGS, SLUGS))
        for t in read_json(CACHE, teams, "teams"):
            if t.get("parentOrgId") in SLUGS:
                parents[t["id"]] = t["parentOrgId"]
        before = len(moves)
        for name, _ in jobs[1:]:
            for e in read_json(CACHE, name, "transactions"):
                kind = e.get("typeDesc")
                org = parents.get(e.get("toTeam", {}).get("id"))
                if not org or not e.get("person") or kind not in ACQUISITIONS:
                    continue
                if kind != "Signed as Free Agent" and parents.get(e.get("fromTeam", {}).get("id")) == org:
                    continue
                moves.add((e["person"]["id"], org, e.get("effectiveDate") or e["date"], kind))
        print(year, len(moves)-before, flush=True)
    tmp = CACHE/"history.tmp"
    tmp.write_text(json.dumps(sorted(moves)), encoding="utf8")
    tmp.replace(CACHE/"history.json")


# Top baseball decision-maker, using effective handoff when reported.
# MLB's tenure list covers the long-running offices. Local announcements
# cover subsequent changes, including interim leadership.
TENURES = {
    108: ("John Mozeliak (interim)", "2026-06-26"),
    109: ("Mike Hazen", "2016-10-16"),
    110: ("Mike Elias", "2018-11-16"),
    111: ("Craig Breslow", "2023-10-25"),
    112: ("Jed Hoyer", "2020-11-20"),
    113: ("Nick Krall", "2020-10-19"),
    114: ("Chris Antonetti", "2015-10-06"),
    115: ("Paul DePodesta", "2025-11-07"),
    116: ("Scott Harris", "2022-09-19"),
    117: ("Randy Flores", "2026-10-30"),
    118: ("J.J. Picollo", "2022-09-21"),
    119: ("Andrew Friedman", "2014-10-14"),
    120: ("Paul Toboni", "2025-10-01"),
    121: ("David Stearns", "2023-10-02"),
    133: ("Taylor Smith", "2026-10-19"),
    134: ("Ben Cherington", "2019-11-18"),
    135: ("A.J. Preller", "2014-08-06"),
    136: ("Jerry Dipoto", "2015-09-28"),
    137: ("Buster Posey", "2024-09-30"),
    138: ("Chaim Bloom", "2025-09-30"),
    139: ("Erik Neander", "2017-11-10"),
    140: ("Chris Young", "2022-08-17"),
    141: ("Mark Shapiro", "2015-08-31"),
    142: ("Jeremy Zoll", "2026-01-30"),
    143: ("Dave Dombrowski", "2020-12-11"),
    144: ("Alex Anthopoulos", "2017-11-13"),
    145: ("Chris Getz", "2023-08-31"),
    146: ("Peter Bendix", "2023-11-06"),
    147: ("Brian Cashman", "1998-02-03"),
    158: ("Matt Arnold", "2022-10-27"),
}


def attach(snapshot):
    from collections import defaultdict
    if TENURES.keys() != SLUGS.keys():
        raise ValueError("Incomplete front office directory")
    snapshot["leadership"] = {str(org): dict(name=name, start=start)
                              for org, (name, start) in TENURES.items()}
    if not (CACHE/"history.json").exists():
        build_history()
    old = defaultdict(list)
    first = snapshot["refresh"]["transactionStart"]
    for pid, org, stamp, kind in json.loads((CACHE/"history.json").read_bytes()):
        if TENURES[org][1] <= stamp < first:
            old[pid].append(dict(org=org, date=stamp, type=kind))
    for p in snapshot["players"]:
        p.pop("tenureMoves", None)
        if p["id"] in old:
            p["tenureMoves"] = old[p["id"]]


if __name__ == "__main__":
    build_history()
