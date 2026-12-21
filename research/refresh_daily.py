"""Refresh dated affiliations, transaction-confirmed free agents and reported salaries.

Run from any directory. Performance statistics keep their explicit season.
Network inputs are staged per run. Failed refreshes preserve the published snapshot.
"""
import argparse
import json
import math
import os
import re
import shutil
import subprocess
import tempfile
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from build_current import write_snapshot, norm
from fetch_current import fetch, PIPELINE

ROOT = Path(__file__).resolve().parents[1]
API = "https://statsapi.mlb.com/api/v1/"
SLUGS = {**PIPELINE, 109:"diamondbacks",111:"red-sox",112:"cubs",114:"guardians",
         118:"royals",119:"dodgers",121:"mets",135:"padres",136:"mariners",
         137:"giants",138:"cardinals",139:"rays",141:"blue-jays",144:"braves",
         145:"white-sox",147:"yankees"}
EXITS = {"Declared Free Agency", "Released", "Retired"}
ACQUISITIONS = {"Signed as Free Agent", "Trade", "Claimed Off Waivers", "Rule 5 Draft Minors", "Rule 5 Draft", "Contract Purchased"}
DOMESTIC_MOVES = ACQUISITIONS | {"Assigned", "Selected", "Returned", "Loan", "Recalled", "Outrighted"}


def next_data(path, prefix):
    match = re.search(r'<script id="__NEXT_DATA__" type="application/json">(.*?)</script>', path.read_text(encoding="utf8"), re.S)
    if not match:
        raise ValueError(f"Missing structured data in {path.name}")
    queries = json.loads(match[1])["props"]["pageProps"]["dehydratedState"]["queries"]
    return next(q["state"]["data"] for q in queries if q["queryKey"][0].startswith(prefix))


def download_all(stage, jobs):
    with ThreadPoolExecutor(max_workers=4) as pool:
        errors = [error for error in pool.map(lambda job: fetch(stage, job), jobs) if error]
    if errors:
        raise RuntimeError("\n".join(errors))


def read_json(stage, filename, key):
    return json.loads((stage / filename).read_bytes())[key]


def transaction_jobs(start, end):
    while start <= end:
        finish = min(start + timedelta(days=27), end)
        name = f"transactions-{start}-{finish}.json"
        yield name, API + f"transactions?startDate={start}&endDate={finish}"
        start = finish + timedelta(days=1)


def reconcile(rosters, events, parents, as_of, winter_teams=()):
    """Resolve identity by MLB ID and distinguish cross-org moves from promotions."""
    memberships = dict(rosters)
    status, evidence, acquisitions = {}, {}, defaultdict(list)
    for event in sorted(events, key=lambda e:(e.get("effectiveDate",e["date"]),e["id"])):
        stamp = event.get("effectiveDate",event["date"])
        if stamp > as_of or not event.get("person"):
            continue
        pid, kind = event["person"]["id"], event["typeDesc"]
        destination = parents.get(event.get("toTeam",{}).get("id"))
        source = parents.get(event.get("fromTeam",{}).get("id"))
        affiliated = source or destination
        description=event.get("description","").lower()
        if kind=="Retired" or ("placed" in description and "retired list" in description):
            status[pid]="retired"
            memberships.pop(pid,None)
            evidence[pid]=[stamp,"Retired"]
            continue
        if status.get(pid)=="retired" and not (kind=="Signed as Free Agent" or
                (kind=="Status Change" and "activated" in description and destination)):
            continue
        if kind in EXITS and affiliated:
            memberships.pop(pid, None)
            status[pid] = "free"
            evidence[pid] = [stamp, kind]
        elif kind in DOMESTIC_MOVES and destination:
            memberships[pid] = destination
            status[pid] = "signed"
            if kind in ACQUISITIONS and (kind == "Signed as Free Agent" or source != destination):
                acquisitions[pid].append(dict(org=destination,date=stamp,type=kind))
        elif kind == "Signed as Free Agent" and event.get("toTeam",{}).get("id") not in winter_teams:
            # A reported foreign contract closes availability. A winter assignment
            # alone does not establish an MLB signing.
            memberships.pop(pid, None)
            status[pid] = "other_contract"
        elif kind == "Status Change" and affiliated:
            description=event.get("description","").lower()
            if "placed" in description and any(term in description for term in ("retired list","restricted list","ineligible list")):
                status[pid]="restricted"
            elif "activated" in description and destination:
                memberships[pid]=destination
                status[pid]="signed"
    return memberships, status, evidence, acquisitions


def salaries(stage, season):
    reports = defaultdict(list)
    for org, slug in SLUGS.items():
        for year in (season, season+1):
            data = next_data(stage/f"salary-{org}-{year}.html", "roster-resource/payroll")
            contracts = data.get("dataContract", [])
            if not contracts:
                raise ValueError(f"Empty payroll data for {slug} {year}")
            for record in contracts:
                summary = record["contractSummary"]
                pid = summary.get("MLBAMID")
                if not pid:
                    continue
                for row in record.get("contractYears", []):
                    if row.get("Season") not in (season, season+1):
                        continue
                    base = row.get("BaseSalary")
                    if not isinstance(base, (int,float)) or base <= 0:
                        continue
                    reports[int(pid)].append(dict(year=row["Season"],base=base,aav=row.get("AAV"),
                        estimated=bool(row.get("isEstimate") or summary.get("isEstimate")),
                        type=row.get("Type"),contractDate=summary.get("ContractDate"),
                        contractTotal=summary.get("ContractTotal"),years=summary.get("YearsTotal"),
                        source=f"https://www.fangraphs.com/roster-resource/payroll/{slug}?season={year}"))
    result = {}
    for pid, rows in reports.items():
        by_year = {}
        for row in sorted(rows,key=lambda x:x.get("contractDate") or ""):
            by_year[row["year"]] = row
        result[pid] = list(by_year.values())
    return result


def add_projections(players, tracker, year):
    """Attach only unique free-agent matches. Reset the prior day's estimates."""
    by_name=defaultdict(set)
    rows=defaultdict(list)
    for p in players:
        p.pop("projection",None)
        by_name[norm(p["name"])].add(p["id"])
    for row in tracker:
        rows[norm(row["playerName"])].append(row)
    for p in players:
        name=norm(p["name"])
        if not p.get("free") or len(by_name[name])!=1 or len(rows[name])!=1:
            continue
        row=rows[name][0]
        if row.get("free_agent_status")!="IS_FA" or any(row.get(k) for k in ("team_new","ContractType","qo_accepted")):
            continue
        values={}
        for original,key in (("war_proj","war"),("med_aav","aav"),("med_years","years")):
            value=row.get(original)
            if type(value) in (int,float) and math.isfinite(value) and (key=="war" or value>0):
                values[key]=value
        if values:
            p["projection"]={"year":year,**values}


def refresh(stage, as_of):
    dest = ROOT/"preview/current.js"
    snapshot = json.loads(dest.read_text(encoding="utf8").split("=",1)[1].strip().rstrip(";"))
    season = snapshot["season"]
    stamp = as_of.isoformat()
    if stamp < snapshot["dates"][-1]:
        raise ValueError("Refresh date precedes the latest published roster")
    start = min(date(season,1,1), as_of-timedelta(days=365))
    tx_jobs = list(transaction_jobs(start,as_of))
    jobs = tx_jobs + [("teams.json",API+f"teams?sportIds=1,11,12,13,14,16&season={as_of.year}")]
    jobs.append(("all-teams.json",API+f"teams?season={as_of.year}"))
    jobs += [(f"bios-{sport}.json",API+f"sports/{sport}/players?season={season}") for sport in (1,11,12,13,14,16)]
    jobs += [(f"roster-{org}.json",API+f"teams/{org}/roster?rosterType=fullRoster&date={stamp}") for org in SLUGS]
    market_year = as_of.year+1 if as_of.month>=10 else as_of.year
    jobs.append(("market.html",f"https://www.fangraphs.com/roster-resource/free-agent-tracker?season={market_year}"))
    jobs += [(f"salary-{org}-{year}.html",f"https://www.fangraphs.com/roster-resource/payroll/{slug}?season={year}")
             for org,slug in SLUGS.items() for year in (season,season+1)]
    download_all(stage,jobs)
    teams = read_json(stage,"teams.json","teams")
    parents = {t["id"]:t.get("parentOrgId",t["id"]) for t in teams
               if t.get("parentOrgId",t["id"]) in SLUGS}
    if len(set(parents.values())) != 30:
        raise ValueError("Incomplete MLB organization directory")
    events = {(e["id"],(e.get("person") or {}).get("id")):e for name,_ in tx_jobs for e in read_json(stage,name,"transactions")}
    if not events:
        raise ValueError("Empty transaction history")
    roster_sets, bios = defaultdict(set), {}
    for event in events.values():
        if event.get("person"):
            person = dict(event["person"])
            if not person.get("fullName"):
                match = re.search(r"\b(RHP|LHP|C|1B|2B|3B|SS|LF|CF|RF|OF|IF) (.+?)(?: to | assigned| elected|\.$)",event.get("description",""))
                if match:
                    person["fullName"] = match[2]
                    person["primaryPosition"] = {"abbreviation":"P" if match[1] in {"RHP","LHP"} else match[1]}
            bios[person["id"]] = person
    for sport in (1,11,12,13,14,16):
        bios.update({b["id"]:b for b in read_json(stage,f"bios-{sport}.json","people")})
    for org in SLUGS:
        rows = read_json(stage,f"roster-{org}.json","roster")
        if len(rows)<20:
            raise ValueError(f"Incomplete roster for {org}")
        for row in rows:
            pid = row["person"]["id"]
            roster_sets[pid].add(org)
            bios[pid] = {**bios.get(pid,{}),**row["person"],"primaryPosition":row["position"]}
    rosters = {pid:next(iter(orgs)) for pid,orgs in roster_sets.items() if len(orgs)==1}
    winter_teams={t["id"] for t in read_json(stage,"all-teams.json","teams") if t.get("sport",{}).get("id")==17}
    members, status, evidence, acquisitions = reconcile(rosters,events.values(),parents,stamp,winter_teams)
    players = snapshot["players"]
    by_name = defaultdict(set)
    for p in players:
        by_name[norm(p["name"])].add(p["id"])
    # The tracker also captures reported agreements ahead of official transactions.
    tracker = next_data(stage/"market.html","roster-resource/free-agent-tracker/data")
    if not tracker:
        raise ValueError("Empty free-agent tracker")
    market_ids = set()
    market_free = set()
    for row in tracker:
        ids = by_name[norm(row["playerName"])]
        if len(ids)!=1:
            continue
        pid = next(iter(ids))
        market_ids.add(pid)
        signed = row["free_agent_status"]!="IS_FA" or row["team_new"] or row["ContractType"] or row["qo_accepted"]
        if signed and status.get(pid)=="free":
            status[pid]="reported_agreement"
        elif not signed and status.get(pid) not in {"signed","retired","other_contract","restricted"}:
            status[pid]="free"
            members.pop(pid,None)
            market_free.add(pid)
    available = {pid for pid,value in status.items() if value=="free"}
    all_ids = set(members)|available
    known = {p["id"] for p in players}
    missing = sorted(all_ids-known)
    # Complete biographies make newly rostered and unscored market names searchable.
    for offset in range(0,len(missing),100):
        batch=missing[offset:offset+100]
        filename=f"people-{offset}.json"
        download_all(stage,[(filename,API+"people?personIds="+",".join(map(str,batch)))])
        bios.update({b["id"]:b for b in read_json(stage,filename,"people")})
    for pid in missing:
        b = bios.get(pid)
        if not b:
            raise ValueError(f"Missing biography for {pid}")
        position = b.get("primaryPosition",{}).get("abbreviation")
        players.append(dict(id=pid,name=b["fullName"],role="Reliever" if position=="P" else "Hitter" if position else "Unknown",
            level="Unrated",sample=0,positions={},stats={},members=[None]*len(snapshot["dates"]),
            bio=dict(age=b.get("currentAge"),height=b.get("height"),weight=b.get("weight"),position=position,
                     bats=b.get("batSide",{}).get("code"),throws=b.get("pitchHand",{}).get("code"))))
    salary = salaries(stage,season)
    new_date = stamp not in snapshot["dates"]
    if new_date:
        snapshot["dates"].append(stamp)
    date_index = snapshot["dates"].index(stamp)
    for p in players:
        pid = p["id"]
        if new_date:
            p["members"].append(None)
        p["members"][date_index]=members.get(pid)
        p["org"]=members.get(pid)
        p["free"]=pid in available
        p["marketClass"]="MLB class" if pid in market_ids else "Transaction-confirmed"
        p["marketStatus"]=status.get(pid,"rostered" if p["org"] else "unknown")
        p.pop("marketEvent",None)
        if p["free"] and pid in evidence:
            p["marketEvent"]=evidence[pid]
        p["acquisitions"]=acquisitions[pid]
        p["salary"]=salary.get(pid,[])
        birthday=bios.get(pid,{}).get("birthDate") or p["bio"].get("birthDate")
        if birthday:
            born=date.fromisoformat(birthday)
            p["bio"]["birthDate"]=birthday
            p["bio"]["age"]=as_of.year-born.year-((as_of.month,as_of.day)<(born.month,born.day))
    from explorer_data import enrich_domestic, transaction_history, mark_absences
    from international import enrich_international
    enrich_domestic(snapshot,bios,roster_sets,status,evidence,market_free,download_all)
    from backtest import attach_previous
    attach_previous(snapshot)
    mark_absences(snapshot,events.values())
    transaction_history(snapshot,events.values(),parents,winter_teams)
    enrich_international(snapshot,stage,download_all)
    add_projections(players,tracker,market_year)
    from destinations import attach_forecasts
    attach_forecasts(snapshot,events.values(),tracker)
    available={p["id"] for p in players if p["free"]}
    now=datetime.now(timezone.utc).isoformat()
    snapshot["refresh"]=dict(asOf=stamp,completedAt=now,transactionStart=start.isoformat(),
        transactions=len(events),available=len(available),salaryPlayers=len(salary),
        performanceSeason=season,internationalPlayers=len(snapshot["internationalPlayers"]),
        internationalFreeAgents=sum(p["free"] for p in snapshot["internationalPlayers"]),
        source="https://www.milb.com/transactions/"+stamp,
        cadence="Daily at 7 AM America/Los_Angeles")
    snapshot["marketSource"]="https://www.milb.com/transactions/"+stamp
    snapshot["marketCoverage"]="Recorded releases and free-agency elections since "+start.isoformat()+", reconciled with subsequent domestic moves and reported contracts."
    if any(p["free"] and p["org"] for p in players):
        raise ValueError("A player cannot be both available and rostered")
    from leadership import attach
    attach(snapshot)
    from statcast import apply_cached
    apply_cached(snapshot, ROOT/"data/statcast"/str(season))
    write_snapshot(stage,snapshot)
    (stage/"completed.json").write_text(json.dumps(snapshot["refresh"]),encoding="utf8")
    print(json.dumps(snapshot["refresh"]))


def pacific_today():
    return pacific_now().date()


def pacific_now():
    try:
        return datetime.now(ZoneInfo("America/Los_Angeles"))
    except ZoneInfoNotFoundError:
        if os.name!="nt":
            raise
        # Windows ships its own daylight-saving rules, even without Python tzdata.
        value=subprocess.check_output(["powershell","-NoProfile","-Command",
            "[TimeZoneInfo]::ConvertTimeBySystemTimeZoneId([DateTimeOffset]::UtcNow,'Pacific Standard Time').ToString('o')"],text=True)
        return datetime.fromisoformat(value.strip())


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--date",type=date.fromisoformat,default=None)
    parser.add_argument("--stage",type=Path,help="Reuse a complete source staging directory for reproducibility")
    args=parser.parse_args()
    as_of=args.date or pacific_today()
    root=ROOT/"data/refreshes"
    root.mkdir(parents=True,exist_ok=True)
    lock=root/"running.lock"
    # Kernel-backed lock releases even after a crash. The file itself may persist.
    with lock.open("a+b") as stream:
        stream.seek(0)
        if os.name=="nt":
            import msvcrt
            if lock.stat().st_size==0:
                stream.write(b"0");stream.flush();stream.seek(0)
            msvcrt.locking(stream.fileno(),msvcrt.LK_NBLCK,1)
        else:
            import fcntl
            fcntl.flock(stream,fcntl.LOCK_EX|fcntl.LOCK_NB)
        stage=args.stage or Path(tempfile.mkdtemp(prefix=as_of.isoformat()+"-",dir=root))
        stage.mkdir(parents=True,exist_ok=True)
        refresh(stage,as_of)
        if args.stage is None:
            # Retain seven completed, automatically generated source bundles.
            # Explicit reproducibility directories remain available.
            completed=[p for p in root.iterdir() if p.is_dir() and not p.is_symlink()
                       and re.fullmatch(r"\d{4}-\d{2}-\d{2}-[a-z0-9_]{8}",p.name)
                       and (p/"completed.json").exists()]
            completed.sort(key=lambda p:p.stat().st_mtime,reverse=True)
            for old in completed[7:]:
                resolved=old.resolve()
                if resolved.parent!=root.resolve():
                    raise ValueError("Source retention path is outside the refresh directory")
                shutil.rmtree(resolved)


if __name__=="__main__":
    main()
