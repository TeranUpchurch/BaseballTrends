"""A QA rehearsal must use the requested day and a single publisher run."""
from datetime import date
import json
from pathlib import Path
import sqlite3
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from qa_release import candidate


class CandidateTests(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.day = date(2026, 12, 21)
        self.marker = dict(asOf=str(self.day), completedAt="2026-12-21T07:03:00-08:00")
        preview = self.root / "preview/current.js"
        preview.parent.mkdir()
        preview.write_text("window.data=" + json.dumps(dict(refresh=self.marker)) + ";")

    def test_wrong_day_stops_before_validation_or_rebuild(self):
        with patch("qa_release.validate_snapshot") as validate:
            with self.assertRaisesRegex(ValueError, "Expected roster 2026-12-22, publisher preview has 2026-12-21"):
                candidate(self.root, None, expect_date=date(2026, 12, 22))
            validate.assert_not_called()

    def test_mixed_run_is_rejected_even_with_requested_date(self):
        stage = self.root / "data/refreshes/2026-12-21-first"
        stage.mkdir(parents=True)
        (stage / "completed.json").write_text(json.dumps(self.marker))
        db = sqlite3.connect(self.root / "data/fit.sqlite3")
        self.addCleanup(db.close)
        db.execute("CREATE TABLE refresh_meta(key TEXT, value TEXT)")
        with patch("qa_release.validate_snapshot"):
            for field in ("asOf", "completedAt"):
                with self.subTest(field=field), db:
                    db.execute("DELETE FROM refresh_meta")
                    db.execute("INSERT INTO refresh_meta VALUES ('refresh', ?)",
                               (json.dumps({**self.marker, field: "other"}),))
                    db.commit()
                    with self.assertRaisesRegex(ValueError, "Database does not match"):
                        candidate(self.root, None, expect_date=self.day)
