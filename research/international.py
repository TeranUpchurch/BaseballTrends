"""Build league-relative profiles with independently checked roster eligibility."""
import html
import json
import math
import re
import shutil
import string
import unicodedata
import zipfile
import xml.etree.ElementTree as ET
from collections import defaultdict
from pathlib import Path

from build_preview import percentile
from explorer_data import custom_percentiles

NPB_TEAMS={"h":"Fukuoka SoftBank Hawks","l":"Saitama Seibu Lions","f":"Hokkaido Nippon-Ham Fighters",
    "b":"ORIX Buffaloes","m":"Chiba Lotte Marines","e":"Tohoku Rakuten Golden Eagles",
    "t":"Hanshin Tigers","g":"Yomiuri Giants","db":"YOKOHAMA DeNA BAYSTARS",
    "c":"Hiroshima Toyo Carp","s":"Tokyo Yakult Swallows","d":"Chunichi Dragons"}
NPB_JAPANESE=dict(zip(["福岡ソフトバンクホークス","埼玉西武ライオンズ","北海道日本ハムファイターズ","オリックス・バファローズ","千葉ロッテマリーンズ","東北楽天ゴールデンイーグルス","阪神タイガース","読売ジャイアンツ","横浜DeNAベイスターズ","広島東洋カープ","東京ヤクルトスワローズ","中日ドラゴンズ"],NPB_TEAMS.values()))
KBO_TEAMS={"삼성":"Lions (KBO)","KT":"Wiz (KBO)","KIA":"Tigers (KBO)","LG":"Twins (KBO)",
    "두산":"Bears (KBO)","SSG":"Landers (KBO)","롯데":"Giants (KBO)","NC":"Dinos (KBO)",
    "한화":"Eagles (KBO)","키움":"Heroes (KBO)"}


def plain(value):
    return " ".join(html.unescape(re.sub(r"<[^>]*>","",value)).split())


# Reviewed leaderboard IDs -> official NPB index IDs. A match identifies the
# person only. Always recheck the active index, reserve list and transactions.
NPB_LINKS = {
    "npb:27459": ("Yoshi Tsutsugo", "41945131"),
    "npb:sa3063594": ("Yuudai Yamamoto", "23125136"),
    "npb:sa3076179": ("Shohta Masui", "01805152"),
    "npb:sa3063705": ("Taiki Hamada", "91495138"),
    "npb:14416": ("Yunior Marte", "13015150"),
}


# Verified against 2025 games and PA/BF on official NPB career pages.
# These players can leave the active index during offseason roster changes.
NPB_HISTORICAL = {
    "npb:sa3063129": ("Takumi Kitamura", "21525136"),
    "npb:sa3063141": ("Kengo Ohta", "81385130"),
    "npb:sa3063495": ("Louis Okoye", "01505132"),
    "npb:sa3063526": ("Takuya Kai", "91595133"),
    "npb:sa3063590": ("Hiroki Minei", "71475139"),
    "npb:sa828281": ("Ramon Hernandez", "63765150"),
    "npb:sa3063000": ("Ichiro Tamura", "01205134"),
    "npb:sa3063892": ("Tomotaka Matsui", "13115155"),
    "npb:sa916727": ("Johan Dominguez", "33735150"),
}


def npb_identity(player, identities, by_id, reserved=None):
    historical = NPB_HISTORICAL.get(player["id"])
    if historical:
        expected, pid = historical
        if expected != player["name"]:
            return None
        if pid in by_id:
            return by_id[pid]
        if reserved and pid in reserved:
            return dict(id=pid, name=expected)
        return None
    link = NPB_LINKS.get(player["id"])
    if link:
        expected, pid = link
        return by_id.get(pid) if player["name"] == expected else None
    group = identities.get(name_key(player["name"]), {})
    return next(iter(group.values())) if len(group) == 1 else None


def age_matches(player, domestic):
    """Stats use season age. Never compare a fallback year directly to today's age."""
    age = player["bio"].get("age")
    birth = domestic["bio"].get("birthDate")
    if not age:
        return None
    if birth:
        return player["performanceYear"] - int(birth[:4]) - age in (0, 1)
    return None


def domestic_overlap(player, domestic):
    """Compare both ages in the performance season, tolerating birthday offsets."""
    return age_matches(player, domestic) is not False


def name_key(value):
    value=unicodedata.normalize("NFKD",value).lower()
    value="".join(c for c in value if not unicodedata.combining(c))
    words=re.findall(r"[a-z]+",value)
    return " ".join(sorted(re.sub(r"oh$","o",w) for w in words))


def table_rows(source):
    for row in re.findall(r"<tr\b[^>]*>(.*?)</tr>",source,re.S):
        yield row,[plain(cell) for cell in re.findall(r"<t[dh]\b[^>]*>(.*?)</t[dh]>",row,re.S)]


def leaderboard(path):
    match=re.search(r'<script id="__NEXT_DATA__" type="application/json">(.*?)</script>',path.read_text(encoding="utf8"),re.S)
    if not match:
        raise ValueError(f"Leaderboard format changed in {path.name}")
    queries=json.loads(match[1])["props"]["pageProps"]["dehydratedState"]["queries"]
    rows=next(q["state"]["data"] for q in queries if q["queryKey"][0].endswith("/data"))
    if len(rows)<100:
        raise ValueError(f"Incomplete international leaderboard {path.name}")
    return rows


def source_jobs(season):
    for league in ("npb","kbo"):
        for year in (season-1,season):
            for side in ("bat","pit"):
                yield f"{league}-{year}-{side}.html",f"https://www.fangraphs.com/leaders/international/{league}?stats={side}&seasonstart={year}&seasonend={year}&qual=0"
    for code in NPB_TEAMS:
        yield f"npb-reserved-{code}.html",f"https://npb.jp/announcement/{season}/reserved_{code}.html"
    for c in string.ascii_lowercase:
        yield f"npb-index-{c}.html",f"https://npb.jp/bis/eng/players/active/index_{c}.html"
    for name,slug in (("fa","fa_filed"),("released","pn_released"),("retired","pn_retired")):
        yield f"npb-{name}.html",f"https://npb.jp/announcement/{season}/{slug}.html"
    yield "kbo-fa-tracker.html",f"https://kbo-dashboard.co.kr/players/fa-{season+1}/"
    # This official publication identifies the source workbook. Updating the
    # performance season requires selecting that season's new reserve notice.
    yield "kbo-reserved-notice.html","https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=12258"


def npb_status(stage,season,stamp):
    identity=defaultdict(dict)
    for path in stage.glob("npb-index-?.html"):
        for pid,body in re.findall(r'href="/bis/eng/players/(\d+).html"[^>]*>(.*?)</a>',path.read_text(encoding="utf8"),re.S):
            fields={key:plain(value) for key,value in re.findall(r'<dd class="(\w+)">(.*?)</dd>',body,re.S)}
            if fields.get("name"):
                identity[name_key(fields["name"])][pid]=dict(id=pid,name=fields["name"],team=fields.get("team"),position=fields.get("pos"))
    reserved={}
    for code,team in NPB_TEAMS.items():
        path=stage/f"npb-reserved-{code}.html"
        ids=re.findall(r'/bis/(?:eng/)?players/(\d+).html',path.read_text(encoding="utf8"))
        if len(ids)<35:
            raise ValueError(f"Incomplete NPB reserved roster {code}")
        for pid in ids:
            reserved[pid]=(team,f"https://npb.jp/announcement/{season}/reserved_{code}.html")
    retired=set(re.findall(r'/players/(\d+).html',(stage/"npb-retired.html").read_text(encoding="utf8")))
    free={}
    released=set()
    for row,cells in table_rows((stage/"npb-released.html").read_text(encoding="utf8")):
        pid=re.search(r'/players/(\d+).html',row)
        when=re.search(r"(\d{4})/(\d{1,2})/(\d{1,2})",cells[0] if cells else "")
        if pid and when:
            stamp_event="%04d-%02d-%02d"%tuple(map(int,when.groups()))
            if f"{season}-10-01"<=stamp_event<=stamp:
                released.add(pid[1])
    source=(stage/"npb-fa.html").read_text(encoding="utf8")
    tables=re.findall(r'<table\b[^>]*>.*?</table>',source,re.S)
    # Only overseas rights qualify for the MLB international market.
    for index,table in enumerate(tables):
        for row,cells in table_rows(table):
            match=re.search(r'/players/(\d+).html',row)
            if not match or len(cells)<7:
                continue
            pid=match[1]
            if cells[5] and cells[6]:
                free.pop(pid,None)
                released.discard(pid)
                reserved[pid]=(NPB_JAPANESE.get(cells[6],cells[6]),f"https://npb.jp/announcement/{season}/fa_filed.html")
            elif index==1:
                free[pid]=dict(date=None,type="NPB overseas free agency",source=f"https://npb.jp/announcement/{season}/fa_filed.html")
    for pid in released:
        reserved.pop(pid,None)
    return identity,reserved,free,retired


def kbo_destination(text):
    # Transfer rows put an arrow before the buyer and the former team in parentheses.
    label=text.lstrip("→ \t\xa0")
    return next((team for code,team in KBO_TEAMS.items() if label.startswith(code)),None)


def kbo_status(stage,season):
    ns={"s":"http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
    reserved=defaultdict(list)
    with zipfile.ZipFile(stage/"kbo-reserved.xlsx") as archive:
        strings=["".join(e.itertext()) for e in ET.fromstring(archive.read("xl/sharedStrings.xml"))]
        for name in archive.namelist():
            if not re.fullmatch(r"xl/worksheets/sheet\d+.xml",name):
                continue
            team=None
            positions={}
            for row in ET.fromstring(archive.read(name)).findall("s:sheetData/s:row",ns):
                cells={re.sub(r"\d","",c.attrib["r"]):strings[int(c.find("s:v",ns).text)] for c in row
                       if c.get("t")=="s" and c.find("s:v",ns) is not None}
                title=cells.get("C","").split(" ")[0]
                if title in KBO_TEAMS:
                    team=KBO_TEAMS[title]
                    positions.clear()
                    continue
                if team:
                    for label,col in (("A","B"),("D","E")):
                        if label in cells:
                            positions[col]=cells[label].strip()
                        if cells.get(col) and cells[col] not in {"성명","위치","비고"}:
                            reserved[cells[col].strip(),team].append(positions.get(col))
    if len(reserved)<500:
        raise ValueError("Incomplete KBO reserve list")
    pending,signed={},{}
    for row,cells in table_rows((stage/"kbo-fa-tracker.html").read_text(encoding="utf8")):
        name=re.search(r'<b>([^<]+)</b><small>([^<]+)</small>',row)
        if not name or len(cells)<5 or name[2] not in KBO_TEAMS:
            continue
        key=name[1],KBO_TEAMS[name[2]]
        if "pl-pending" in row:
            pending[key]=dict(date=None,type="KBO approved free agency",source=f"https://kbo-dashboard.co.kr/players/fa-{season+1}/")
        else:
            signed[key]=kbo_destination(cells[3])
    if len(pending)+len(signed)<15:
        raise ValueError("KBO market tracker format changed")
    return reserved,pending,signed


def kbo_position(row):
    """Match the broad position sections in the KBO reserve workbook."""
    match=re.search(r'position=([^">]+)',row.get("Name",""))
    pos=match[1] if match else None
    if pos in {"P","SP","RP"}:
        return "투수"
    if pos in {"OF","LF","CF","RF"}:
        return "외야수"
    if pos in {"IF","1B","2B","3B","SS"}:
        return "내야수"
    if pos=="C":
        return "포수"
    return None


def kbo_evidence(key, uid, identities, roster, pending, signed):
    """Avoid awarding one name-only transaction to multiple people."""
    people=identities.get(key,{})
    if not key[0] or uid not in people:
        return None
    if key in pending or key in signed:
        if len(people)!=1 or (key in pending and key in signed):
            return None
        if key in pending:
            return "pending"
        return "signed" if signed[key] else None
    slots=roster.get(key,[])
    if len(slots)>=len(people):
        return "reserved"
    # One spot can distinguish an outfielder from an infielder, but not
    # two outfielders. An unknown position could belong to either group.
    position=people[uid]
    if position and None not in people.values() and slots.count(position)>=list(people.values()).count(position):
        return "reserved"
    return None


# The KBO approval notice and the market tracker answer different questions.
# Verify the season and expected count before changing this annual source.
KBO_APPROVAL_URL = "https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=12243"


def parse_approvals(document, season, expected):
    records = {}
    team = None
    rows = ET.fromstring(document).findall(".//{*}tr")
    for row in rows:
        cells = ["".join(node.text or "" for node in cell.findall(".//{*}t")).strip()
                 for cell in row.findall("{*}tc")]
        if len(cells)==1 and f"{season}년 FA 승인 선수 명단" in cells[0]:
            team = ""
            continue
        if team is None or len(cells)!=8 or not cells[1] or cells[1]=="선수명":
            continue
        if cells[0]:
            team = KBO_TEAMS[cells[0].split()[0]]
        key = cells[1], team
        if not team or key in records or not re.match(r"^\d{4}\.",cells[3]):
            raise ValueError("Ambiguous KBO approval")
        records[key] = (int(cells[3][:4]), cells[2]=="투수")
    if len(records)!=expected:
        raise ValueError("Check KBO approval season and row count")
    return records


def approvals(cache, season, download):
    if season!=2027:
        raise ValueError("Review the new season's official KBO approval list")
    page = f"kbo-approval-{season}.html"
    filename = f"kbo-approval-{season}.docx"
    download(cache, [(page, KBO_APPROVAL_URL)])
    links = re.findall(r"""href=['"](/Common/FileDownload\.ashx\?file=[^'"]+\.docx)['"]>별첨""",
                       (cache/page).read_text(encoding="utf8"))
    if len(links)!=1:
        raise ValueError("Check KBO approval attachment")
    download(cache, [(filename, "https://www.koreabaseball.com"+html.unescape(links[0]))])
    with zipfile.ZipFile(cache/filename) as z:
        return parse_approvals(z.read("word/document.xml"), season, 22)


def approval_matches(record, player):
    age = player["bio"].get("age")
    return bool(record and age is not None and player["performanceYear"]-record[0]-age in (0,1)
                and record[1]==(player["role"]!="Hitter"))


def compile_players(stage,snapshot,stamp,*,transitions=None,approved=None):
    season=snapshot["season"]
    identities,npb_roster,npb_free,npb_retired=npb_status(stage,season,stamp)
    by_id={pid:m for group in identities.values() for pid,m in group.items()}
    kbo_roster,kbo_free,kbo_signed=kbo_status(stage,season)
    if approved is not None and (set(kbo_free)&set(kbo_signed) or set(approved)!=set(kbo_free)|set(kbo_signed)):
        raise ValueError("KBO tracker differs from the approved market")
    candidates={}
    kbo_ids=defaultdict(dict)
    all_profiles=[]
    for league in ("npb","kbo"):
        for year in (season,season-1):
            for side in ("bat","pit"):
                rows=leaderboard(stage/f"{league}-{year}-{side}.html")
                if any(r.get("Season")!=year for r in rows):
                    raise ValueError(f"International source season mismatch: {league} {side} {year}")
                for r in rows:
                    # Even unranked players can share a ranked player's name.
                    if league=="kbo":
                        identity=(r.get("KName"),r["Team"])
                        kbo_ids[identity].setdefault(str(r["UPID"]),"투수" if side=="pit" else kbo_position(r))
                    sample=r.get("PA" if side=="bat" else "TBF",0)
                    if sample<100:
                        continue
                    role="Hitter" if side=="bat" else "Starter" if r["GS"]*2>=r["G"] else "Reliever"
                    values=[r["BB"]/sample,r["SO"]/sample,r["ISO"] if side=="bat" else r["HR"]/sample]
                    key=league,str(r["UPID"]),side
                    profile=dict(id=f"{league}:{r['UPID']}",name=r["PlayerName"].strip(),role=role,level=league.upper(),
                        international=True,performanceYear=year,sample=sample,values=values,tracking={},fg={k:v for k,v in r.items()
                        if type(v) in (int,float) and math.isfinite(v) and k not in {"Season","Age","teamid"}},
                        stats={},positions={},bio=dict(age=r.get("Age"),ageSeason=year,position="P" if side=="pit" else None),
                        org=None,members=[None]*len(snapshot["dates"]),free=False,salary=[],acquisitions=[],
                        internationalTeam=r["Team"],nativeName=r.get("KName") or r.get("JName"),
                        statSource=f"https://www.fangraphs.com/leaders/international/{league}?stats={side}&seasonstart={year}&seasonend={year}&qual=0")
                    position=re.search(r'position=([^">]+)',r["Name"])
                    if side=="bat" and position:
                        profile["bio"]["position"]=html.unescape(position[1])
                    maps={"G":"gamesPlayed","PA":"plateAppearances","AB":"atBats","H":"hits","2B":"doubles","3B":"triples","HR":"homeRuns","BB":"baseOnBalls","SO":"strikeOuts","SB":"stolenBases","CS":"caughtStealing","AVG":"avg","OBP":"obp","SLG":"slg","OPS":"ops"} if side=="bat" else {"G":"gamesPitched","GS":"gamesStarted","IP":"inningsPitched","TBF":"battersFaced","SO":"strikeOuts","BB":"baseOnBalls","HR":"homeRuns","ERA":"era","WHIP":"whip"}
                    profile["stats"]={target:r[source] for source,target in maps.items() if source in r}
                    if side=="bat":
                        profile["tracking"]["production"]={"values":[r[k] for k in ("AVG","OBP","SLG")]}
                        profile["tracking"]["value"]={"values":[r[k] for k in ("wRC+","wOBA","BABIP")]}
                        profile["tracking"]["baserunning"]={"values":[r["SB"]/sample,(r["SB"]+r["CS"])/sample]}
                    all_profiles.append(profile)
                    candidates.setdefault(key,(profile,r))
    # Cohorts include every qualifying league player in that season, even when
    # current eligibility later removes them from discovery.
    groups=defaultdict(list)
    for p in all_profiles:
        groups[p["level"],p["performanceYear"],p["role"],"season"].append((p,p["values"]))
        for key,part in p["tracking"].items():
            if all(v is not None for v in part["values"]):
                groups[p["level"],p["performanceYear"],p["role"],key].append((p,part["values"]))
    for (*_,key),items in groups.items():
        distributions=[sorted(column) for column in zip(*(v for _,v in items))]
        for p,values in items:
            dest=p if key=="season" else p["tracking"][key]
            dest["ranks"]=[round(percentile(v,d),5) for v,d in zip(values,distributions)]
            dest["cohortSize"]=len(items)
    custom_percentiles(all_profiles)
    domestic_names=defaultdict(list)
    for p in snapshot["players"]:
        if p.get("activeRoster"):
            domestic_names[name_key(p["name"])].append(p)
    result=[]
    for (league,_,_), (p,r) in candidates.items():
        # A newly signed MLB player can carry a source-league performance profile.
        # Keep the MLB identity and current affiliation; require unique name,
        # matching player family and compatible age before joining sources.
        overlaps=[d for d in domestic_names.get(name_key(p["name"]),[]) if domestic_overlap(p,d)]
        domestic=[d for d in overlaps
                  if (d["role"]=="Hitter")== (p["role"]=="Hitter")]
        if len(domestic)==1:
            d=domestic[0]
            if age_matches(p,d):
                if (transitions is not None and p["performanceYear"] == season-1
                        and d.get("performanceYear") == season and d["level"] == "MLB"
                        and d["role"] == p["role"] and d.get("ranks") and d["sample"] >= 100):
                    transitions.append((p,d))
                if not d.get("ranks") or (d.get("sourceLeague") and (p["performanceYear"],p["sample"])>=(d["performanceYear"],d["sample"])):
                    for field in ("role","level","performanceYear","sample","values","ranks","tracking","fg","stats","customRanks","cohortSize","statSource"):
                        d[field]=p[field]
                    d["sourceLeague"]=p["level"]
                    d["internationalId"]=p["id"]
                    if p["performanceYear"]<season:
                        d["fallbackReason"]=f"{season} has fewer than 100 PA or BF, or no recorded line."
                    else:
                        d.pop("fallbackReason",None)
                continue
        proof=None
        evidence=None
        if league=="npb":
            match=npb_identity(p,identities,by_id,npb_roster)
            if not match:
                continue
            pid=match["id"]
            if p["id"] in NPB_LINKS:
                p["officialName"]=" ".join(reversed(match["name"].split(", ")))
            if pid in npb_retired:
                continue
            p["officialId"]=pid
            p["rosterSource"]=f"https://npb.jp/bis/eng/players/{pid}.html"
            if pid in npb_free:
                proof=npb_free[pid]
            elif pid in npb_roster:
                p["internationalTeam"],p["rosterSource"]=npb_roster[pid]
            else:
                continue
        else:
            key=(r.get("KName"),r["Team"])
            p["rosterSource"]="https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=12258"
            evidence=kbo_evidence(key,str(r["UPID"]),kbo_ids,kbo_roster,kbo_free,kbo_signed)
            if evidence in ("signed","pending") and approved is not None and not approval_matches(approved.get(key),p):
                raise ValueError("KBO approved player identity mismatch")
            if evidence=="pending":
                proof=kbo_free[key]
                if approved is not None:
                    p["rosterSource"]=KBO_APPROVAL_URL
            elif evidence=="signed":
                p["internationalTeam"]=kbo_signed[key]
                p["rosterSource"]=f"https://kbo-dashboard.co.kr/players/fa-{season+1}/"
            elif not evidence:
                continue
        if overlaps or (domestic_names.get(name_key(p["name"])) and p["id"] not in NPB_LINKS):
            continue
        p["free"]=bool(proof)
        p["discoverable"]=True
        p["marketClass"]="International"
        p["eligibility"]="Verified international free agency" if proof else "Current reserved roster"
        if evidence=="signed":
            p["eligibility"]="Signed in KBO"
        p["statusChecked"]=stamp
        if p["performanceYear"]<season:
            p["fallbackReason"]=f"{season} has fewer than 100 PA or BF, or no recorded line."
        if proof:
            p["marketEvent"]=[proof["date"],proof["type"]]
            p["marketSource"]=proof["source"]
        p["tracking"]={k:v for k,v in p["tracking"].items() if v.get("ranks")}
        result.append(p)
    return result


def enrich_international(snapshot,stage,download_all):
    season=snapshot["season"]
    jobs=list(source_jobs(season))
    # Completed-season measurements are immutable inputs. Refresh roster and
    # market sources daily without repeatedly requesting the same leaderboards.
    cache=Path(__file__).resolve().parents[1]/"data/international-statistics"
    cache.mkdir(parents=True,exist_ok=True)
    stats=[job for job in jobs if re.fullmatch(r"(?:npb|kbo)-\d{4}-(?:bat|pit).html",job[0])]
    download_all(cache,stats)
    for filename,_ in stats:
        shutil.copyfile(cache/filename,stage/filename)
    download_all(stage,[job for job in jobs if job not in stats])
    notice=(stage/"kbo-reserved-notice.html").read_text(encoding="utf8")
    links=[html.unescape(link) for link in re.findall(r"href=['\"]([^'\"]+)['\"]",notice) if link.endswith('.xlsx')]
    if len(links)!=1:
        raise ValueError("Check the official KBO reserve workbook link")
    download_all(stage,[("kbo-reserved.xlsx","https://www.koreabaseball.com"+links[0])])
    approved=approvals(cache,season+1,download_all)
    snapshot["internationalPlayers"]=compile_players(stage,snapshot,snapshot["dates"][-1],approved=approved)
    snapshot["internationalCoverage"]={"asOf":snapshot["dates"][-1],"percentiles":"League, season and role", "minimum":100,
        "npbRoster":"https://npb.jp/announcement/2026/","kboApproval":KBO_APPROVAL_URL,"kboRoster":"https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=12258"}
