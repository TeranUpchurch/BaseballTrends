"""Cache the fixed international replay inputs locally, one request at a time."""

import argparse
import subprocess
import time
from pathlib import Path

from backtest import stats_jobs
from international import source_jobs

REGISTER = "836c6e8ad3904d175a6efa858eccc54a59bb8b53"
ROOT = Path(__file__).resolve().parents[1] / "data" / "transition-study"


def inputs():
    for suffix in "0123456789abcdef":
        name = f"people-{suffix}.csv"
        yield (
            name,
            f"https://raw.githubusercontent.com/chadwickbureau/register/{REGISTER}/data/{name}",
        )
    for year in range(2015, 2019):
        yield from stats_jobs(year)
    for year in range(2018, 2026):
        for name, url in source_jobs(year):
            if f"-{year}-" in name and (year >= 2019 or name.startswith("npb-")):
                yield name, url
        yield from stats_jobs(year + 1)


def collect(folder):
    folder.mkdir(parents=True, exist_ok=True)
    for name, url in inputs():
        target = folder / name
        if target.is_file() and target.stat().st_size:
            continue
        print(name, flush=True)
        tmp = target.with_suffix(".partial")
        subprocess.run(
            ["curl", "-fsS", "--retry", "2", "--max-time", "90", url, "-o", str(tmp)], check=True
        )
        tmp.replace(target)
        time.sleep(1)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--folder", type=Path, default=ROOT)
    collect(parser.parse_args().folder)
