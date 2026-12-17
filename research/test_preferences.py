import unittest

from preferences import ties, forecast


class PreferencesTest(unittest.TestCase):
    def setUp(self):
        self.clubs = sorted([108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119,
                             120, 121, 133, 134, 135, 136, 137, 138, 139, 140, 141, 142,
                             143, 144, 145, 146, 147, 158])

    def test_trace_single_vote_and_artifact_mismatch(self):
        from trace_trait import trace, verify, SOURCE
        from trait_estimates import estimate
        events = [dict(pid=1, year=2022, value=10, reference=40),
                  dict(pid=1, year=2023, value=20, reference=60),
                  dict(pid=2, year=2022, value=85, reference=50)]
        self.assertEqual(list(trace(events)), [(1,[2022,2023],15,50),(2,[2022],85,50)])
        row = dict(club=111, market="trade", trait="angle", **estimate(events))
        groups = {(111,"trade","angle"):events}
        artifact = dict(source=SOURCE, estimates=[row])
        self.assertEqual(verify(groups, artifact)[111,"trade","angle"]["observed"], 50)
        row["observed"] = 60
        with self.assertRaises(ValueError):
            verify(groups, artifact)

    def test_windows_exclude_repeats_and_deals_drop_together(self):
        from trait_persistence import adjacent, matched, omit_deals
        rows = [dict(year=y, date=str(y), event=i//2, market="trade", role="Starter", level="MLB",
                     workload=200, position="P", club=111 if i<2 else 112+i,
                     pid=y*10+i, traits={"angle":90 if i<2 else 40})
                for y in range(2021,2025) for i in range(5)]
        key = 111,"trade","angle"
        self.assertEqual(adjacent(rows,2023)[key],(4,50,50))
        count, unstable, sparse = omit_deals(rows,matched(rows))
        self.assertEqual(count,12)
        self.assertNotIn(key,unstable)
        self.assertIn(key,sparse)
        rows[0]["pid"] = rows[-1]["pid"]
        self.assertEqual(adjacent(rows,2023)[key],(3,50,50))

    def test_cutoff_and_executive_overlap(self):
        people = {"1": ["AZ", [[2020, 112], [2024, 109]]]}
        for year in (2022, 2023):
            staff = {f"{year}-{c}": [4] if c == 111 else [] for c in self.clubs}
            staff["2020-112"] = [4]
            rows = dict(zip(self.clubs, ties(year, 1, people, staff, self.clubs)))
            self.assertEqual(rows[109], [1, 0, 0, 0])
            self.assertEqual(rows[111], [0, 0, 1, int(year == 2023)])
            self.assertEqual(rows[112][1], 1)

    def test_preserves_base_and_return(self):
        params = dict(quality={"1": 0}, ties={"1": [[0]*4, [1]*4, [0]*4]},
                      clubs=[1, 2, 3], club=[[0]*4]*3,
                      models={"birthplace": dict(cols=[0], weights=[1])})
        controls = {key: [[1, .2], [2, .4], [3, .4]] for key in
                    ("two-stage", "rolling", "hybrid", "changes", "competition+changes")}
        result = forecast(params, 1, None, 1, controls)
        row = dict(result["birthplace"])
        self.assertAlmostEqual(sum(row.values()), 1)
        self.assertEqual(row[1], .2)
        self.assertGreater(row[2], row[3])
        self.assertNotIn("birthplace", controls)
