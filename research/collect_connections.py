"""Cache historical franchise rosters separately from the public export."""
from concurrent.futures import ThreadPoolExecutor
from collect_lab import CACHE
from fetch_current import API, fetch
from refresh_daily import SLUGS

ROOT = CACHE/"connections"


def jobs():
    for kind, start in (("fullSeason", 2014), ("fullRoster", 2018)):
        for year in range(start, 2026):
            for club in sorted(SLUGS):
                yield (f"{kind}-{year}-{club}.json",
                       API+f"teams/{club}/roster?rosterType={kind}&season={year}&date={year}-10-31")


if __name__ == "__main__":
    ROOT.mkdir(exist_ok=True)
    with ThreadPoolExecutor(4) as pool:
        errors = []
        for i, error in enumerate(pool.map(lambda item: fetch(ROOT,item),jobs()),1):
            if error:
                errors.append(error)
            if i%100==0:
                print(i,len(errors),flush=True)
    if errors:
        raise ValueError(errors[:4])
