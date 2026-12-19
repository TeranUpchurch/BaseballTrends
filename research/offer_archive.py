"""Private, prospective replay for the default return builder. No browser state."""
from bisect import bisect_left
from collections import Counter, defaultdict
from contextlib import closing
from datetime import datetime, timezone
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


def context(db, day):
    blob, = db.execute("SELECT context FROM days WHERE day=?", (day,)).fetchone()
    return json.loads(gzip.decompress(blob))


def supplement(db, folder, snapshot):
    """Initialize only today's missing board. Never update a sealed forecast."""
    from prospective import audit, encode
    from release_review import pacific_today

    day = snapshot["refresh"]["asOf"]
    ctx = context(db, day)
    info = audit(db, day)
    if "offerBoard" in ctx:
        raise ValueError("Archive already includes a board")
    if ctx["refresh"]["completedAt"] != snapshot["refresh"]["completedAt"] or ctx["terms"] != snapshot["office"]["terms"]:
        raise ValueError("Offer inputs do not match frozen forecast")
    data = board(snapshot)
    validate(data)
    if not data["rows"]:
        raise ValueError("Empty offer board")
    revision = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
    stamp = datetime.now(timezone.utc).isoformat()
    if day != pacific_today().isoformat():
        raise ValueError("Cannot supplement another day")
    payload = encode(dict(day=day, captured=stamp, revision=revision, archive=info["sha256"], board=data))
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / f"{day}.json.gz"
    with path.open("xb") as out:
        out.write(gzip.compress(sha256(payload).hexdigest().encode() + b"\n" + payload))
    return path


def read_extra(path, info):
    digest, payload = gzip.decompress(path.read_bytes()).split(b"\n", 1)
    if digest != sha256(payload).hexdigest().encode():
        raise ValueError("Damaged supplemental board")
    row = json.loads(payload)
    if row["day"] != info["day"] or row["archive"] != info["sha256"]:
        raise ValueError("Supplement does not match forecast")
    validate(row["board"])
    return row["board"]


def dated_context(db, day, folder):
    from prospective import audit
    info = audit(db, day)
    ctx = context(db, day)
    extra = folder / f"{day}.json.gz" if folder else None
    if extra and extra.exists():
        if "offerBoard" in ctx:
            raise ValueError("Duplicate offer board")
        ctx["offerBoard"] = read_extra(extra, info)
    return info, ctx


def review(db, folder=None, agreements=None, *, confirmed_only=False):
    """Use only deals observed on or after transaction day and the immediately preceding capture."""
    from release_review import pacific_today
    days = [d for d, in db.execute("SELECT day FROM days WHERE day<=? ORDER BY day",
                                   (pacific_today().isoformat(),))]
    agreements = agreements or {}
    pending = defaultdict(list)
    needs_review = []
    seen = set()
    report = Counter(captures=len(days), boards=0, deals=0)

    available = set()
    for day in days:
        _, ctx = dated_context(db, day, folder)
        data = ctx.get("offerBoard")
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
            # An earlier agreement for either side moves the entire package cutoff.
            reviewed = [agreements[pid, moved] for pid in left + right if (pid, moved) in agreements]
            cutoff = min(reviewed, default=moved)
            if cutoff < moved:
                report["earlier_agreements"] += 1
            idx = bisect_left(days, cutoff)
            if not idx or days[idx-1] not in available:
                report["missing_prior_board"] += 1
                continue
            # Queue only packages that could have a prior board. Earlier agreements
            # can remove eligibility, never make a pre-archive move eligible.
            if not reviewed:
                report["unconfirmed"] += 1
                if confirmed_only:
                    needs_review.append(dict(moved=moved, clubs=[a, b], players=[left, right],
                                             provisionalBoard=days[idx-1]))
                    continue
            pending[days[idx-1]].append([moved, a, b, left, right])
    for day, deals in pending.items():
        _, ctx = dated_context(db, day, folder)
        data = ctx["offerBoard"]
        validate(data)
        payload = dict(data, terms=ctx["terms"], deals=deals)
        raw = subprocess.check_output(["node", str(ROOT / "research/replay_board.cjs")],
                                      input=json.dumps(payload, allow_nan=False).encode())
        report.update(json.loads(raw))
    result = dict(report)
    if confirmed_only:
        result["needsAgreementReview"] = needs_review
    return result


if __name__ == "__main__":
    import argparse
    from release_review import agreements, readonly
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, default=ROOT / "data")
    parser.add_argument("--confirmed-only", action="store_true",
                        help="Score only reviewed agreement dates and list pending packages")
    parser.add_argument("--initialize-today", action="store_true",
                        help="Add a separate same-day board when the forecast predates this feature")
    args = parser.parse_args()
    if args.confirmed_only and args.initialize_today:
        parser.error("Confirmed review is read-only")
    folder = args.data / "offer-boards"
    with closing(readonly(args.data / "prospective.sqlite3")) as db:
        if args.initialize_today:
            from run_daily import checked_snapshot
            if args.data.resolve() != (ROOT / "data").resolve():
                parser.error("Initialize only from the publisher checkout")
            print("Recorded", supplement(db, folder, checked_snapshot()).name)
        dates = agreements(args.data / "offer-agreements.json")
        print(json.dumps(review(db, folder, dates, confirmed_only=args.confirmed_only), indent=2))
