import unittest

from preferences import ties, forecast


class PreferencesTest(unittest.TestCase):
    def setUp(self):
        self.clubs = sorted([108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119,
                             120, 121, 133, 134, 135, 136, 137, 138, 139, 140, 141, 142,
                             143, 144, 145, 146, 147, 158])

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
