import unittest
from pathlib import Path
import lab_data
from park_lab import contact, bucket


class LabTest(unittest.TestCase):
    def test_field_orientation_and_boundaries(self):
        row = dict(hc_x="25", hc_y="98.9", launch_speed="101", launch_angle="20", events="double")
        self.assertEqual(contact(row), [-45, 354, 101, 20, 2])
        self.assertEqual(bucket(contact(row)), (0, 3, 4))
        row["hc_x"] = "225"
        self.assertEqual(bucket(contact(row)), (8, 3, 4))
        row["launch_speed"] = ""
        self.assertIsNone(contact(row))

    def test_snapshot(self):
        clubs = {str(i): [0]*12 for i in range(100,130)}
        hitter = [None, [[0]*30 for _ in clubs], [[0, 130, 99, 20, 1]]]
        data = dict(development=dict(groups={}, profiles={}),
                    parks=dict(layout=clubs, batters={"1": hitter}),
                    operations=dict(office={k:{} for k in ("-1","0","1")},
                                    grades=dict(all={}, office={}), pressure={}),
                    deadline=dict(teams={k:[50,30,.7] for k in clubs}, players={}, weights=[0]*11))
        lab_data.validate(data)
        for bad in ("private", float("nan"), False):
            hitter[1][0][0] = bad
            with self.assertRaises(ValueError):
                lab_data.validate(data)
        hitter[1][0][0] = 0
        data["development"]["groups"]["unreviewed"] = [1,2,3,4]
        with self.assertRaises(ValueError):
            lab_data.validate(data)

    def test_exported_season(self):
        snapshot = {"season":2026}
        lab_data.attach(snapshot, Path(__file__).resolve().parents[1]/"data")
        if "lab" not in snapshot:
            self.skipTest("Season study unavailable")
        parks = snapshot["lab"]["parks"]
        self.assertGreater(len(parks["batters"]), 450)
        self.assertGreater(parks["layout"]["111"][6], 37)
        for hr, parts, balls in parks["batters"].values():
            self.assertGreaterEqual(len(balls), 30)
            for sector in zip(*parts):
                self.assertLessEqual(abs(sum(sector)), 15)
