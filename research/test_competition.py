"""Competition timing, substitution and prospective control tests."""
import unittest

from competition import forecast, market, signals, similarity


class MarketTests(unittest.TestCase):
    def setUp(self):
        self.clubs = [1, 2, 3]
        self.players = {"7": [1, "Starter", 0, 0, 0, 0, 0],
                        "8": [2, "Starter", 0, 0, 0, 0, 0],
                        "9": [3, "C", 0, 0, 0, 0, 0]}
        self.events = [("2026-11-01", 1, 8, "Declared Free Agency", 0, 2),
                       ("2026-11-02", 2, 8, "Signed as Free Agent", 3, 0),
                       ("2026-11-04", 3, 8, "Trade", 1, 3),
                       ("2026-11-05", 4, 8, "Released", 0, 1),
                       ("2026-11-06", 5, 8, "Retired", 0, 0)]

    def rows(self, cutoff):
        pool = market(self.events, 2026, cutoff)
        return signals(self.players, pool, 7, self.clubs, [[0]*7]*3, cutoff)

    def test_prior_dates_only_and_last_assignment_wins(self):
        self.assertEqual(market(self.events, 2026, "2026-11-01"), {})
        before = self.rows("2026-11-02")
        self.assertGreater(before[1][0], before[2][0])
        self.assertTrue(all(row[0] > 0 for row in before))
        after = self.rows("2026-11-03")
        self.assertTrue(all(row[0] == 0 for row in after))
        self.assertEqual(after[1][4], 1)
        self.assertEqual(after[2][2], 1)
        self.assertGreater(after[2][3], self.rows("2026-11-04")[2][3])
        self.assertEqual(self.rows("2026-11-05"), [[0]*5]*3)
        self.assertGreater(self.rows("2026-11-06")[1][0], 0)
        self.assertEqual(self.rows("2026-11-07"), [[0]*5]*3)

    def test_no_self_or_unrelated_pressure(self):
        pool = {k: (0, "2026-11-02") for k in ("7", "9", "unknown")}
        rows = signals(self.players, pool, 7, self.clubs, [[0]*7]*3, "2026-11-03")
        self.assertEqual(rows, [[0]*5]*3)
        other = self.players["8"].copy()
        other[-1] = 1
        self.assertLess(similarity(self.players["7"], other), 1)

    def test_reallocation_preserves_home_mass_and_baselines(self):
        params = dict(season=2026, clubs=self.clubs, profiles=self.players,
                      roster={"7": [1, "Starter", 1, 1, 10], "8": [2, "Starter", 1, 1, 10]},
                      budgets={str(c): 100 for c in self.clubs},
                      models={"competition": dict(cols=[34], weights=[-1])})
        controls = {k: [[1, .4], [2, .3], [3, .3]] for k in ("two-stage", "hybrid", "rolling", "changes")}
        result = forecast(params, self.events, None, "2026-11-02", 7, None, [[0]*25]*3, 1, controls)
        row = dict(result["competition"])
        self.assertAlmostEqual(sum(row.values()), 1)
        self.assertAlmostEqual(row[1], .4)
        self.assertGreater(row[2], row[3])
        self.assertNotIn("competition", controls)
