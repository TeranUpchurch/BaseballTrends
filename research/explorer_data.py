"""Current eligibility, prior-season fallback, and pre-move roster history."""
import json
import math
from collections import defaultdict
from datetime import date, timedelta
from pathlib import Path

from build_preview import LEVELS, API, percentile

ROOT=Path(__file__).resolve().parents[1]


def custom_percentiles(profiles):
    """Keep full-season distributions when current eligibility trims discovery."""
    groups=defaultdict(list)
    for p in profiles:
        if not p.get("ranks"):
            continue
        p["customRanks"]={}
        for kind in ("stats","fg"):
            for key,value in p.get(kind,{}).items():
                if value is None or isinstance(value,bool):
                    continue
                try:
                    number=float(value)
                    if key=="inningsPitched":
                        parts=str(value).split(".")
                        number=int(parts[0])+int(parts[1] if len(parts)>1 else 0)/3
                except (ValueError,TypeError):
                    continue
                if not math.isfinite(number):
                    continue
                groups[p["level"],p.get("performanceYear"),p["role"],kind+":"+key].append((p,number))
    for (*_,key),members in groups.items():
        distribution=sorted(v for player,v in members if not player.get("provisional"))
        if not distribution:
            continue
        for p,v in members:
            p["customRanks"][key]=round(percentile(v,distribution),5)


def enrich_domestic(snapshot,bios,roster_sets,status,evidence,market_free,download_all):
    season=snapshot["season"]
    cutoff=f"{season}-10-01"
    for p in snapshot["players"]:
        pid=p["id"]
        p["performanceYear"]=p.get("performanceYear",season)
        recent_arrival=any(a["org"]==p["org"] and a["date"]>=cutoff for a in p.get("acquisitions",[]))
        listed=p["org"] in roster_sets.get(pid,set())
        p["activeRoster"]=bool(p["org"] and (listed or recent_arrival)
                              and status.get(pid) not in {"retired","free","other_contract","restricted","reported_agreement"})
        proof=evidence.get(pid)
        recent_election=proof and proof[0]>=cutoff and proof[1]=="Declared Free Agency"
        recent_release=proof and proof[0]>=cutoff and proof[1]=="Released" and bios.get(pid,{}).get("active") is True
        p["free"]=bool(p["free"] and (pid in market_free or recent_election or recent_release))
        p["discoverable"]=bool(p["activeRoster"] or p["free"])
        if not p["activeRoster"]:
            p["org"]=None
            p["members"][-1]=None
        p["eligibility"]=("Current organizational roster" if listed else "Confirmed recent acquisition") if p["activeRoster"] else "Recent verified free agency" if p["free"] else "Historical record"
        p["statusChecked"]=snapshot["dates"][-1]
    # The stored 2025 league distributions include players who have since left,
    # while eligibility to use their profile is established from current evidence.
    cache=ROOT/"data/seasonal-2025"
    cache.mkdir(parents=True,exist_ok=True)
    jobs=[(f"{sport}-{side}.json",API+f"stats?stats=season&group={side}&sportIds={sport}&season={season-1}&playerPool=ALL&gameType=R&limit=30000")
          for sport in LEVELS for side in ("hitting","pitching")]
    download_all(cache,jobs)
    restore_season(snapshot,cache)


def mark_absences(snapshot,events):
    # A dated transaction is evidence of a past IL stint, never a diagnosis.
    history={}
    for event in events:
        pid=event.get("person",{}).get("id")
        stamp=event.get("effectiveDate") or event["date"]
        text=event.get("description","").lower()
        if stamp[:4]!=str(snapshot["season"]) or stamp>snapshot["dates"][-1]:
            continue
        if "injured list" in text or "rehab assignment" in text:
            history[pid]=max(stamp,history.get(pid,""))
    for p in snapshot["players"]:
        p.pop("injuryHistory",None)
        if p["id"] in history and p.get("performanceYear")!=snapshot["season"]:
            p["injuryHistory"]=history[p["id"]]


def restore_season(snapshot,cache):
    season=snapshot["season"]
    previous=json.loads((ROOT/"preview/snapshot.js").read_text(encoding="utf8").split("=",1)[1].strip().rstrip(";"))
    old_profiles={(p["id"],"bat" if p["role"]=="Hitter" else "pit"):p for p in previous["players"]}
    rows={}
    clubs={}
    for sport,level in LEVELS.items():
        for side in ("hitting","pitching"):
            data=json.loads((cache/f"{sport}-{side}.json").read_bytes())["stats"][0]
            if len(data["splits"])!=data["totalSplits"]:
                raise ValueError("Incomplete 2025 fallback season")
            for row in data["splits"]:
                key=row["player"]["id"],level,side
                rows[key]=row["stat"]
                team=row.get("team",{}).get("id")
                if str(team) in snapshot["orgs"] and row.get("numTeams",1)==1:
                    clubs[key]=team
    for old in previous["players"]:
        old["stats"]=rows.get((old["id"],old["level"],"hitting" if old["role"]=="Hitter" else "pitching"),{})
        old["performanceYear"]=season-1
    samples=defaultdict(list)
    refs=defaultdict(list)
    for old in previous["players"]:
        refs[old["level"],old["role"]].append(old["values"])
    distributions={k:[sorted(col) for col in zip(*values)] for k,values in refs.items()}
    for (pid,level,side),stats in rows.items():
        bat=side=="hitting"
        n=stats.get("plateAppearances" if bat else "battersFaced",0)
        if n:
            samples[pid,"bat" if bat else "pit"].append((n,level,stats))
    extra=[]
    for p in snapshot["players"]:
        if not p["discoverable"] or (p.get("ranks") and not p.get("provisional")):
            continue
        key=p["id"],"bat" if p["role"]=="Hitter" else "pit"
        if key in old_profiles or not samples[key]:
            continue
        n,level,stats=max(samples[key],key=lambda row:row[0])
        if p.get("performanceYear")==season and n<=p.get("sample",0):
            continue
        bat=key[1]=="bat"
        role="Hitter" if bat else ("Starter" if 2*stats["gamesStarted"]>=stats["gamesPitched"] else "Reliever")
        dist=distributions.get((level,role))
        values=ranks=None
        if n>=25 and dist and (not bat or stats.get("atBats")):
            power=(stats["totalBases"]-stats["hits"])/stats["atBats"] if bat else stats["homeRuns"]/n
            values=[round(v,6) for v in (stats["baseOnBalls"]/n,stats["strikeOuts"]/n,power)]
            ranks=[round(percentile(v,d),5) for v,d in zip(values,dist)]
        old=dict(role=role,level=level,sample=n,stats=stats,values=values,ranks=ranks,
                 provisional=True,performanceYear=season-1)
        old_profiles[key]=old
        extra.append(old)
    custom_percentiles(previous["players"]+extra)
    # Also restore source-cohort ranks on repeat runs of an existing fallback.
    fallback=[p for p in snapshot["players"] if p["discoverable"] and
              (not p.get("ranks") or p.get("performanceYear")==season-1)]
    for p in fallback:
        family="bat" if p["role"]=="Hitter" else "pit"
        old=old_profiles.get((p["id"],family))
        if not old:
            continue
        for key in ("role","level","sample","values","ranks","tracking"):
            p[key]=old.get(key,{} if key=="tracking" else None)
        p["stats"]=rows.get((p["id"],p["level"],"hitting" if family=="bat" else "pitching"),{})
        if old.get("provisional"):
            p["provisional"]=True
        p["fg"]={}
        p["customRanks"]=old.get("customRanks",{})
        p["positions"]={}
        p["performanceYear"]=season-1
        p["fallbackReason"]=f"{season} has fewer than 100 PA or BF, or no recorded line."
    # Keep the performance club separate from current and dated memberships.
    for p in snapshot["players"]:
        p.pop("priorLine",None)
        if not p["discoverable"]:
            continue
        family="bat" if p["role"]=="Hitter" else "pit"
        old=old_profiles.get((p["id"],family))
        if not old:
            continue
        key=p["id"],old["level"],"hitting" if family=="bat" else "pitching"
        stats=rows.get(key,{})
        fields=("plateAppearances","avg","obp","slg","ops","homeRuns","baseOnBalls","strikeOuts") if family=="bat" else ("battersFaced","inningsPitched","era","whip","strikeOuts","baseOnBalls","homeRuns")
        p["priorLine"]=dict(year=season-1,level=old["level"],org=clubs.get(key,old.get("org")),
                            stats={field:stats[field] for field in fields if field in stats})
    snapshot["eligibilityCoverage"]={"checked":snapshot["dates"][-1],
        "fallback":sum(p.get("performanceYear")==season-1 and p["discoverable"] for p in snapshot["players"]),
        "active":sum(p["activeRoster"] for p in snapshot["players"]),
        "available":len({p["id"] for p in snapshot["players"] if p["free"]})}


def transaction_history(snapshot,events,parents,winter_teams=()):
    stamp=snapshot["dates"][-1]
    baseline=snapshot["dates"][0]
    cutoff=(date.fromisoformat(stamp)-timedelta(days=90)).isoformat()
    orgs={int(org) for org in snapshot["orgs"]}
    changes=[]
    transactions=[]
    baseline_roster={p["id"]:p["members"][0] for p in snapshot["players"] if p["members"][0]}
    established=set()
    inferred=set()
    acquisition_types={"Signed as Free Agent","Trade","Claimed Off Waivers","Rule 5 Draft Minors","Rule 5 Draft","Contract Purchased"}
    move_types=acquisition_types|{"Assigned","Selected","Returned","Loan","Recalled","Outrighted"}
    for event in sorted(events,key=lambda e:(e.get("effectiveDate",e["date"]),e["id"])):
        when=event.get("effectiveDate",event["date"])
        if when>stamp or not event.get("person"):
            continue
        pid=event["person"]["id"]
        kind=event["typeDesc"]
        to_id=event.get("toTeam",{}).get("id")
        from_id=event.get("fromTeam",{}).get("id")
        destination=parents.get(to_id)
        source=parents.get(from_id)
        affiliated=destination or source
        foreign_signing=kind=="Signed as Free Agent" and not destination and to_id not in winter_teams
        if when<=baseline:
            if (kind in {"Declared Free Agency","Released","Retired"} and affiliated) or foreign_signing:
                baseline_roster.pop(pid,None);established.add(pid)
            elif kind in move_types and destination:
                baseline_roster[pid]=destination;established.add(pid)
        elif pid not in established and pid not in inferred:
            # fullRoster can retain a current affiliation even for an older date.
            # Use the source of the first later move where possible. A first
            # observed signing without a source cannot establish earlier rights.
            if source:
                baseline_roster[pid]=source;inferred.add(pid)
            elif kind in acquisition_types:
                baseline_roster.pop(pid,None);inferred.add(pid)
        if when>baseline and (affiliated or foreign_signing):
            if kind in {"Declared Free Agency","Released","Retired"}:
                changes.append([when,event["id"],pid,None])
            elif foreign_signing:
                changes.append([when,event["id"],pid,None])
            elif kind in move_types and destination:
                changes.append([when,event["id"],pid,destination])
        if when<cutoff or not affiliated:
            continue
        arrival=kind in acquisition_types and bool(destination) and (kind=="Signed as Free Agent" or source!=destination)
        # MLB assigns the same event ID to every player in a package.
        row_id=event["id"]*10_000_000+pid
        transactions.append(dict(id=row_id,playerId=pid,name=event["person"].get("fullName","Player "+str(pid)),
            date=when,type=kind,fromOrg=source,toOrg=destination,arrival=arrival,
            majorLeague=to_id in orgs or from_id in orgs,
            description=event.get("description",kind),
            source="https://www.mlb.com/transactions/"+when.replace("-","/")))
    snapshot["transactions"]=transactions
    snapshot["transactionBaseline"]={str(pid):org for pid,org in baseline_roster.items()}
    snapshot["membershipEvents"]=changes
    snapshot["transactionCoverage"]={"asOf":stamp,"from":cutoff,"baselineDate":baseline,
        "performanceThrough":f"{snapshot['season']}-09-27","count":len(transactions)}
