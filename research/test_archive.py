import unittest

from minor_lines import validate
from winter_market import terms, VARIANTS


class ArchiveTests(unittest.TestCase):
    def test_league_and_stat_allowlist(self):
        row = [2026, 16, "DSL", "hitting", {"avg": ".275"}]
        validate({"12": [row, [2025, 11, "INT", "SS", {"assists": 19}]]}, 2026)
        for i, invalid in enumerate([2024, 11, "PCL", "private", {"name": "1"}]):
            bad = row.copy()
            bad[i] = invalid
            with self.assertRaises(ValueError):
                validate({"12": [bad]}, 2026)
        with self.assertRaises(ValueError):
            validate({"12": [[2026, 16, "ACL", "pitching", {"era": "private"}]]}, 2026)

    def test_service_and_guarantees(self):
        self.assertEqual(terms({}), (None, None))
        self.assertEqual(terms({"service": 171}), (5, None))
        self.assertEqual(terms({"service": 172}), (4, None))
        self.assertEqual(terms({"service": 1204, "annual": 10}), (0, 10))
        self.assertEqual(terms({"service": 1204, "fixed": [17, 19], "annual": 10}), (2, 17))

    def test_all_additions_keep_need(self):
        self.assertEqual(len(set(map(tuple, VARIANTS.values()))), 15)
        for cols in VARIANTS.values():
            self.assertEqual(cols[0], 0)
            self.assertTrue(all(14 <= k <= 20 for k in cols[1:]))
