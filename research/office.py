"""Local payroll summaries and completed two-club bundles, using only the matching refresh."""
import json
import re
from collections import defaultdict


def summary(record, first):
    rows = {r["Season"]: r for r in record["contractYears"]}
    years = fixed = 0
    total = present = 0
    stages = []
    option = 0
    for year in range(first, first + 25):
        row = rows.get(year) or {}
        kind = (row.get("Type") or "").upper()
        if kind == "GUARANTEED":
            base = row.get("BaseSalary")
            if not isinstance(base, (int, float)) or base < 0:
                return None
            fixed += 1
            total += base
            present += base / (1.08 ** years)
            stages.append(0)
        elif kind.startswith("PRE-ARB"):
            stages.append(-1)
        elif kind.startswith("ARB"):
            stages.append(int(kind[-1]) if kind[-1].isdigit() else 5)
        else:
            # Stop before conditional years, including opt-out years.
            for i, prefix in enumerate(("CLUB", "PLAYER", "MUTUAL", "VESTING", "OPT OUT", "POST OPT"), 1):
                if kind.startswith(prefix):
                    option = i
            break
        years += 1
    if not years and not option:
        return None
    return dict(stages=stages, fixed=fixed, total=round(total), pv=round(present),
                option=option, restriction=bool(record["contractSummary"].get("NoTradeNotes")))


def packages(stage, clubs):
    events = {}
    for file in sorted(stage.glob("transactions-*.json")):
        for t in json.loads(file.read_bytes())["transactions"]:
            if t.get("typeDesc") == "Trade":
                events[t["id"], (t.get("person") or {}).get("id")] = t
    return player_packages(events.values(), clubs)


def player_packages(events, clubs):
    grouped = defaultdict(list)
    for t in events:
        a, b = [(t.get(k) or {}).get("id") for k in ("fromTeam", "toTeam")]
        if a not in clubs or b not in clubs or a == b:
            continue
        grouped[t["date"],t["id"],t.get("description") or ""].append((a,b,(t.get("person") or {}).get("id")))
    deals = []
    for (date, _, text), records in sorted(grouped.items()):
        if not text or re.search("cash|later|considerations|bonus pool|competitive balance|draft pick|money|international slot", text, re.I):
            continue
        teams = sorted({i for a,b,_ in records for i in (a,b)})
        if len(teams)!=2 or len({pid for _,_,pid in records})!=len(records):
            continue
        sides = [[pid for a,_,pid in records if a==club and pid] for club in teams]
        if all(sides) and sum(map(len,sides))==len(records):
            deals.append([date,*teams,*sides])
    return deals


def matching_stage(snapshot, root):
    refresh = snapshot["refresh"]
    for marker in (root/"refreshes").glob(refresh["asOf"]+"-*/completed.json"):
        if json.loads(marker.read_bytes())["completedAt"] == refresh["completedAt"]:
            stage = marker.parent
            break
    else:
        raise ValueError("Missing matching refresh for contract summaries")
    return stage


def attach(snapshot, root):
    from refresh_daily import next_data
    stage = matching_stage(snapshot, root)
    first = snapshot["season"]+1
    clubs = set(map(int,snapshot["orgs"]))
    members = {p["id"]:p["org"] for p in snapshot["players"] if p.get("activeRoster")}
    terms = {}
    for club in sorted(clubs):
        data = next_data(stage/f"salary-{club}-{first}.html","roster-resource/payroll")
        for rec in sorted(data["dataContract"],key=lambda r:r["contractSummary"].get("ContractDate") or ""):
            pid = rec["contractSummary"].get("MLBAMID")
            if not pid or members.get(int(pid))!=club:
                continue
            item = summary(rec, first)
            if item:
                terms[str(pid)] = item
    snapshot["office"] = {"terms":terms,"deals":packages(stage,clubs)}
    check(snapshot["office"])
    from strategy import attach as add_strategy
    add_strategy(snapshot,root)
    from lab_data import attach as add_lab
    add_lab(snapshot,root)
    # Allow an already validated daily snapshot to adopt the new model without
    # refetching the day's source feeds or changing the original database.
    if any("forecast" in p and "committee" not in p["forecast"] for p in snapshot["players"]):
        from destinations import attach_forecasts
        events={(e["id"],(e.get("person") or {}).get("id")):e
                for file in sorted(stage.glob("transactions-*.json"))
                for e in json.loads(file.read_bytes())["transactions"]}
        tracker=next_data(stage/"market.html","roster-resource/free-agent-tracker/data")
        attach_forecasts(snapshot,events.values(),tracker,offline=True)
    from landing_data import attach as add_landing
    add_landing(snapshot,root,stage)
    from leadership import directory, TENURES
    snapshot["leadership"]=directory()
    # A reused snapshot already has the historical ledger. Cutoffs only move forward.
    for player in snapshot["players"]:
        old=player.pop("tenureMoves",[])
        kept=[e for e in old if e["date"]>=TENURES[e["org"]][1]]
        if kept:player["tenureMoves"]=kept
    from exchange_data import attach as add_exchange
    add_exchange(snapshot,root)
    return snapshot


def check(data):
    if set(data)!={"terms","deals"}:
        raise ValueError("Unknown trade data")
    for pid,d in data["terms"].items():
        if not pid.isdecimal() or set(d)!={"stages","fixed","total","pv","option","restriction"}:
            raise ValueError("Invalid contract summary")
        if (any(type(d[k])!=int or d[k]<0 for k in ("total","pv","fixed","option"))
                or d["option"]>6 or type(d["restriction"])!=bool or
                any(type(k)!=int or k not in range(-1,6) for k in d["stages"])):
            raise ValueError("Invalid contract input")
    for date,a,b,left,right in data["deals"]:
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}",date) or not all(type(n)==int for n in [a,b,*left,*right]):
            raise ValueError("Invalid trade bundle")


if __name__=="__main__":
    from pathlib import Path
    import sys
    root=Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).resolve().parents[1]/"data"
    source=root.parent/"preview/current.js"
    snapshot=json.loads(source.read_text(encoding="utf8").split("=",1)[1].strip().rstrip(";"))
    attach(snapshot,root)
    output=Path(__file__).resolve().parents[1]/"data/office-test.js"
    output.parent.mkdir(exist_ok=True)
    output.write_text("window.currentFit="+json.dumps(snapshot,separators=(",",":"))+";\n",encoding="utf8")
    print("Prepared local trade study with",len(snapshot["office"]["deals"]),"packages")
