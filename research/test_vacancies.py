import unittest

from vacancies import chart, features, forecast, project


class TestVacancies(unittest.TestCase):
    def setUp(self):
        self.params = dict(season=2026, clubs=[1, 2, 3], budgets={"1": 100, "2": 100, "3": 100},
                           roster={"7": [1, "Starter", 1, 1, 30], "8": [2, "Starter", 1, 1, 20],
                                   "9": [3, "C", .5, .5, 10]})
        self.events = [("2026-11-01", 1, 8, "Trade", 3, 2),
                       ("2026-11-02", 2, 9, "Released", 0, 3),
                       ("2026-11-03", 3, 9, "Signed as Free Agent", 2, 0),
                       ("2026-11-04", 4, 7, "Signed as Free Agent", 2, 0)]
        self.ctx = {"clubs": {str(c): {"payroll": {"2027": {"estPayroll": 80e6}},
                                       "depth": [dict(mlbamid=c, position="SP", proj_PT=c*50)]}
                              for c in self.params["clubs"]}}

    def test_trade_fills_buyer_and_opens_seller_without_same_day_leakage(self):
        before = project(self.params, self.events, "2026-11-01", 7)
        after = project(self.params, self.events, "2026-11-02", 7)
        self.assertEqual(before[1], {2: 20, 3: 5})
        self.assertEqual(after[1], {3: 25})
        self.assertEqual(after[0][2, "Starter"], 0)
        self.assertEqual(after[0][3, "Starter"], 1)
        _, seller, buyer = features(self.params, 7, 25, before, after)
        for i in (0, 2, 4):
            self.assertGreater(seller[i], buyer[i])
        self.assertEqual(project(self.params, self.events, "2026-11-03", 7)[1], {3: 20})
        self.assertEqual(project(self.params, self.events, "2026-11-05", 7)[1], {3: 20, 2: 10})

    def test_chart_units_and_candidate_exclusion(self):
        load, bill = chart(self.ctx, self.params, 2)
        self.assertAlmostEqual(load[3, "Starter"], 150/155)
        self.assertEqual(load[2, "Starter"], 0)
        self.assertEqual(bill[1], 80)
        self.ctx["clubs"]["1"]["depth"] = []
        with self.assertRaises(ValueError):
            chart(self.ctx, self.params, 2)

    def test_forward_does_not_change_return_or_controls(self):
        controls = {"two-stage": [[1, .4], [2, .3], [3, .3]]}
        self.params["models"] = {key: dict(state=key, cols=[1], weights=[1])
                                 for key in ("opening", "rolling", "chart")}
        out = forecast(self.params, self.events, self.ctx, "2026-11-01", 7, None,
                       [[0], [0], [0]], 1, controls)
        self.assertEqual(list(controls), ["two-stage"])
        self.assertEqual(out["opening"][0][0], 3)
        self.assertEqual(out["rolling"][0][0], 2)
        for row in out.values():
            self.assertAlmostEqual(dict(row)[1], .4)
            self.assertAlmostEqual(sum(dict(row).values()), 1)
