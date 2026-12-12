"""Coverage tests that do not need downloaded pitch logs."""
import unittest

from leadership import TENURES
from refresh_daily import SLUGS
from statcast import enrich, metrics


class TrackingTests(unittest.TestCase):
    def setUp(self):
        self.line = dict(id=11, role="Starter", performanceYear=2026, level="MLB")
        self.data = {
            "pit": {"11": {"release_extension_n": 50, "release_extension": 350}},
            "types": {"11:FF": {"velocity": 40*91, "move": 40},
                      "11:SI": {"velocity": 10*86, "move": 10},
                      "11:FC": {"velocity": 70*85, "move": 70}},
            "bat": {}, "coverage": {}
        }

    def test_combined_fastballs_and_independent_extension(self):
        values = metrics(self.data, self.line)
        self.assertEqual(values["fastball"], ([90], [50]))
        self.assertEqual(values["extensionAll"], ([7], [50]))
        self.assertNotIn("delivery", values)
        del self.data["types"]["11:SI"]
        self.assertNotIn("fastball", metrics(self.data, self.line))

    def test_other_levels_are_independent_and_repeatable(self):
        p = self.line
        snapshot = dict(season=2026, players=[p], coverage={})
        for _ in range(2):
            enrich(snapshot, {"AAA": self.data})
            self.assertNotIn("tracking", p)
            self.assertEqual(p["statcastSplits"]["AAA"]["fastball"]["values"], [90])
        p.update(level="AAA", performanceYear=2025)
        enrich(snapshot, {"AAA": self.data})
        self.assertNotIn("tracking", p)
        p.update(performanceYear=2026)
        enrich(snapshot, {"AAA": self.data})
        self.assertNotIn("statcastSplits", p)
        self.assertEqual(p["tracking"]["extensionAll"]["n"], [50])

    def test_all_clubs_have_a_decision_maker(self):
        self.assertEqual(TENURES.keys(), SLUGS.keys())
        self.assertEqual(len(TENURES), 30)
