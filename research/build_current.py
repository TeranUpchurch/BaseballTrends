"""Compile 2026 stats, dated organizational rosters and the verified MLB market."""
import argparse
import csv
import html
import json
import math
import re
import sqlite3
import unicodedata
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path

from build_preview import collect, tracked_profiles, percentile, read, LEVELS
from fetch_current import AS_OF, MARKET_SOURCE, PIPELINE
from triple_a import aggregate

DATES = ["2026-09-27", AS_OF]


def norm(s):
    return "".join(c.lower() for c in unicodedata.normalize("NFKD", s) if c.isalnum())


def csv_rows(cache, name):
    with (cache / name).open(encoding="utf-8-sig", newline="") as stream:
        yield from csv.DictReader(stream)


def market_names(cache):
    # MLB lists each player on a separate rendered line, followed by a deal annotation.
    story = (cache/"market.html").read_text(encoding="utf-8")
    blocks = re.findall(r'<div class="[^"]*story-part markdown[^"]*"[^>]*>(.*?)</div></div>', story, re.S)
    names = set()
    for block in blocks:
        text = html.unescape(re.sub("<[^>]+>", "", re.sub(r"<br\s*/?>|</p>", "\n", block)))
        for line in text.splitlines():
            row = re.fullmatch(r"(?:LHP |RHP )?([^()]+?)\s*\(\d+(?: years old)?,\s*[-.\d]+(?: WAR)?\)\s*\^?", line.strip())
            if row:
                names.add(norm(row[1]))
    if len(names) < 30:
        raise ValueError("Check MLB free-agent class format before refreshing")
    return names


def dated_members(cache, orgs):
    dates = {}
    for stamp in DATES:
        by_player = defaultdict(set)
        for org in orgs:
            for r in read(cache, f"roster-{stamp}-{org}.json", "roster"):
                by_player[r["person"]["id"]].add(org)
        dates[stamp] = {pid: next(iter(teams)) for pid,teams in by_player.items() if len(teams)==1}
    return dates


def profile_build(cache):
    snapshot = collect(cache, historical_elections=False)
    tracked_profiles(cache, snapshot)
    orgs, players = snapshot["orgs"], snapshot["players"]
    members = dated_members(cache, orgs)
    info, fielding, season_rows = {}, defaultdict(dict), {}
    for sport, level in LEVELS.items():
        for x in read(cache, f"{sport}-bio.json", "people"):
            info.setdefault(x["id"], x)
        for suffix in ("stats", "pitching", "field"):
            g = read(cache, f"{sport}-{suffix}.json", "stats")[0]
            if g["totalSplits"] != len(g["splits"]):
                raise ValueError("Incomplete season standings: "+level+" "+suffix)
            for r in g["splits"]:
                key = r["player"]["id"], level
                if suffix == "field":
                    pos = r["position"]["abbreviation"]
                    if pos in {"P","C","1B","2B","3B","SS","LF","CF","RF"}:
                        fielding[key][pos] = max(fielding[key].get(pos,0), r["stat"]["gamesPlayed"])
                else:
                    season_rows[key+(suffix,)] = r["stat"]
    for stamp in DATES:
        for org in orgs:
            for row in read(cache,f"roster-{stamp}-{org}.json","roster"):
                info.setdefault(row["person"]["id"],{**row["person"], "primaryPosition":row["position"]})
    market = market_names(cache)
    by_name = defaultdict(set)
    for pid,b in info.items():
        by_name[norm(b["fullName"])].add(pid)
    # Club full-roster responses sometimes retain former players. Reconcile dated
    # domestic exits and acquisitions before using those lists as current membership.
    parent = {t["id"]:t.get("parentOrgId",t["id"]) for sport in LEVELS for t in read(cache,f"{sport}-teams.json","teams")}
    moves = defaultdict(list)
    for t in read(cache,"transactions.json","transactions"):
        if t.get("person") and t.get("effectiveDate",t["date"]) <= AS_OF:
            moves[t["person"]["id"]].append(t)
    def ordered(events):
        return sorted(events,key=lambda t:(t.get("effectiveDate",t["date"]),t["id"]))
    exit_types = {"Declared Free Agency","Released","Retired"}
    enter_types = {"Signed as Free Agent","Trade","Claimed Off Waivers","Selected","Contract Purchased","Rule 5 Draft Minors","Assigned","Loan","Returned"}
    last_action = {}
    for pid, events in moves.items():
        for t in ordered(events):
            action = t["typeDesc"]
            dest = parent.get(t.get("toTeam",{}).get("id"))
            if action in exit_types:
                members[AS_OF].pop(pid,None)
                last_action[pid]=action
            elif action in enter_types and dest:
                members[AS_OF][pid]=dest
                last_action[pid]=action
    tracker_html=(cache/"market-crosscheck.html").read_text(encoding="utf-8")
    payload=json.loads(re.search(r'<script id="__NEXT_DATA__" type="application/json">(.*?)</script>',tracker_html,re.S)[1])
    queries=payload["props"]["pageProps"]["dehydratedState"]["queries"]
    tracker=next(q["state"]["data"] for q in queries if q["queryKey"][0]=="roster-resource/free-agent-tracker/data")
    fg_ids={str(r["playerid"]):r["xMLBAMID"] for side in ("pit","bat") for r in read(cache,f"fg-{side}.json","data") if r.get("xMLBAMID")}
    free=set()
    tracked_names = set()
    for r in tracker:
        name=norm(r["playerName"])
        tracked_names.add(name)
        if name not in market or r["free_agent_status"]!="IS_FA" or r["team_new"] or r["ContractType"] or r["qo_accepted"]:
            continue
        ids=by_name[name]
        pid=fg_ids.get(str(r["playerId"])) or (next(iter(ids)) if len(ids)==1 else None)
        if pid and last_action.get(pid) not in enter_types|{"Retired"}:
            members[AS_OF].pop(pid,None)
            free.add(pid)
    # Some MLB class members are outside RosterResource's list. Require a
    # documented election or release for those names.
    for name in market - tracked_names:
        ids=by_name[name]
        if len(ids)==1:
            pid=next(iter(ids))
            if last_action.get(pid) in {"Declared Free Agency","Released"} and pid not in members[AS_OF]:
                free.add(pid)
    pipeline = {}
    for org,slug in PIPELINE.items():
        page = html.unescape((cache/f"{slug}-prospects.html").read_text(encoding="utf-8"))
        records = re.findall(r'RankedPlayerEntity","rank":(\d+),"playerEntity":.{0,1600}?"player":\{"__ref":"Person:(\d+)"',page)
        if len(records)!=30 or len({pid for _,pid in records})!=30:
            raise ValueError(f"Check pipeline rankings for {slug}: {len(records)} records")
        for rank,pid in records:
            pipeline[int(pid)] = [org,int(rank)]
    stats_by_id = defaultdict(list)
    for p in players:
        stats_by_id[p["id"]].append(p)
    # Search also covers rostered players and confirmed market names below the sample minimum.
    for pid in set.union(free, *(set(m) for m in members.values())) - set(stats_by_id):
        b = info.get(pid)
        if b:
            keys = [(pid,l,k) for l in LEVELS.values() for k in ("stats","pitching") if (pid,l,k) in season_rows]
            level = keys[0][1] if keys else "Unrated"
            pitcher = b.get("primaryPosition",{}).get("code")=="1"
            s = season_rows.get((pid,level,"pitching" if pitcher else "stats"),{})
            role = "Hitter" if not pitcher else ("Starter" if s.get("gamesStarted",0)>0 and 2*s["gamesStarted"]>=s.get("gamesPitched",1) else "Reliever")
            players.append(dict(id=pid,name=b["fullName"],role=role,level=level,sample=s.get("battersFaced" if pitcher else "plateAppearances",0)))
    batted, pitched, coverage = aggregate(cache, json.loads((cache/"schedule.json").read_bytes()))
    quality = {int(r["player_id"]):r for r in csv_rows(cache,"quality.csv")}
    speeds = {int(r["player_id"]):r for r in csv_rows(cache,"speed.csv")}
    fg = {}
    for side in ("bat","pit"):
        fg[side] = {r["xMLBAMID"]:r for r in read(cache,f"fg-{side}.json","data")}
    groups = defaultdict(list)
    def add(p,key,vals):
        if p.get("ranks") and all(v is not None and v!="" and math.isfinite(float(v)) for v in vals):
            groups[key,p["level"],p["role"]].append((p,[float(v) for v in vals]))
    for p in players:
        pid,level = p["id"],p["level"]
        b = info.get(pid,{})
        bat = p["role"]=="Hitter"
        s = season_rows.get((pid,level,"stats" if bat else "pitching"),{})
        p.pop("elected",None)
        p["members"] = [members[stamp].get(pid) for stamp in DATES]
        p["org"] = p["members"][-1]
        p["free"] = pid in free
        if pid in pipeline:
            p["prospect"] = pipeline[pid]
        if p["free"]:
            events = [t for t in moves[pid] if t["typeDesc"] in {"Declared Free Agency","Released"}]
            if events:
                event = max(events,key=lambda t:(t.get("effectiveDate",t["date"]),t["id"]))
                p["marketEvent"] = [event.get("effectiveDate",event["date"]),event["typeDesc"]]
        dob = b.get("birthDate")
        born = date.fromisoformat(dob) if dob else None
        stamp = date.fromisoformat(AS_OF)
        age = stamp.year-born.year-((stamp.month,stamp.day)<(born.month,born.day)) if born else None
        p["bio"] = dict(age=age,height=b.get("height"),weight=b.get("weight"),position=b.get("primaryPosition",{}).get("abbreviation"),bats=b.get("batSide",{}).get("code"),throws=b.get("pitchHand",{}).get("code"))
        positions = fielding[pid,level]
        p["positions"] = positions
        raw_keys = ("gamesPlayed","plateAppearances","atBats","hits","doubles","triples","homeRuns","rbi","baseOnBalls","strikeOuts","stolenBases","caughtStealing","avg","obp","slg","ops") if bat else ("gamesPitched","gamesStarted","inningsPitched","battersFaced","strikeOuts","baseOnBalls","homeRuns","era","whip","strikePercentage","saves","holds")
        p["stats"] = {k:s[k] for k in raw_keys if k in s}
        if not p.get("ranks"):
            continue
        if bat:
            add(p,"production",[s.get("avg"),s.get("obp"),s.get("slg")])
            add(p,"baserunning",[s.get("stolenBases",0)/p["sample"],(s.get("stolenBases",0)+s.get("caughtStealing",0))/p["sample"]])
            if positions:
                add(p,"versatility",[sum(n>=5 for pos,n in positions.items() if pos!="P")])
        else:
            add(p,"runprevention",[s.get("era"),s.get("whip"),s.get("strikePercentage")])
        if level=="MLB":
            f = fg["bat" if bat else "pit"].get(pid,{})
            # Keep published numeric baseball measures while omitting provider
            # identifiers, flags, duplicate season metadata and monetary estimates.
            metadata = {"xMLBAMID","Season","Age","AgeR","SeasonMin","SeasonMax","WAROld",
                        "Dollars","Q","TG","TPA","TIP","position","positionDB","teamid",
                        "playerTeamId","playerid","Pos"}
            p["fg"] = {k:round(v,6) for k,v in f.items() if k not in metadata
                       and type(v) in (int,float) and math.isfinite(v)}
            if bat:
                add(p,"value",[f.get(k) for k in ("wRC+","wOBA","BABIP")])
                if pid in speeds: add(p,"speed",[speeds[pid]["sprint_speed"]])
                q = quality.get(pid,{})
                if all(q.get(k) for k in ("exit_velocity_avg","hard_hit_percent","barrel_batted_rate")):
                    add(p,"quality",[q["exit_velocity_avg"],float(q["hard_hit_percent"])/100,float(q["barrel_batted_rate"])/100])
                add(p,"expected",[q.get(k) for k in ("xba","xslg","xwoba")])
                add(p,"batpath",[f.get(k) for k in ("AvgBatSpeed","SwingLength","AttackAngle")])
                add(p,"spray",[f.get(k) for k in ("Pull%","Cent%","Oppo%")])
            else:
                add(p,"value",[f.get(k) for k in ("FIP","xFIP","SIERA")])
                add(p,"stuff",[f.get(k) for k in ("sp_stuff","sp_location","sp_pitching")])
        if level=="AAA" and bat:
            a = batted[pid]
            if min(a["outside"],a["swings"],a["located"]) >= 50:
                add(p,"tracked",[a["chase"]/a["outside"],a["contact"]/a["swings"],a["pulledAir"]/a["located"]])
            if min(a["measured"],a["classified"])>=50:
                add(p,"quality",[a["ev"]/a["measured"],a["hard"]/a["measured"],a["barrel"]/a["classified"]])
        if level=="AAA" and not bat:
            for pitch in ("FF","SI","FC","SL","ST","CU","KC","CH","FS","SV"):
                a = pitched.get((pid,pitch))
                if a and a["n"]>=50:
                    add(p,pitch,[a["velocity"]/a["n"],a["vertical"]/a["n"],abs(a["horizontal"])/a["n"]])
                if a and min(a["release_extension_n"],a["release_spin_rate_n"])>=50:
                    add(p,"release_"+pitch,[a[k]/a[k+"_n"] for k in ("release_extension","release_spin_rate")])
    for (key,_,_), entries in groups.items():
        dist = [sorted(col) for col in zip(*(v for _,v in entries))]
        for p,vals in entries:
            p.setdefault("tracking",{})[key] = {"values":[round(v,5) for v in vals],"ranks":[round(percentile(v,d),4) for v,d in zip(vals,dist)]}
    snapshot.update(dates=DATES,season=2026,coverage=coverage,marketSource=MARKET_SOURCE)
    return snapshot


def write_snapshot(cache, snapshot):
    dest = Path(__file__).resolve().parents[1]/"preview"/"current.js"
    data = json.dumps(snapshot,separators=(",",":"))
    tmp = dest.with_suffix(".part")
    tmp.write_text("window.currentFit="+data+";\n",encoding="utf-8")
    db_path = dest.parents[1]/"data"/"fit.sqlite3"
    db_path.parent.mkdir(exist_ok=True)
    with sqlite3.connect(db_path) as db:
        db.executescript("""CREATE TABLE IF NOT EXISTS profiles (id INTEGER,role TEXT,data TEXT,PRIMARY KEY(id,role));
            CREATE TABLE IF NOT EXISTS rosters (as_of TEXT,org INTEGER,player INTEGER,PRIMARY KEY(as_of,player));
            CREATE INDEX IF NOT EXISTS by_org ON rosters(as_of,org);
            CREATE TABLE IF NOT EXISTS available (as_of TEXT,player INTEGER,PRIMARY KEY(as_of,player));""")
        with db:
            for table in ("profiles","rosters","available"):
                db.execute("DELETE FROM "+table)
            for p in snapshot["players"]:
                db.execute("INSERT INTO profiles VALUES(?,?,?)",(p["id"],p["role"],json.dumps(p)))
                for stamp,org in zip(snapshot["dates"],p["members"]):
                    if org: db.execute("INSERT OR IGNORE INTO rosters VALUES(?,?,?)",(stamp,org,p["id"]))
                if p["free"]: db.execute("INSERT OR IGNORE INTO available VALUES(?,?)",(snapshot["dates"][-1],p["id"]))
            db.execute("CREATE TABLE IF NOT EXISTS refresh_meta (key TEXT PRIMARY KEY,value TEXT)")
            db.execute("INSERT OR REPLACE INTO refresh_meta VALUES('refresh',?)",(json.dumps(snapshot.get("refresh",{})),))
            db.execute("CREATE TABLE IF NOT EXISTS acquisitions (player INTEGER,org INTEGER,date TEXT,type TEXT,PRIMARY KEY(player,org,date,type))")
            db.execute("DELETE FROM acquisitions")
            for p in snapshot["players"]:
                for event in p.get("acquisitions",[]):
                    db.execute("INSERT OR IGNORE INTO acquisitions VALUES(?,?,?,?)",(p["id"],event["org"],event["date"],event["type"]))
            db.execute("CREATE TABLE IF NOT EXISTS international_profiles (id TEXT,role TEXT,data TEXT,PRIMARY KEY(id,role))")
            db.execute("DELETE FROM international_profiles")
            db.executemany("INSERT INTO international_profiles VALUES(?,?,?)",[(p["id"],p["role"],json.dumps(p)) for p in snapshot.get("internationalPlayers",[])])
            db.execute("CREATE TABLE IF NOT EXISTS transactions (id INTEGER PRIMARY KEY,date TEXT,player INTEGER,data TEXT)")
            db.execute("CREATE INDEX IF NOT EXISTS transactions_date ON transactions(date)")
            db.execute("DELETE FROM transactions")
            db.executemany("INSERT INTO transactions VALUES(?,?,?,?)",[(t["id"],t["date"],t["playerId"],json.dumps(t)) for t in snapshot.get("transactions",[])])
    tmp.replace(dest)
    status_path=dest.parent/"refresh.json"
    status_tmp=status_path.with_suffix(".part")
    status_tmp.write_text(json.dumps(snapshot.get("refresh",{})),encoding="utf8")
    status_tmp.replace(status_path)


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache",type=Path)
    args=parser.parse_args()
    result=profile_build(args.cache)
    write_snapshot(args.cache,result)
    print(result["coverage"],len(result["players"]),"role profiles")
