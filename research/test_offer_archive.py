"""Prospective package inputs are private, dated, and never reconstructed across gaps."""
import json
from pathlib import Path
import sqlite3
import subprocess
import unittest

from offer_archive import board, review, validate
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

    def test_gap_never_borrows_an_old_board(self):
        self.add("2025-11-01", board(fixture()))
        self.add("2025-11-02")
        self.add("2025-11-03", dict(board(fixture()), deals=[["2025-11-03", 108, 111, [1], [2]]]))
        self.assertEqual(review(self.db)["missing_prior_board"], 1)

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
