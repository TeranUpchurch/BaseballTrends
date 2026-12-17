"""Collect dated MLB offseason transactions for the international opportunity study."""

import subprocess
from datetime import date, timedelta
from time import sleep

from refresh_daily import transaction_jobs
from transition_sources import ROOT

# MLB /api/v1/seasons/{year}?sportId=1 regularSeasonStartDate, including overseas openers.
OPEN = {
    year: date.fromisoformat(f"{year}-{day}")
    for year, day in enumerate(
        ("03-20", "07-23", "04-01", "04-07", "03-30", "03-20", "03-18", "03-25", "03-24"), 2019
    )
}
CACHE = ROOT / "signings"


def jobs(year):
    start = date(year - 1, 11, 1)
    feb = date(year, 3, 1)
    yield from transaction_jobs(date(year - 1, 10, 1), start - timedelta(days=1))
    yield from transaction_jobs(start, feb - timedelta(days=1))
    yield from transaction_jobs(feb, OPEN[year] - timedelta(days=1))


def fetch(folder, url, name):
    target = folder / name
    if not target.exists():
        tmp = target.with_suffix(".partial")
        subprocess.run(
            ["curl", "-fsS", "--retry", "2", "--max-time", "90", url, "-o", str(tmp)], check=True
        )
        tmp.replace(target)
        sleep(1)
    return target


if __name__ == "__main__":
    CACHE.mkdir(exist_ok=True)
    for year in range(2019, 2027):
        print(year, flush=True)
        for name, url in jobs(year):
            fetch(CACHE, url, name)
