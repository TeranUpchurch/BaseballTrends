"""Small, dependency-free guards for the private research cohorts."""
from collections import Counter
import unittest
from xml.etree import ElementTree

from acquisition_cohort import cohort, comparisons, coverage
from evaluation_rules import check_cases, contract, reliability_svg


def fixture():
    people = {pid: dict(club=pid, role="Starter", pos="Starter", n=300) for pid in range(1, 7)}
    people[4]["n"] = 450
    return dict(year=2023, people=people, traits={i: {"angle": 10*i, "speed": 90} for i in people},
                draft=[[1, 1, 9, 1, None], [30, 2, 10, 0, 1], [31, 3, 11, 0, 1]],
                events=[
                    ["2023-10-31", 1, 1, "Trade", 2, 1],
                    ["2023-11-01", 2, 1, "Trade", 2, 1],
                    ["2023-11-01", 3, 1, "Trade", 2, 1],
                    ["2023-11-02", 4, 1, "Trade", 3, 2],
                    ["2023-11-03", 5, 1, "Signed as Free Agent", 3, 0],
                    ["2023-11-03", 6, 2, "Trade", 3, 2],
                    ["2023-11-03", 7, 3, "Signed as Free Agent", 2, 0],
                    ["2023-11-04", 8, 4, "Trade", 5, 4],
                    ["2023-11-05", 9, 7, "Trade", 5, 1],
                    ["2023-11-06", 10, 8, "Signed as Free Agent", 2, 0],
                    ["2024-03-01", 11, 5, "Trade", 2, 5]])


class CohortTests(unittest.TestCase):
    def setUp(self):
        self.audit = Counter()
        self.rows = list(cohort(fixture(), range(1, 7), (["angle"], ["speed"]),
                                {7: ("AAA", "Pitcher", 250)}, self.audit))

    def test_event_club_and_repeated_players(self):
        events = [(r["event"], r["club"]) for r in self.rows if "event" in r]
        self.assertEqual(events, [(2, 2), (4, 3), (6, 3), (7, 2), (8, 5), (9, 5), (10, 2)])
        self.assertEqual(self.audit, dict(duplicate_event=1, same_club=1, unknown_origin=1))

    def test_reference_excludes_subject_club_market_and_workload(self):
        pairs = [p for p in comparisons(self.rows) if p["market"] == "trade"]
        self.assertEqual([(p["event"], p["reference"]) for p in pairs], [(2, 20), (6, 10)])
        self.assertTrue(all(p["n"] == 1 and p["metric"] == "angle" for p in pairs))

    def test_draft_class_and_range(self):
        other = [dict(r, year=2022, pid=r["pid"]+100) for r in self.rows]
        pairs = [p for p in comparisons(self.rows+other) if p["market"] == "draft"]
        self.assertEqual(len(pairs), 4)
        self.assertTrue(all(p["metric"] == "pitch" and p["n"] == 1 for p in pairs))

    def test_missing_is_counted(self):
        rows = coverage(self.rows)
        minor = next(r for r in rows if r["level"] == "AAA")
        self.assertEqual(minor["missing_all_traits"], 1)
        self.assertEqual(sum(r["unknown_origin"] for r in rows), 1)


class ContractTests(unittest.TestCase):
    def test_distinct_pools(self):
        self.assertEqual([contract(t)["choices"] for t in ("return", "away", "full")], [2, 29, 30])
        self.assertNotEqual(contract("deadline_move")["cutoff"], contract("winter_move")["cutoff"])
        self.assertNotEqual(contract("deadline_move")["primary"], contract("deadline_buyer")["primary"])

    def test_matched_decisions(self):
        row = (2021, 1, 2, 10, "2022-02-28", [])
        pool = {(2021, 10), (2021, 11)}
        self.assertEqual(check_cases([row], pool), {(2021, 11)})
        for bad in ([row, row], [(2021, 1, 2, 10, "2022-03-01", [])], [(2021, 1, 2, 9, "2021-11-01", [])]):
            with self.assertRaises(ValueError):
                check_cases(bad, pool)

    def test_reliability_plot(self):
        chart = reliability_svg({"model": dict(brier=.1, calibration=[dict(n=20, predicted=.2, observed=.25)])})
        self.assertEqual(len(ElementTree.fromstring(chart).findall(".//{*}circle")), 1)
