"""Private, prospective replay for the default return builder. No browser state."""
from bisect import bisect_left
from collections import Counter, defaultdict
from contextlib import closing
from hashlib import sha256
import gzip
import json
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]
VERSION = 1


def model_hash():
    # Normalize checkout line endings so Linux can verify a Windows archive.
    return sha256((ROOT / "preview/office.js").read_text(encoding="utf8").encode()).hexdigest()


def board(snapshot):
    """Save only fields read by Office.asset, depth and proposals. Terms already live in context."""
    season = snapshot["season"]
    rows = []
    for p in snapshot["players"]:
        if not p.get("discoverable") or not p.get("org") or p.get("free") or not p.get("activeRoster"):
            continue
        pay = next((s.get("base") for s in p.get("salary") or [] if s.get("year") == season + 1), None)
        bio = p.get("bio") or {}
        rows.append([p["id"], p["org"], p["role"], p["level"], bio.get("age"), bio.get("position"),
                     p.get("performanceYear"), (p.get("fg") or {}).get("WAR"), p.get("sample"),
                     (p.get("prospect") or [])[:2], pay])
    return dict(version=VERSION, model=model_hash(), season=season, rows=rows,
                clubs=sorted(map(int, snapshot["orgs"])), deals=snapshot["office"]["deals"])


def validate(data):
    if data["version"] != VERSION or data["model"] != model_hash():
        raise ValueError("Use the original return model revision to replay these boards")
    ids = {(r[0], r[2]) for r in data["rows"]}
    if len(ids) != len(data["rows"]) or any(r[1] not in data["clubs"] for r in data["rows"]):
        raise ValueError("Ambiguous player or unknown club")


def review(db):
    """Use only deals observed on or after transaction day and the immediately preceding capture."""
    from prospective import audit
    from release_review import pacific_today
    days = [d for d, in db.execute("SELECT day FROM days WHERE day<=? ORDER BY day",
                                   (pacific_today().isoformat(),))]
    pending = defaultdict(list)
    seen = set()
    report = Counter(captures=len(days), boards=0, deals=0)

    def load(day):
        raw, = db.execute("SELECT context FROM days WHERE day=?", (day,)).fetchone()
        return json.loads(gzip.decompress(raw))

    available = set()
    for day in days:
        audit(db, day)
        data = load(day).get("offerBoard")
        if not data:
            continue
        available.add(day)
        report["boards"] += 1
        for moved, a, b, left, right in data["deals"]:
            if moved > day:
                continue
            key = (moved, a, b, tuple(sorted(left)), tuple(sorted(right)))
            if key in seen:
                continue
            seen.add(key)
            idx = bisect_left(days, moved)
            if not idx or days[idx-1] not in available:
                report["missing_prior_board"] += 1
                continue
            pending[days[idx-1]].append([moved, a, b, left, right])
    for day, deals in pending.items():
        ctx = load(day)
        data = ctx["offerBoard"]
        validate(data)
        payload = dict(data, terms=ctx["terms"], deals=deals)
        raw = subprocess.check_output(["node", str(ROOT / "research/replay_board.cjs")],
                                      input=json.dumps(payload, allow_nan=False).encode())
        report.update(json.loads(raw))
    return dict(report)


if __name__ == "__main__":
    import argparse
    from release_review import readonly
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, default=ROOT / "data")
    with closing(readonly(parser.parse_args().data / "prospective.sqlite3")) as db:
        print(json.dumps(review(db), indent=2))
