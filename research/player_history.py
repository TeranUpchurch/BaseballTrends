"""Derived player-facing history. Never expose source rows or private context."""
from datetime import date
import gzip
import json
from pathlib import Path
from tempfile import NamedTemporaryFile

from refresh_daily import SLUGS


def top_three(ranking):
    return [[club, round(10000 * share)] for club, share in ranking[:3]]


def extract(db, day):
    for pid, blob in db.execute("SELECT player,payload FROM predictions WHERE day=?", (day,)):
        row = json.loads(gzip.decompress(blob))
        models = row["models"]
        if row["trade"]:
            yield str(pid), [top_three(models["control"])]
        else:
            yield str(pid), [top_three(models["combined"]), top_three(models["combined+"])]


def daily(db, day, digest, folder):
    # One compact projection per immutable snapshot. Old raw models are expensive to decompress.
    if len(digest) != 64 or any(c not in "0123456789abcdef" for c in digest):
        raise ValueError("Invalid snapshot digest")
    path = folder / f"v1-{digest}.json"
    if not path.exists():
        folder.mkdir(parents=True, exist_ok=True)
        with NamedTemporaryFile(dir=folder, delete=False, mode="w", encoding="ascii") as tmp:
            json.dump(dict(extract(db, day)), tmp, separators=(",", ":"))
        Path(tmp.name).replace(path)
    return json.loads(path.read_bytes())


def history(db, today, folder, allowed):
    result = {}
    for day, digest in db.execute("SELECT day,digest FROM days WHERE day<=? ORDER BY day DESC", (today,)):
        stamp = int(date.fromisoformat(day).strftime("%Y%m%d"))
        for pid, lines in daily(db, day, digest, folder).items():
            if pid in allowed:
                result.setdefault(pid, []).append([stamp, *lines])
    return result


def validate(history, players):
    for pid, rows in history.items():
        if pid not in players or not pid.isdecimal() or not rows:
            raise ValueError("Invalid player history")
        for stamp, *lines in rows:
            if type(stamp) is not int or not 20000101 <= stamp <= 21001231 or len(lines) not in (1, 2):
                raise ValueError("Invalid forecast date or market")
            for line in lines:
                if len(line) != 3 or len({club for club, _ in line}) != 3:
                    raise ValueError("Invalid forecast leaders")
                for club, share in line:
                    if type(club) is not int or club not in SLUGS or type(share) is not int or not 0 <= share <= 10000:
                        raise ValueError("Invalid forecast value")
