"""Read-only replay of archived competition models against dated market inputs."""
import argparse
from contextlib import closing
import gzip
import hashlib
import json
from pathlib import Path
import sqlite3

from competition import impacts
from destinations import read_season
from office import matching_stage
from prospective import audit, database
from refresh_daily import next_data
from shadow import COMPETITION, load_day


def replay(root, public, private, day):
    info = audit(public, day)
    batch = load_day(public, private, day, COMPETITION)
    if not batch or len(batch) != info["free"]:
        raise ValueError("Incomplete competition archive")
    blob, = public.execute("SELECT context FROM days WHERE day=?", (day,)).fetchone()
    refresh = json.loads(gzip.decompress(blob))["refresh"]
    if refresh["asOf"] != day:
        raise ValueError("Snapshot day mismatch")
    year = refresh["performanceSeason"]
    folder = root/"backtest/history"
    raw = (folder/f"competition-{year}.json").read_bytes()
    params, = private.execute("SELECT params FROM runs WHERE version=? AND day=?", (COMPETITION, day)).fetchone()
    if hashlib.sha256(raw).hexdigest() != params or (
            hashlib.sha256((folder/f"landing-{year}.json").read_bytes()).hexdigest() != json.loads(raw)["source"]):
        raise ValueError("Restore matching model artifacts for this archive")
    snapshot = dict(refresh=refresh, season=year)
    stage = matching_stage(snapshot, root)
    tracker = next_data(stage/"market.html", "roster-resource/free-agent-tracker/data")
    people = read_season(year, tracker)[0]
    snapshot["players"] = [dict(id=int(key), free=True, name=key,
                                forecast=dict(price=people[int(key)]["price"])) for key in batch]
    results = {}
    report = impacts(root, snapshot, batch, collect=results)
    print(day, len(batch), "frozen candidates", report)
    return results


def consistency(previous, current, minimum=.1):
    common = previous.keys() & current.keys()
    eligible = [key for key in common if abs(previous[key]) >= minimum]
    agree = sum(previous[k]*current[k] > 0 for k in eligible)
    persist = sum(previous[k]*current[k] > 0 and abs(current[k]) >= minimum for k in eligible)
    return dict(common=len(common), eligible=len(eligible), agree=agree, persist=persist)


def main(root):
    def connect(path):
        return sqlite3.connect(path.resolve().as_uri()+"?mode=ro", uri=True)
    with closing(connect(database(root))) as public, closing(connect(root/"shadow.sqlite3")) as private:
        previous = None
        for day, in private.execute("SELECT day FROM runs WHERE version=? ORDER BY day", (COMPETITION,)):
            current = replay(root, public, private, day)
            if previous is not None:
                print("Matched to previous captured date", consistency(previous, current))
            previous = current


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[1]/"data")
    main(parser.parse_args().root)
