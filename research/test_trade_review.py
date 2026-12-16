"""Synthetic events exercise fixed snapshots, multi-club deals and delayed review."""
from datetime import date, timedelta
import sqlite3
import unittest

from prospective import SLUGS, model_versions, save
from trade_review import CONTROL, TRIAL, components, market_report, stats


def forecast(origin, target, missing=False):
    base = [[c, 1/29] for c in SLUGS if c != origin]
    models = {CONTROL: base}
    if not missing:
        models[TRIAL] = [[c, .995 if c == target else .005/28] for c, _ in base]
    return dict(trade=True, origin=origin, models=models)


class TradeReview(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.addCleanup(self.db.close)

    def record(self, day, players, events=(), revision=1):
        versions = model_versions(2027)
        versions[2] = [20270000 + revision*100] * len(versions[2])
        roster = [[int(p), None, "MLB", "RP" if p == "2" else "C", None] for p in players]
        context = dict(clubs={}, roster=roster, modelVersions=versions)
        save(self.db, day, "fixture", "test", context, players, events)

    def test_connected_and_unrelated_trades(self):
        day = "2027-07-03"
        groups = components([(day, 1, 108, 109), (day, 2, 111, 112), (day, 3, 109, 111),
                             (day, 4, 114, 115), ("2027-07-04", 5, 108, 109)])
        self.assertEqual(groups[day, 108], groups[day, 112])
        self.assertNotEqual(groups[day, 108], groups[day, 114])
        self.assertNotEqual(groups[day, 108], groups["2027-07-04", 108])

    def test_deadline_is_required_and_inclusive(self):
        self.record("2027-07-01", {"1": forecast(108, 109), "2": forecast(109, 108, True)})
        self.record("2027-08-05", {}, [("2027-07-30", 1, 1, 109, 108),
                                      ("2027-07-30", 2, 1, 108, 109),
                                      ("2027-07-31", 3, 1, 108, 109)])
        self.assertEqual(market_report(self.db, "deadline", "2027-08-05", {})["status"],
                         "awaiting official deadline")
        out = market_report(self.db, "deadline", "2027-08-05", {"2027": "2027-07-30"})
        self.assertEqual(out["total"], dict(eligible=2, paired=0, deals=0, missing=2))
        self.assertEqual(out["roles"]["C"]["paired"], 0)
        self.assertFalse(out["seasons"][2027]["excluded"])

    def test_wrong_origin_duplicate_and_second_move(self):
        self.record("2027-11-01", {str(i): forecast(108, 109) for i in range(1, 4)})
        self.record("2028-03-01", {}, [("2027-11-02", 1, 1, 109, 108),
                                      ("2027-11-02", 2, 1, 109, 110),
                                      ("2027-11-02", 3, 1, 109, 108),
                                      ("2027-11-02", 3, 1, 111, 108),
                                      ("2027-12-15", 1, 1, 110, 109)])
        out = market_report(self.db, "winter", "2028-03-01", {})
        self.assertEqual(out["seasons"][2027]["excluded"], dict(wrong_origin=1, ambiguous=1, later_trade=1))
        self.assertEqual(out["total"]["paired"], 1)
        self.assertNotIn(TRIAL, out["total"])

    def test_no_substitution_or_version_pooling(self):
        self.record("2027-11-02", {})
        self.record("2028-11-01", {}, revision=2)
        self.assertIn("missing_cutoff", market_report(self.db, "winter", "2028-03-01", {})["seasons"][2027])
        with self.assertRaisesRegex(ValueError, "revision"):
            market_report(self.db, "winter", "2029-03-01", {})

    def test_equal_deal_weight(self):
        hit, miss = (1., 1., .1, .95), (0., 0., 5., .1)
        rows = [(1, "C", (hit, miss))] * 4 + [(2, "C", (miss, hit))]
        self.assertEqual(stats(rows, True)[TRIAL]["first"], .5)

    def test_closed_seasons_only(self):
        for year in [2027, 2028]:
            self.record(f"{year}-11-01", {str(i): forecast(108, 109) for i in range(75)})
            self.record(f"{year+1}-03-01", {}, [
                ((date(year, 11, 2) + timedelta(days=i)).isoformat(), i, 1, 109, 108) for i in range(75)])
        self.assertEqual(market_report(self.db, "winter", "2029-02-28", {})["status"], "collecting")
        out = market_report(self.db, "winter", "2029-03-01", {})
        self.assertEqual(out["status"], "manual review")
        self.assertEqual(out["total"]["deals"], 150)
