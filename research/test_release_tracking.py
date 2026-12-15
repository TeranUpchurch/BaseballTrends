"""Dependency-free checks of risk sets, sparse evidence and archived releases."""
import sqlite3
import unittest

from prospective import MARKETS, audit, model_versions, report, save, validate
from trade_benchmark import risk_set
from trait_estimates import estimate


class VersionTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.addCleanup(self.db.close)

    def issue(self, day, versions=None, events=()):
        models = {k+suffix: [[108, .75], [109, .25]] for k in MARKETS[0] for suffix in ("", "+")}
        context = {"clubs": {}}
        if versions:
            context["modelVersions"] = versions
        return save(self.db, day, "time", "code", context,
                    {"1": dict(trade=False, origin=109, models=models)}, events)

    def test_original_release_and_late_outcomes(self):
        old, current = model_versions(2026), model_versions(2026)
        current[0][0] += 100
        self.issue("2026-12-30")
        self.issue("2026-12-31", old)
        self.assertFalse(self.issue("2026-12-31", current))
        self.issue("2027-01-01", current)
        self.issue("2027-01-03", current, [("2027-01-01", 1, 0, 108, 0), ("2027-01-02", 1, 0, 109, 0)])
        audit(self.db, "2026-12-31")
        data = report(self.db, "2027-01-03")
        validate(data)
        epochs, records = data[7]
        self.assertEqual([r[1][0][0] for r in epochs], [0, 20260100, 20260200])
        self.assertEqual([r[1:4] for r in records[:2]], [[1, "2027-01", 1], [2, "2027-01", 1]])
        self.assertEqual([r[4][0][0] for r in records[:2]], [1, 0])
        records[0][3] += 1
        with self.assertRaises(ValueError):
            validate(data)

    def test_no_revision_or_private_context_in_export(self):
        self.issue("2026-12-30", model_versions(2026))
        data = report(self.db, "2026-12-30")
        self.assertNotIn("code", str(data))
        self.assertNotIn("clubs", str(data))
        data[7][0][0][1][0][0] = "private"
        with self.assertRaises(ValueError):
            validate(data)


class TradeTests(unittest.TestCase):
    def test_risk_set_retains_nonmovers_and_excludes_ambiguous_members(self):
        roster = [(1, 108, {}), (2, 109, {}), (3, 108, {}), (3, 109, {})]
        events = [(d, i, p, "Trade", 109, 108) for i, (d, p) in enumerate([
            ("2024-07-01", 1), ("2024-07-30", 1), ("2024-07-30", 1),
            ("2024-07-10", 2), ("2024-07-11", 3), ("2024-07-31", 2)])]
        rows, audit_counts = risk_set(roster, events, [108, 109], "2024-07-02", "2024-07-30")
        self.assertEqual(len(rows), 2)
        self.assertEqual(rows[0][-1], (109, "2024-07-30", 1))
        self.assertIsNone(rows[1][-1])
        self.assertEqual(audit_counts["repeat"], 1)
        self.assertEqual(audit_counts["excluded_roster_rows"], 2)

    def test_trait_shrinkage_and_omitted_season(self):
        rows = [dict(pid=pid, year=y, value=v, reference=50) for pid, y, v in
                [(1, 2021, 90), (1, 2021, 90), (2, 2022, 40), (3, 2023, 40)]]
        result = estimate(rows)
        self.assertEqual(result["n"], 3)
        self.assertLess(result["shrunk"], result["gap"])
        self.assertFalse(result["stable_sign"])
        self.assertNotIn("player_se", estimate(rows[:2]))
