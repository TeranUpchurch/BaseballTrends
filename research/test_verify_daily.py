"""A public refresh can succeed while a private capture is missing."""
import json
from pathlib import Path
import sqlite3
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import offer_archive
import prospective
import verify_daily as check


class DailyHealth(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.day = prospective.pacific_today().isoformat()
        self.marker = {"asOf": self.day, "completedAt": "fixture"}
        stage = self.root / "refreshes" / (self.day + "-fixture")
        stage.mkdir(parents=True)
        (stage / "completed.json").write_text(json.dumps(self.marker))
        db = sqlite3.connect(self.root / "fit.sqlite3")
        db.execute("CREATE TABLE refresh_meta(key, value)")
        db.execute("INSERT INTO refresh_meta VALUES ('refresh', ?)", (json.dumps(self.marker),))
        db.commit()
        db.close()
        sqlite3.connect(self.root / "shadow.sqlite3").close()

    def archive(self, offers=True):
        ctx = dict(refresh=self.marker, clubs={})
        if offers:
            ctx["offerBoard"] = dict(version=offer_archive.VERSION, model=offer_archive.model_hash(),
                                     rows=[[1, 111, "Hitter"]], clubs=[111], deals=[])
        db = sqlite3.connect(prospective.database(self.root))
        prospective.save(db, self.day, "time", "test", ctx, {}, [])
        db.close()

    def test_no_board(self):
        self.archive(False)
        with self.assertRaisesRegex(ValueError, "Missing trade package"):
            check.run(self.root)

    def test_missing_private_model(self):
        self.archive()
        with patch.object(check.shadow, "load_day", side_effect=lambda a,b,c,v: v != check.shadow.OPENINGS):
            with self.assertRaisesRegex(ValueError, check.shadow.OPENINGS):
                check.run(self.root)

    @patch("verify_daily.shadow.load_day", return_value=True)
    @patch("verify_daily.arrivals.expected_ledger")
    def test_ledger_never_created(self, expected, load):
        self.archive()
        path = self.root / "missing.json"
        expected.return_value = path, {}
        with self.assertRaisesRegex(ValueError, "Missing signing ledger"):
            check.run(self.root)
        self.assertFalse(path.exists())

    @patch("verify_daily.shadow.load_day", return_value=True)
    @patch("verify_daily.arrivals.expected_ledger", return_value=None)
    @patch("verify_public.request")
    def test_public_stamp(self, request, expected, load):
        self.archive()
        request.return_value = 200, json.dumps(dict(self.marker, completedAt="another run"))
        with self.assertRaisesRegex(ValueError, "Public release"):
            check.run(self.root, live=True)
        request.return_value = 200, json.dumps(self.marker)
        info = check.run(self.root, live=True)
        self.assertEqual(info["public"], "matched")
        self.assertEqual(info["arrivals"]["status"], "outside capture window")
        self.assertEqual(len(info["models"]), 6)
        self.assertEqual(info["offerRows"], 1)

    @patch("verify_daily.shadow.load_day", return_value=True)
    @patch("verify_daily.arrivals.expected_ledger", return_value=None)
    def test_pending_dispatch_confined_to_morning_diagnostic(self, expected, load):
        from datetime import date, timedelta
        self.archive()
        day = date.fromisoformat(self.day)
        with patch.object(check, "pacific_today", return_value=day + timedelta(days=1)):
            with self.assertRaisesRegex(ValueError, "Database"):
                check.run(self.root)
            result = check.run(self.root, before_dispatch=True)
            self.assertIn("Pending", result["schedule"])
            self.assertEqual(result["day"], self.day)
        with patch.object(check, "pacific_today", return_value=day + timedelta(days=2)):
            with self.assertRaisesRegex(ValueError, "Database"):
                check.run(self.root, before_dispatch=True)
        self.assertNotIn("schedule", check.run(self.root, before_dispatch=True))
