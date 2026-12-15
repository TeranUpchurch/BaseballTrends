"""Small dependency-free fixtures for no-lookahead, matched comparisons and null cases."""
from hashlib import sha256
from pathlib import Path
import tempfile
import unittest

from preference_replay import alignment
from trait_validation import History, blocks, group_by_key, locked, observations, screen


def acquisition(pid, year=2021, club=None, value=50, n=150, market="trade"):
    return dict(pid=pid, year=year, club=club or pid, market=market, workload=n,
                level="MLB", role="Starter", position="Starter", traits={"angle": value})


class PreferenceTests(unittest.TestCase):
    def test_exclusion_rebuilds_peers_and_reapplies_minimum(self):
        rows = [acquisition(i, value=i*10) for i in range(1, 6)]
        history = History(rows, 2022)
        key = (1, "trade", "angle")
        self.assertEqual(history.base[key][0]["reference"], 35)
        self.assertEqual(history.excluding(5)[key][0]["reference"], 30)
        self.assertNotIn(key, history.excluding(1))
        self.assertEqual(History(rows[:4], 2022).excluding(4), {})
        self.assertEqual(history.base[key][0]["reference"], 35)

    def test_same_season_and_future_never_enter(self):
        rows = [acquisition(i, year, value=i*9) for i in range(1, 5) for year in range(2021, 2024)]
        hist = History(rows, 2022)
        self.assertEqual({r["year"] for records in hist.base.values() for r in records}, {2021})
        self.assertEqual(History(rows, 2021).base, {})

    def test_identity_and_market_boundaries(self):
        rows = [acquisition(i) for i in range(1, 4)]
        rows.extend([acquisition(4, club=1), acquisition(5, market="signing"), acquisition(6, n=275)])
        key = (1, "trade", "angle")
        self.assertNotIn(key, group_by_key(observations(blocks(rows))))
        self.assertIn(key, group_by_key(observations(blocks(rows, "wide"))))

    def test_missing_signal_is_neutral_and_shrinkage_reduces_magnitude(self):
        history = History([acquisition(i, value=10*i) for i in range(1, 5)], 2022)
        def values(traits, k=10, market="trade"):
            return alignment(history, 10, traits, [1, 4, 5], market, k)
        self.assertEqual(values({}), [0, 0, 0])
        self.assertEqual(values({"angle": 80}, market="signing"), [0, 0, 0])
        self.assertEqual(values({"angle": 50}), [0, 0, 0])
        self.assertLess(values({"angle": 80})[0], 0)
        self.assertGreater(values({"angle": 80})[1], values({"angle": 80}, 40)[1])
        self.assertEqual(values({"angle": 80})[2], 0)

    def test_stable_but_unproven_and_sparse_are_distinct(self):
        rows = [acquisition(10*i+c, year=2021+i%3, club=c, value=100 if c == 1 else 10)
                for i in range(8) for c in range(1, 5)]
        result = screen(rows, repeats=9)
        self.assertEqual(result, screen(rows, repeats=9))
        self.assertEqual(result[0]["status"], "unsupported")
        self.assertGreaterEqual(result[0]["adjusted_p"], .1)
        self.assertEqual(screen(rows[:4], repeats=9)[0]["status"], "insufficient")

    def test_only_newline_conversion_allowed_on_frozen_inputs(self):
        with tempfile.TemporaryDirectory() as tmp:
            name = "fixture-"+sha256(b'{}\n').hexdigest()[:12]
            path = Path(tmp)/(name+".json")
            path.write_bytes(b'{}\r\n')
            self.assertEqual(locked(Path(tmp), name), {})
            path.write_bytes(b'[]\n')
            with self.assertRaises(ValueError):
                locked(Path(tmp), name)
