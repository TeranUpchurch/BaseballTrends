"""Rehearse development code against a completed publisher refresh without capturing a forecast."""
from contextlib import closing
import json
from pathlib import Path
import sqlite3
import tempfile

from build_public import validate_snapshot
from international import KBO_APPROVAL_URL, approvals, compile_players
from minor_lines import attach as attach_minors
from offer_archive import board, validate as validate_board
from office import attach, matching_stage
from player_history import history
from prospective import audit, database, report


def offline(cache, jobs):
    for name, _ in jobs:
        if not (cache / name).is_file():
            raise ValueError(f"Supply the verified local approval cache containing {name}")


def candidate(checkout, cache):
    root = checkout.resolve() / "data"
    raw = (checkout/"preview/current.js").read_text(encoding="utf8")
    snapshot = json.loads(raw.split("=", 1)[1].strip().rstrip(";"))
    validate_snapshot(snapshot)
    day = snapshot["refresh"]["asOf"]
    stage = matching_stage(snapshot, root)
    marker = json.loads((stage/"completed.json").read_bytes())
    if marker["asOf"] != day:
        raise ValueError("Staged and published dates differ")
    with closing(sqlite3.connect((root/"fit.sqlite3").as_uri()+"?mode=ro", uri=True)) as db:
        row = db.execute("SELECT value FROM refresh_meta WHERE key='refresh'").fetchone()
        if not row or json.loads(row[0])["completedAt"] != snapshot["refresh"]["completedAt"]:
            raise ValueError("Publisher database differs from preview")
    approved = approvals(cache, snapshot["season"]+1, offline)
    overseas = compile_players(stage, snapshot, day, approved=approved)
    snapshot["internationalPlayers"] = overseas
    snapshot["internationalCoverage"]["kboApproval"] = KBO_APPROVAL_URL
    snapshot["refresh"].update(internationalPlayers=len(overseas),
                               internationalFreeAgents=sum(p["free"] for p in overseas))
    attach_minors(snapshot, root)
    with tempfile.TemporaryDirectory() as scratch, closing(
            sqlite3.connect(database(root).as_uri()+"?mode=ro", uri=True)) as db:
        info = audit(db, day)
        snapshot["prospective"] = report(db, day)
        ids = {str(p["id"]) for p in snapshot["players"] if p.get("discoverable")}
        snapshot["forecastHistory"] = history(db, day, Path(scratch), ids)
    attach(snapshot, root)
    offers = board(snapshot)
    validate_board(offers)
    print(day, "archive", info["free"], "FA", info["trades"], "trade forecasts",
          len(offers["rows"]), "trade profiles", len(overseas), "international profiles", flush=True)
    return snapshot
