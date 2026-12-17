"""One-command data refresh, validation and privacy-reviewed public export."""
import argparse
from contextlib import closing
import json
import sqlite3
from pathlib import Path
from refresh_daily import main as refresh, pacific_today
from build_public import pages_export, validate_snapshot

ROOT=Path(__file__).resolve().parents[1]

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reuse-current",action="store_true",help="Validate/export today's existing snapshot without fetching sources")
    parser.add_argument("--archive-today", action="store_true",
                        help="Initialize today's archive when reusing today's published snapshot")
    args=parser.parse_args()
    if not args.reuse_current:
        import sys
        sys.argv=[sys.argv[0]]
        refresh()
    snapshot=checked_snapshot()
    if not args.reuse_current or args.archive_today:
        from office import matching_stage
        from prospective import capture, attach
        stage = matching_stage(snapshot, ROOT/"data")
        capture(snapshot, ROOT/"data", stage)
        attach(snapshot, ROOT/"data")
    pages_export(snapshot)
    if not args.reuse_current or args.archive_today:
        # Private coverage trends are advisory. Structural roster checks run before capture.
        try:
            from coverage_report import record
            print("Coverage flags", record(snapshot, ROOT/"data"))
        except Exception as exc:
            import sys
            print(f"WARNING: coverage report unavailable ({type(exc).__name__})", file=sys.stderr)
        try:
            from affiliate_audit import write_report
            audit = write_report(snapshot, stage, ROOT/"data"/"affiliate-audits")
            empty = sum(not team["season_ids"] for team in audit["teams"].values())
            print("Affiliate audit",len(audit["teams"]),"teams,",empty,"empty,",audit["status"]["absent"],"missing IDs")
        except Exception as exc:
            import sys
            print(f"WARNING: affiliate audit unavailable ({type(exc).__name__})", file=sys.stderr)
        # Optional private arrival ledger. No network requests or public fields.
        try:
            from track_arrivals import daily
            daily(stage, ROOT/"data"/"transition-study")
        except Exception as exc:
            import sys
            print(f"WARNING: arrival ledger unavailable ({type(exc).__name__})", file=sys.stderr)
        # Shadow research must never prevent publication of a valid public snapshot.
        try:
            from shadow import run
            run(ROOT/"data", snapshot)
        except Exception as exc:
            import sys
            print(f"WARNING: private forecast comparison failed ({type(exc).__name__}). Retry research/shadow.py --capture-today.", file=sys.stderr)
    print(json.dumps({"status":"ready_to_publish","asOf":snapshot["refresh"]["asOf"],"database":"ok","domesticFreeAgents":snapshot["refresh"]["available"],"internationalFreeAgents":snapshot["refresh"]["internationalFreeAgents"]}))


def checked_snapshot():
    snapshot=json.loads((ROOT/"preview/current.js").read_text(encoding="utf8").split("=",1)[1].strip().rstrip(";"))
    assert snapshot["refresh"]["asOf"]==pacific_today().isoformat(),"Snapshot is not today's Pacific date"
    validate_snapshot(snapshot)
    with closing(sqlite3.connect(ROOT/"data/fit.sqlite3")) as db:
        assert db.execute("pragma integrity_check").fetchone()[0]=="ok","Database integrity failure"
        stored=json.loads(db.execute("select value from refresh_meta where key='refresh'").fetchone()[0])
        assert stored["completedAt"]==snapshot["refresh"]["completedAt"],"Database and published snapshot disagree"
        for table,key in (("profiles","players"),("international_profiles","internationalPlayers"),("transactions","transactions")):
            assert db.execute("select count(*) from "+table).fetchone()[0]==len(snapshot[key]),"Database row count mismatch"
    from office import attach
    from minor_lines import attach as attach_minors
    attach_minors(snapshot, ROOT/"data")
    from prospective import attach as attach_record
    attach_record(snapshot, ROOT/"data")
    return attach(snapshot, ROOT/"data")


if __name__=="__main__":main()
