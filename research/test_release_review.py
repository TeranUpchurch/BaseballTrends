"""Exercise the registered review on disposable archives only."""
from datetime import date
import json
from pathlib import Path
import sqlite3
import tempfile
import unittest
from unittest.mock import patch

from prospective import SLUGS, save
from shadow import initialize, store_day
from release_review import CONTROL, TRIAL, VARIANT, START, readonly, report, run, score


class ArchiveReview(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)
        self.db = sqlite3.connect(self.folder / "prospective.sqlite3")
        self.private = sqlite3.connect(self.folder / "shadow.sqlite3")
        self.addCleanup(self.db.close)
        self.addCleanup(self.private.close)
        initialize(self.private)

    def record(self, day, trial=True, events=()):
        players = {"1": dict(origin=110, trade=False)}
        context = dict(clubs={}, roster=[[1, None, "MLB", "RP", None]])
        save(self.db, day, "fixture", "test", context, players, events)
        digest, = self.db.execute("SELECT digest FROM days WHERE day=?", (day,)).fetchone()
        weights = [[c, 1/30] for c in SLUGS]
        data = {"1": dict(rolling=weights)}
        store_day(self.private, day, "test", digest, "hash", data, CONTROL)
        if trial:
            data["1"][VARIANT] = weights
            store_day(self.private, day, "test", digest, "hash", data, TRIAL)

    def test_cutoff_missing_no_stale_pick_and_agreement(self):
        self.record(START)
        self.record("2026-12-17", False)
        self.record("2026-12-18", events=[("2026-12-18", 1, 0, 111, 0)])
        with patch("release_review.pacific_today", return_value=date(2026, 12, 19)):
            result = run(self.folder)
            self.assertEqual(result["total"]["missing"], {"missing_trial": 1})
            self.assertEqual(result["captures"][TRIAL]["missing_days"], 1)
            (self.folder / "review-agreements.json").write_text(json.dumps([[1, "2026-12-18", "2026-12-17"]]))
            result = run(self.folder)
            self.assertEqual(result["roles"]["RP"]["paired"], 1)
            self.assertNotIn("rolling", result["total"])
            self.private.execute("UPDATE runs SET checksum='bad' WHERE day=?", (START,))
            self.private.commit()
            with self.assertRaisesRegex(ValueError, "checksum"):
                run(self.folder)

    def test_returns_excluded_and_database_readonly(self):
        self.record(START)
        self.record("2026-12-17", events=[("2026-12-17", 1, 0, 110, 0)])
        with patch("release_review.pacific_today", return_value=date(2026, 12, 19)):
            self.assertEqual(run(self.folder)["exclusions_to_date"]["untracked_or_return"], 1)
        db = readonly(self.folder / "prospective.sqlite3")
        self.addCleanup(db.close)
        with self.assertRaises(sqlite3.OperationalError):
            db.execute("DELETE FROM outcomes")

    def test_fractional_credit_external_only(self):
        first, five, _, top = score([[c, 1/30] for c in SLUGS], 110, 111)
        self.assertAlmostEqual(first, 1/29)
        self.assertAlmostEqual(five, 5/29)
        self.assertAlmostEqual(top, 1/29)


class ReleaseGate(unittest.TestCase):
    def test_first_completed_window_only_and_safeguards(self):
        a, b = (0., 1., 3., .1), (1., 1., .1, .95)
        rows = [(2026 + i % 2, i, "RP", None, (a, b)) for i in range(200)]
        self.assertEqual(report(rows, "2028-02-29")["status"], "collecting")
        self.assertEqual(report(rows[:-1], "2028-03-01")["status"], "collecting")
        ready = report(rows + [(2028, 202, "C", None, (b, a))], "2029-03-01")
        self.assertEqual(ready["status"], "manual review")
        self.assertEqual(ready["total"]["eligible"], 200)
        self.assertEqual(ready["first_gain_95"], [1, 1])
        gaps = [(2027, i, "C", "missing_trial", None) for i in range(200, 211)]
        self.assertFalse(report(rows + gaps, "2028-03-01")["checks"]["coverage"])
        poor = [(y, i, r, m, (a, (1., 1., 4., .2)) if y == 2026 else (a, a))
                for y, i, r, m, _ in rows]
        held = report(poor, "2028-03-01")
        self.assertEqual(held["status"], "hold")
        for key in ("repeat", "loss", "calibration"):
            self.assertFalse(held["checks"][key])
