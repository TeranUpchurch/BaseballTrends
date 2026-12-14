"""Private historical inputs for the winter research. No raw files enter Git or the public export."""

from time import sleep
from fetch_current import PIPELINE,fetch
from refresh_daily import SLUGS,API
from destinations import cache

folder=cache/"history"

def jobs():
    for year in range(2026,2020,-1):
        yield f"draft-{year}.json", API+f"draft/{year}"
        for kind in ("pitcher","batter"):
            yield f"{kind}-{year}.html",f"https://baseballsavant.mlb.com/leaderboard/percentile-rankings?type={kind}&year={year}"
        yield f"arm-{year}.csv",f"https://baseballsavant.mlb.com/leaderboard/custom?year={year}&type=pitcher&min=10&selections=arm_angle,fastball_avg_speed&csv=true"
        for level in (11,12,13,14,16):
            groups = ("hitting", "pitching", "fielding") if year >= 2025 else ("hitting", "pitching")
            for group in groups:
                yield f"{year}-{level}-{group}.json",API+f"stats?stats=season&group={group}&sportIds={level}&season={year}&playerPool=ALL&gameType=R&limit=30000"
        if year==2026:
            for org,slug in SLUGS.items():
                yield f"depth-{year}-{org}.html",f"https://www.fangraphs.com/roster-resource/depth-charts/{slug}"
        for slug in PIPELINE.values():
            yield f"rank-{year}-{slug}.html",f"https://www.mlb.com/prospects/{year}/{slug}"
        for org,slug in SLUGS.items():
            yield f"pay-{year}-{org}.html",f"https://www.fangraphs.com/roster-resource/payroll/{slug}?season={year}"

def collect(job):
    if (folder/job[0]).exists():return
    sleep(4 if 'fangraphs' in job[1] else .5)
    return fetch(folder,job)

if __name__=="__main__":
    folder.mkdir(exist_ok=True,parents=True)
    blocked=set()
    for job in jobs():
        host=job[1].split("/")[2]
        if host in blocked:continue
        error=collect(job)
        if error:
            print(error,flush=True)
            blocked.add(host)
    if blocked:raise SystemExit("Incomplete source batch. Retry later.")
