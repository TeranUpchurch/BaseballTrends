"""Prospective package inputs are private, dated, and never reconstructed across gaps."""
import json
from datetime import date
from tempfile import TemporaryDirectory
from unittest.mock import patch
from pathlib import Path
import sqlite3
import subprocess
import unittest

from offer_archive import board, review, validate, supplement, read_extra
from prospective import audit
from prospective import save


def fixture():
    return dict(season=2026, orgs={108: "A", 111: "B"}, office={"deals": []},
                players=[dict(id=i, org=club, activeRoster=True, discoverable=True, age=20,
                              role="Hitter", level="AA", bio={"age": 22, "position": "SS"},
                              name="Private name", salary=[{"year": 2027, "base": 1000, "source": "private"}])
                         for i, club in [(1, 108), (2, 111)]])


class Offers(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.addCleanup(self.db.close)

    def add(self, day, rows=None):
        context = dict(clubs={}, terms={})
        if rows is not None:
            context["offerBoard"] = rows
        save(self.db, day, "fixture", "test", context, {}, [])

    def test_prior_day_and_repeated_deal(self):
        prior = board(fixture())
        self.add("2025-11-01", prior)
        after = board(fixture())
        after.update(rows=[], deals=[["2025-11-02", 108, 111, [1], [2]]])
        self.add("2025-11-02", after)
        self.add("2025-11-03", after)
        result = review(self.db)
        self.assertEqual(result["deals"], 1)
        self.assertEqual(result["exact"], 2)
        self.assertEqual(result["nearest"], 2)
        self.assertEqual(result["pairedDirections"], 2)
        self.assertEqual(result["namesPerMethod"], 2)
        self.assertEqual(result["pairedDeals"], 1)
        self.assertEqual(result["ties"], 1)

    def test_earlier_agreement_changes_both_directions(self):
        prior = board(fixture())
        self.add("2025-11-01", prior)
        self.add("2025-11-02", dict(prior, rows=[]))
        self.add("2025-11-03", dict(prior, deals=[["2025-11-03", 108, 111, [1], [2]]]))
        self.assertEqual(review(self.db)["missing"], 2)
        dates = {(2, "2025-11-03"): "2025-11-02"}
        result = review(self.db, agreements=dates)
        self.assertEqual(result["earlier_agreements"], 1)
        self.assertEqual(result["exact"], 2)
        dates[1, "2025-11-03"] = "2025-11-01"
        self.assertEqual(review(self.db, agreements=dates)["missing_prior_board"], 1)

    @patch("release_review.pacific_today", return_value=date(2025, 11, 3))
    def test_review_queue_is_deduplicated_and_does_not_score_unconfirmed_deals(self, today):
        prior = board(fixture())
        self.add("2025-11-01", prior)
        moved = "2025-11-02"
        after = dict(prior, deals=[[moved, 108, 111, [1], [2]],
                                  ["2025-10-31", 108, 111, [1], [2]]])
        self.add(moved, after)
        self.add("2025-11-03", after)
        with patch("offer_archive.subprocess.check_output") as replay:
            pending = review(self.db, confirmed_only=True)
            replay.assert_not_called()
        self.assertEqual(pending["deals"], 0)
        self.assertEqual(pending["missing_prior_board"], 1)
        self.assertEqual(pending["unconfirmed"], 1)
        self.assertEqual(pending["needsAgreementReview"], [
            dict(moved=moved, clubs=[108, 111], players=[[1], [2]], provisionalBoard="2025-11-01")])
        self.assertEqual(review(self.db)["deals"], 1)
        verified = review(self.db, agreements={(2, moved): moved}, confirmed_only=True)
        self.assertEqual(verified["needsAgreementReview"], [])
        self.assertEqual(verified["pairedDeals"], 1)
        earlier = review(self.db, agreements={(2, moved): moved, (1, moved): "2025-11-01"},
                         confirmed_only=True)
        self.assertEqual(earlier["deals"], 0)
        self.assertEqual(earlier["missing_prior_board"], 2)

    def test_gap_never_borrows_an_old_board(self):
        self.add("2025-11-01", board(fixture()))
        self.add("2025-11-02")
        self.add("2025-11-03", dict(board(fixture()), deals=[["2025-11-03", 108, 111, [1], [2]]]))
        self.assertEqual(review(self.db)["missing_prior_board"], 1)

    @patch("release_review.pacific_today", return_value=date(2025, 11, 1))
    def test_supplement_is_separate_and_replayable(self, today):
        day = "2025-11-01"
        snapshot = fixture()
        snapshot["refresh"] = dict(asOf=day, completedAt="first")
        snapshot["office"]["terms"] = {}
        save(self.db, day, "fixture", "test", dict(clubs={}, terms={}, refresh=snapshot["refresh"]), {}, [])
        original = audit(self.db, day)
        with TemporaryDirectory() as tmp:
            folder = Path(tmp)
            with self.assertRaisesRegex(ValueError, "inputs"):
                supplement(self.db, folder, dict(snapshot, refresh=dict(asOf=day, completedAt="other")))
            today.return_value = date(2025, 11, 2)
            with self.assertRaisesRegex(ValueError, "another day"):
                supplement(self.db, folder, snapshot)
            today.return_value = date(2025, 11, 1)
            path = supplement(self.db, folder, snapshot)
            with self.assertRaises(FileExistsError):
                supplement(self.db, folder, snapshot)
            self.assertEqual(audit(self.db, day), original)
            self.assertEqual(read_extra(path, original), board(snapshot))
            with self.assertRaisesRegex(ValueError, "match forecast"):
                read_extra(path, dict(original, sha256="different"))
            today.return_value = date(2025, 11, 2)
            self.add("2025-11-02", dict(board(snapshot), deals=[["2025-11-02", 108, 111, [1], [2]]]))
            self.assertEqual(review(self.db)["missing_prior_board"], 1)
            self.assertEqual(review(self.db, folder)["exact"], 2)

    def test_redaction_and_revision(self):
        data = board(fixture())
        self.assertNotIn("private", json.dumps(data).lower())
        validate(data)
        with self.assertRaises(ValueError):
            validate(dict(data, model="changed"))

    def test_mlb_inputs_reproduce_model(self):
        snapshot = fixture()
        snapshot["players"][0].update(level="MLB", performanceYear=2026, sample=200, fg={"WAR": 2.3})
        payload = dict(original=snapshot["players"], board=board(snapshot))
        script = """
          const {restore}=require('./research/replay_board.cjs');
          const Office=require('./preview/office.js');
          const {original,board}=JSON.parse(require('fs').readFileSync(0,'utf8'));
          const terms={1:{pv:0,stages:[1],fixed:0}};
          const measure=rows=>rows.map(p=>Office.asset(p,terms,{season:board.season}));
          require('node:assert/strict').deepEqual(measure(original),measure(restore(board)));
        """
        subprocess.run(["node", "-e", script], input=json.dumps(payload).encode(),
                       check=True, cwd=Path(__file__).resolve().parents[1])
