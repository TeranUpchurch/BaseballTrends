"""Cache the source inputs for the dated 2026 explorer. No credentials required."""
import argparse
import gzip
import json
import time
import ssl
import subprocess
from urllib.error import HTTPError, URLError
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from build_preview import API, LEVELS, urls

SEASON = 2026
AS_OF = "2026-12-10"
MARKET_SOURCE = "https://www.mlb.com/news/mlb-free-agents-2026-2027"
PIPELINE = {
    108:"angels",109:"dbacks",110:"orioles",111:"redsox",112:"cubs",113:"reds",114:"guardians",
    115:"rockies",116:"tigers",117:"astros",118:"royals",119:"dodgers",120:"nationals",121:"mets",
    133:"athletics",134:"pirates",135:"padres",136:"mariners",137:"giants",138:"cardinals",139:"rays",
    140:"rangers",141:"bluejays",142:"twins",143:"phillies",144:"braves",145:"whitesox",
    146:"marlins",147:"yankees",158:"brewers"
}


def feeds():
    for name, url in urls():
        if not name.startswith("transactions"):
            yield name, url.replace("2025", str(SEASON))
    for slug in PIPELINE.values():
        yield f"{slug}-prospects.html", f"https://www.mlb.com/prospects/2026/{slug}"
    yield "market-crosscheck.html", "https://www.fangraphs.com/roster-resource/free-agent-tracker?season=2027"
    yield "market.html", MARKET_SOURCE
    yield "quality.csv", "https://baseballsavant.mlb.com/leaderboard/custom?year=2026&type=batter&min=100&selections=exit_velocity_avg,hard_hit_percent,barrel_batted_rate,xwoba,xba,xslg,woba,launch_angle_avg,z_swing_percent,oz_swing_percent,whiff_percent&csv=true"
    for side in ("bat", "pit"):
        yield f"fg-{side}.json", f"https://www.fangraphs.com/api/leaders/major-league/data?pos=all&stats={side}&lg=all&qual=1&type=8&season=2026&season1=2026&ind=0&team=0&players=0&pageitems=2000&pagenum=1"
    yield "transactions.json", API + "transactions?startDate=10/01/2026&endDate=12/10/2026"
    yield "schedule.json", API + "schedule?sportId=11&season=2026&gameType=R"
    yield "speed.csv", "https://baseballsavant.mlb.com/leaderboard/sprint_speed?year=2026&position=&team=&min=5&csv=true"
    for sport in LEVELS:
        yield f"{sport}-bio.json", API + f"sports/{sport}/players?season=2026"
        yield f"{sport}-field.json", API + f"stats?stats=season&group=fielding&sportIds={sport}&season=2026&playerPool=ALL&limit=30000"
    for stamp in ("2026-09-27", AS_OF):
        for org in (108,109,110,111,112,113,114,115,116,117,118,119,120,121,133,134,135,136,137,138,139,140,141,142,143,144,145,146,147,158):
            yield f"roster-{stamp}-{org}.json", API + f"teams/{org}/roster?rosterType=fullRoster&date={stamp}"
    day = date(2026,3,27)
    while day <= date(2026,9,27):
        end = min(day + timedelta(days=2), date(2026,9,27))
        params = dict(all="true", type="details", minors="true", wbc="false", hfLevel="AAA|", hfGT="R|",
                      player_type="pitcher", game_date_gt=day, game_date_lt=end)
        yield f"aaa-{day}-{end}.csv.gz", "https://baseballsavant.mlb.com/statcast-search-minors/csv?" + urlencode(params)
        day = end + timedelta(days=1)


def fetch(cache, item, *, propagate_throttle=False):
    name, url = item
    dest = cache / name
    if dest.exists():
        return
    for attempt in range(3):
        try:
            req = Request(url, headers={"Accept-Encoding": "gzip", "User-Agent":"BaseballTrends local research"})
            try:
                with urlopen(req, timeout=120) as response:
                    data = response.read()
                    if response.headers.get("Content-Encoding") == "gzip":
                        data = gzip.decompress(data)
            except URLError as error:
                if not isinstance(error.reason, ssl.SSLCertVerificationError):
                    raise
                # Use the operating system trust store when Python's CA bundle differs.
                data = subprocess.check_output(["curl","--fail","--silent","--show-error",
                                                "--location","--max-time","120","--compressed",url])
            if name.endswith(".json"):
                json.loads(data)
            if ".csv" in name and (b"," not in data[:900] or b"<html" in data[:100].lower()):
                raise ValueError(f"Unexpected CSV response for {name}: {data[:60]!r}")
            if name.endswith(".gz"):
                data = gzip.compress(data, compresslevel=1)
            temp = dest.with_suffix(dest.suffix + ".part")
            temp.write_bytes(data)
            temp.replace(dest)
            return
        except Exception as error:
            if propagate_throttle and isinstance(error, HTTPError) and error.code == 429:
                raise
            if attempt == 2:
                return f"{name}: {error}"
            time.sleep(2 ** attempt)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    args = parser.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    tasks = list(feeds())
    with ThreadPoolExecutor(max_workers=4) as pool:
        errors = [e for e in pool.map(lambda item: fetch(args.cache, item), tasks) if e]
    print(f"{len(tasks)-len(errors)}/{len(tasks)} source files cached")
    if errors:
        raise SystemExit("\n".join(errors))
