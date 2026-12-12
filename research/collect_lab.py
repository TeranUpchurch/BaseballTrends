"""Season research cache. Run locally, outside the publisher."""
from pathlib import Path
from time import sleep
from concurrent.futures import ThreadPoolExecutor
from fetch_current import fetch,API
from refresh_daily import SLUGS
CACHE=Path(__file__).resolve().parents[1]/"data/lab"
def jobs():
    yield "parks.html","https://baseballsavant.mlb.com/leaderboard/home-runs?year=2026"
    yield "dimensions.html","https://baseballsavant.mlb.com/leaderboard/statcast-park-factors?type=dimensions&year=2026"
    for i,(a,b) in enumerate([("01-01","01-31"),("02-01","02-28"),("03-01","03-31")]):
        yield f"winter-26-{i}.json",API+f"transactions?startDate=2026-{a}&endDate=2026-{b}"
    for club in SLUGS:
        yield f"forty-{club}.json",API+f"teams/{club}/roster?rosterType=40Man&date=2026-12-12&season=2026"
    for y in range(2026,2020,-1):
        yield f"draft-{y}.html",f"https://www.mlb.com/prospects/{y}/draft"
        yield f"teams-{y}.json",API+f"teams?sportIds=1,11,12,13,14,16&season={y}"
        yield f"standing-{y}.json",API+f"standings?leagueId=103,104&season={y}&date={y}-07-01"
        for g in ["hitting","pitching"]:
            yield f"mid-{y}-{g}.json",API+f"stats?stats=byDateRange&group={g}&sportIds=1&season={y}&startDate={y}-03-01&endDate={y}-06-30&playerPool=ALL&gameType=R&limit=30000"
    for y in range(2026,2020,-1):
        for club in SLUGS:
            yield f"july-{y}-{club}.json",API+f"teams/{club}/roster?rosterType=40Man&date={y}-07-01&season={y}"

def collect(pair):
    if not (CACHE/pair[0]).exists():
        sleep(.45)
        return fetch(CACHE,pair)
if __name__=="__main__":
    CACHE.mkdir(exist_ok=True,parents=True)
    with ThreadPoolExecutor(2) as ex:
        for i,err in enumerate(ex.map(collect,jobs())):
            if err:print(err,flush=True)
            if i%50==0:print(i,flush=True)
