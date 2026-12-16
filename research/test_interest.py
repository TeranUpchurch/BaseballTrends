"""Synthetic fixtures only. No reports, caches or network access required."""
from importlib.util import find_spec
import unittest

from interest import interested, review, shift, shortlist


class InterestTests(unittest.TestCase):
    def setUp(self):
        self.item = dict(player=1, source="Example", day="2024-07-19",
                         url="https://www.mlb.com/news/example")
        self.data = dict(scope="manual-private", links=[dict(self.item, clubs=[2])], closed=[])

    def lookup(self, day="2024-07-19"):
        return interested(review(self.data), 1, "2024-06-01", day, "2024-07-27")

    def test_frozen_cutoff_and_duplicate(self):
        self.data["links"] *= 2
        self.data["links"].append(dict(self.item, player=4, clubs=[3]))
        self.assertEqual(self.lookup("2024-07-01"), set())
        self.assertEqual(self.lookup(), {2})
        self.assertIsNone(self.lookup("2024-07-27"))

    def test_agreement_before_transaction(self):
        self.data["closed"].append(self.item)
        self.assertIsNone(self.lookup())

    def test_review_guards(self):
        for key, value in (("source", ""), ("day", "20240719"), ("body", "text"),
                           ("url", "https://www.mlb.com.example.org/news/test")):
            with self.assertRaises(ValueError):
                review(dict(self.data, links=[dict(self.item, clubs=[2], **{key: value})]))
        with self.assertRaises(ValueError):
            review(dict(self.data, scope="public"))

    def test_ties_and_missing_projection(self):
        self.assertEqual(shortlist(dict(enumerate([7, 6, None, 5, 4, 3, 3, 1]))), {0, 1, 3, 4, 5, 6})

    @unittest.skipUnless(find_spec("numpy"), "Optional research dependency")
    def test_external_odds_only(self):
        import numpy as np
        base = np.log([.2, .4, .4])
        clubs = [1, 2, 3]
        np.testing.assert_allclose(np.exp(shift(base, clubs, 1, {1}, 2)), [.3, .4, .3])
        np.testing.assert_array_equal(shift(base, clubs, -1, set(), 2), base)
        with self.assertRaises(ValueError):
            shift(base, clubs, 1, {2}, 2)
