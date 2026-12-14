"""Model boundary and prospective matching tests without NumPy or private fixtures."""
import math
import sqlite3
import unittest

import prospective
import shadow
from two_stage import compare, conditional, predict, variants


class StageTests(unittest.TestCase):
    def setUp(self):
        self.clubs = [108, 109, 111]
        self.params = dict(returnCols=[0], returnWeights=[0, 1], moveCols=[1], moveWeights=[1])
        self.inputs = [[0, 0], [0, math.log(3)], [math.log(.25), 99]]
        self.base = [[111, .7], [108, .2], [109, .1]]

    def test_two_independent_stages(self):
        result = variants(self.params, self.clubs, 111, self.inputs, [], self.base)
        for row in result.values():
            self.assertAlmostEqual(dict(row)[111], .2)
            self.assertAlmostEqual(sum(p for _, p in row), 1)
        self.assertAlmostEqual(dict(result["two-stage"])[109], .6)
        self.assertAlmostEqual(dict(conditional(result["two-stage"], 111))[109], .75)
        self.assertAlmostEqual(dict(conditional(result["hybrid"], 111))[108], 2/3)
        self.inputs[2][0] = 0
        row = predict(self.params, self.clubs, 111, self.inputs, [])
        self.assertAlmostEqual(dict(row)[111], .5)
        self.assertAlmostEqual(dict(conditional(row, 111))[109], .75)

    def test_reject_missing_destination(self):
        with self.assertRaises(ValueError):
            predict(self.params, self.clubs, 111, self.inputs[:-1], [])

    def test_version_isolation_and_matched_scoring(self):
        db = sqlite3.connect(":memory:")
        private = sqlite3.connect(":memory:")
        self.addCleanup(db.close)
        self.addCleanup(private.close)
        shadow.initialize(private)
        player = dict(origin=111, trade=False, models={"combined": self.base, "combined+": self.base})
        first, second = "2026-12-14", "2026-12-15"
        prospective.save(db, first, "time", "rev", {}, {"1": player, "2": player}, [])
        digest = db.execute("SELECT digest FROM days").fetchone()[0]
        shadow.store_day(private, first, "rev", digest, "params", {"1": {"legacy": self.base}})
        events = [(second, 1, 0, 111, 0), (second, 2, 0, 109, 0)]
        prospective.save(db, second, "time", "rev", {}, {}, events)
        self.assertEqual(compare(db, private, second)[1], 2)
        result = variants(self.params, self.clubs, 111, self.inputs, [], self.base)
        args = (private, first, "rev", digest, "new", {"1": result, "2": result}, shadow.STAGES)
        self.assertEqual(shadow.store_day(*args), 1)
        self.assertEqual(shadow.store_day(*args), 0)
        self.assertIn("legacy", shadow.load_day(db, private, first)["1"])
        totals, missed = compare(db, private, second)
        self.assertEqual(missed, 0)
        self.assertEqual(len(totals["leave"]["two-stage"]), 1)
        self.assertEqual(len(totals["stay"]["two-stage"]), 2)
        self.assertAlmostEqual(totals["stay"]["two-stage"][0][2], .64)
        self.assertEqual(totals["leave"]["two-stage"][0][0], 1)
        self.assertEqual(totals["leave"]["hybrid"][0][0], 0)
        self.assertFalse(compare(db, private, first)[0])
