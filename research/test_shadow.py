"""Private runs must not modify the frozen site forecasts or see future outcomes."""
import math
import sqlite3
import unittest

import prospective
import shadow


class ShadowTests(unittest.TestCase):
    def setUp(self):
        self.archive = sqlite3.connect(":memory:")
        self.db = sqlite3.connect(":memory:")
        self.addCleanup(self.archive.close)
        self.addCleanup(self.db.close)
        shadow.initialize(self.db)
        self.player = dict(origin=111, trade=False, models={
            "combined": [[108, .6], [111, .4]], "combined+": [[111, .7], [108, .3]]})

    def day(self, day, events=(), save=True):
        prospective.save(self.archive, day, "time", "revision", {}, {"1": self.player}, events)
        if save:
            digest = self.archive.execute("SELECT digest FROM days WHERE day=?", (day,)).fetchone()[0]
            return shadow.store_day(self.db, day, "rev", digest, "hash",
                                    {"1": {"joint": [[111, .75], [108, .25]]}})

    def test_same_day_late_report_and_idempotence(self):
        day = "2026-12-13"
        self.assertEqual(self.day(day), 1)
        self.assertEqual(shadow.store_day(self.db, day, "other", "other", "other", {}), 0)
        self.day("2026-12-15", [("2026-12-14", 1, 0, 111, 0)])
        totals, missing = shadow.evaluate(self.archive, self.db, "2026-12-15")
        self.assertEqual(missing, 0)
        self.assertEqual(totals["all"]["combined"][0][:4], [0, 1, 1, 2])
        self.assertAlmostEqual(totals["returned"]["joint"][0][-1], -math.log(.75))
        self.assertFalse(totals["changed"])
        text = shadow.report(self.archive, self.db, "2026-12-15")
        versions = shadow.version_report(self.archive, self.db, "2026-12-15")
        self.assertIn("2026-12 | signings-v1 | hash | joint | 1 | 100.00%", versions)
        self.assertIn("Angels first picks", text)
        self.assertIn("Returned · 1 signing", text)
        self.assertFalse(shadow.evaluate(self.archive, self.db, day)[0])

    def test_missed_shadow_run_skips_pair(self):
        self.day("2026-12-13")
        self.day("2026-12-14", save=False)
        self.day("2026-12-15", [("2026-12-15", 1, 0, 108, 0)])
        totals, missing = shadow.evaluate(self.archive, self.db, "2026-12-15")
        self.assertEqual(missing, 1)
        self.assertFalse(totals)

    def test_corrupt_payload(self):
        self.day("2026-12-13")
        self.db.execute("UPDATE runs SET payload=x'00'")
        with self.assertRaises(ValueError):
            shadow.load_day(self.archive, self.db, "2026-12-13")

    def test_combined_corrections_and_partial_return(self):
        params = dict(clubs=[108, 111], residual=[0, math.log(2)], exposure=[0, 0],
                      joint=[0]*25, intercept=1)
        raw = prospective.encode(self.player)
        rows = shadow.challengers(self.player, params, [[0]*25]*2, None)
        self.assertEqual(prospective.encode(self.player), raw)
        self.assertEqual(len(rows), 10)
        for ranking in rows.values():
            self.assertAlmostEqual(sum(v for _, v in ranking), 1)
        home = lambda name: dict(rows[name])[111]
        self.assertAlmostEqual(home("combined/volume"), 4/7)
        self.assertLess(home("combined/volume"), home("return-0.25/volume"))
        self.assertLess(home("return-0.25/volume"), home("return-0.5/volume"))
        self.assertLess(home("return-0.5/volume"), home("combined+/volume"))
