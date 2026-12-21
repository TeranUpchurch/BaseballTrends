"""Verify one completed publisher day without writing or recreating missing evidence."""
import argparse
from datetime import datetime, timedelta
from contextlib import closing
import json
from pathlib import Path

from office import matching_stage
from offer_archive import dated_context, validate
from prospective import database
from refresh_daily import pacific_now
from release_review import readonly
import shadow
import track_arrivals as arrivals


def verify_stamp(marker, day, completed, source):
    if marker.get("asOf") != day or not completed or marker.get("completedAt") != completed:
        raise ValueError(f"{source} does not match the publisher refresh")


def ledger(stage, folder):
    expected = arrivals.expected_ledger(stage, folder)
    if not expected:
        return {"status": "outside capture window"}
    path, data = expected
    if not path.is_file():
        raise ValueError("Missing signing ledger for the completed refresh")
    pending, removed = arrivals.audit(path)
    unresolved = sum(data["rejected"].values())
    return dict(status="review" if pending or removed or unresolved else "verified",
                tracked=len(data["entries"]), pending=len(pending),
                removed=len(removed), unresolved=unresolved)


def models(public, private, day):
    versions = [shadow.VERSION, shadow.STAGES, shadow.VACANCY, shadow.COMPETITION,
                shadow.PREFERENCES, shadow.OPENINGS]
    missing = [v for v in versions if not shadow.load_day(public, private, day, v)]
    if missing:
        raise ValueError("Missing private forecasts: " + ", ".join(missing))
    return versions


def wake_window(root, now):
    """Read today's publisher checkpoints independently of the verified roster day."""
    day = now.date().isoformat()
    path = root / "wake" / f"{day}.log"
    if not path.exists():
        return dict(day=day, status="no log")
    events = []
    try:
        for line in path.read_text(encoding="utf-8-sig").splitlines():
            stamp, label = line.split()
            at = datetime.fromisoformat(stamp)
            if (at.date() != now.date() or at.utcoffset() != now.utcoffset()
                    or at > now or (events and at < events[-1][0])):
                raise ValueError
            events.append((at, label))
    except (ValueError, OSError):
        return dict(day=day, status="invalid log")
    labels = [label for _, label in events]
    expected = ["started", "held", "dispatch-window", "released"]
    if labels != expected:
        status = "failed" if "failed" in labels else "incomplete or unexpected sequence"
        return dict(day=day, status=status)
    start, held, checkpoint, end = [at for at, _ in events]
    dispatch = now.replace(hour=7, minute=0, second=0, microsecond=0)
    covered = dispatch - timedelta(minutes=10) <= start <= held < dispatch <= checkpoint <= end
    return dict(day=day, status="held across 07:00" if covered else "outside window",
                checkpoints={label: at.isoformat(timespec="seconds") for at, label in events})


def run(root, live=False, *, before_dispatch=False, wake=False):
    now = pacific_now()
    today = now.date()
    day = today.isoformat()
    with closing(readonly(root / "fit.sqlite3")) as db:
        row = db.execute("SELECT value FROM refresh_meta WHERE key='refresh'").fetchone()
        if not row:
            raise ValueError("Missing database refresh marker")
        refresh = json.loads(row[0])
    previous = (today - timedelta(days=1)).isoformat()
    pending = before_dispatch and now.hour < 7 and refresh.get("asOf") == previous
    if pending:
        day = previous
    completed = refresh["completedAt"]
    verify_stamp(refresh, day, completed, "Database")
    stage = matching_stage({"refresh": refresh}, root)
    verify_stamp(json.loads((stage / "completed.json").read_bytes()), day, completed, "Source")
    with closing(readonly(database(root))) as public, closing(readonly(root / "shadow.sqlite3")) as private:
        if not public.execute("SELECT 1 FROM days WHERE day=?", (day,)).fetchone():
            raise ValueError("Missing daily forecast capture")
        info, ctx = dated_context(public, day, root / "offer-boards")
        verify_stamp(ctx["refresh"], day, completed, "Forecast archive")
        board = ctx.get("offerBoard")
        if not board or not board["rows"]:
            raise ValueError("Missing trade package board")
        validate(board)
        versions = models(public, private, day)
    result = dict(day=day, completedAt=completed, free=info["free"], trades=info["trades"],
                  clubs=info["clubs"], models=versions, offerRows=len(board["rows"]),
                  packages=len(board["deals"]), arrivals=ledger(stage, root / "transition-study"))
    if pending:
        result["schedule"] = "Pending 07:00 Pacific dispatch. Verified previous day only."
    if wake:
        result["wake"] = wake_window(root, now)
    if live:
        from verify_public import request
        status, marker = request("refresh.json")
        if status != 200:
            raise ValueError("Public refresh marker unavailable")
        verify_stamp(json.loads(marker), day, completed, "Public release")
        result["public"] = "matched"
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, default=Path(__file__).resolve().parents[1] / "data")
    parser.add_argument("--live", action="store_true", help="Also compare the public HTTPS refresh timestamp")
    parser.add_argument("--before-dispatch", action="store_true",
                        help="Morning diagnostic only. Allow the previous Pacific day before the scheduled run.")
    parser.add_argument("--coverage", action="store_true", help="Summarize dated private coverage and affiliate reports")
    parser.add_argument("--wake", action="store_true", help="Show local hold evidence separately from archive health")
    args = parser.parse_args()
    evidence = run(args.data, args.live, before_dispatch=args.before_dispatch, wake=args.wake)
    if args.coverage:
        from coverage_report import diagnostic
        evidence["coverage"] = diagnostic(args.data, evidence["day"])
    print(json.dumps(evidence, indent=2))
