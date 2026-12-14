"""Use artificial days so the archive can be tested before a real move."""
import sqlite3
import unittest

from prospective import MARKETS, audit, report, save, validate


def player(trade=False):
    models = {key: [[111, .6], [110, .4]] for key in MARKETS[trade]}
    if not trade:
        models.update({key + "+": [[110, .7], [111, .3]] for key in MARKETS[trade]})
    return dict(trade=trade, origin=108 if trade else 110, models=models)


class ProspectiveTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.addCleanup(self.db.close)

    def write(self, day, players, events=()):
        return save(self.db, day, "fixture", "test", {}, players, events)

    def test_digest_detects_corruption(self):
        day = "2026-12-13"
        save(self.db, day, "fixture", "test", {"clubs": {}}, {"11": player(), "2": player()}, [])
        self.assertEqual(audit(self.db, day)["free"], 2)
        self.db.execute("UPDATE predictions SET payload=x'00' WHERE player=11")
        with self.assertRaises(ValueError):
            audit(self.db, day)

    def test_frozen_before_moves(self):
        day, later = "2026-12-13", "2026-12-14"
        self.assertTrue(self.write(day, {"1": player(), "2": player(True)}))
        self.assertFalse(self.write(day, {"1": player(True)}))
        events = [(day, 1, 0, 111, 0), (later, 1, 0, 110, 0),
                  (later, 2, 1, 111, 108), (later, 3, 0, 111, 0)]
        self.write(later, {"3": player()}, events * 2)
        self.assertEqual(report(self.db, day)[5][0][0][0], 0)
        data = report(self.db, later)
        validate(data)
        self.assertEqual(data[:5], [day, later, 2, 1, 0])
        base, boost, trades = data[5]
        for scores in (base, boost, trades):
            self.assertEqual(scores[0][0], 1)
        self.assertEqual(base[0][1][0], [0, 1, 1, 2])
        self.assertEqual(boost[0][1][0], [1, 1, 1, 1])
        self.assertEqual(trades[0][1][0], [1, 1, 1, 1])
        old = report(self.db, "2027-02-01")[5][0]
        self.assertEqual([r[0] for r in old], [1, 0, 1])

    def test_no_stale_or_wrong_market(self):
        self.write("2026-12-13", {"1": player()})
        self.write("2026-12-14", {"2": player(True), "3": player(True)})
        day = "2026-12-15"
        self.write(day, {}, [(day, 1, 0, 111, 0), (day, 2, 0, 111, 0), (day, 3, 1, 111, 109)])
        data = report(self.db, day)
        self.assertTrue(all(table[0][0] == 0 for table in data[5]))
        data[5][0][0][1][0] = ["private"]
        with self.assertRaises(ValueError):
            validate(data)

    def test_ties_and_late_report(self):
        row = player()
        row["models"]["combined"] = [[110, .5], [111, .5]]
        self.write("2026-12-13", {"1": row})
        self.write("2026-12-15", {"1": player()})
        self.write("2026-12-16", {}, [("2026-12-14", 1, 0, 111, 0)])
        self.assertEqual(report(self.db, "2026-12-16")[5][0][0][1][0], [.5, 1, 1, 1.5])

    def test_consensus_and_bands(self):
        row = player()
        # Three votes and four ties cannot make a majority.
        for key in MARKETS[0][:4]:
            row["models"][key] = [[110, .5], [111, .5]]
        self.write("2026-12-13", {"1": row})
        self.assertEqual(report(self.db, "2026-12-13")[6], [[], [[110, 1, 1]], []])
        day = "2026-12-14"
        self.write(day, {"2": player(True)}, [(day, 1, 0, 110, 0)])
        data = report(self.db, day)
        validate(data)
        self.assertEqual(data[6], [[], [], [[111, 1, 1]]])
        self.assertEqual(data[5][0][0][2][0], [1, 0, None, [[0], [0], [0], [1, .5, .5]]])
        self.assertEqual(data[5][1][0][2][0][1], .5)
        data[6][2][0][1] = 100
        with self.assertRaises(ValueError):
            validate(data)

    def test_clustered_error_and_band_boundaries(self):
        from prospective import diagnostic
        sample = [(i, [int(i % 2 == 0), 0, 0, 0, [.05, .1, .2][i % 3]]) for i in range(30)]
        base = [(i, [0]) for i in range(30)]
        groups, gap, radius, bins = diagnostic(sample, base)
        self.assertEqual((groups, gap), (30, .5))
        self.assertAlmostEqual(radius, 1.96 * .5 / 29**.5, places=5)
        self.assertEqual([r[0] for r in bins], [0, 10, 10, 10])
        # Doubling each package size should not shrink its uncertainty.
        self.assertEqual(diagnostic(sample*2, base*2)[2], radius)
