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
        data["minorParks"] = {"batters":{"2":[30,hitter[1],hitter[2]*30]}}
        lab_data.validate(data)
        data["minorParks"]["batters"]["2"][0] = 31
        with self.assertRaises(ValueError):
            lab_data.validate(data)
        del data["minorParks"]
        for bad in ("private", float("nan"), False):
            hitter[1][0][0] = bad
            with self.assertRaises(ValueError):
                lab_data.validate(data)
        hitter[1][0][0] = 0
        data["development"]["groups"]["unreviewed"] = [1,2,3,4]
        with self.assertRaises(ValueError):
            lab_data.validate(data)

    def test_position_and_mechanics(self):
        snapshot = {"season":2026}
        lab_data.attach(snapshot, Path(__file__).resolve().parents[1]/"data")
        if "position" not in snapshot.get("lab",{}):
            self.skipTest("Position study unavailable")
        data=snapshot["lab"]
        pos=data["position"]
        import math
        for side in pos["starts"]:
            self.assertLess(math.hypot(*side[3][4]), math.hypot(*side[30][4]))
        for values in pos["signals"].values():
            for j in (0,30):
                self.assertLessEqual(abs(sum(values[j:j+30])),15)
        m=data["mechanics"]
        for key,records in m["examples"].items():
            row=m["groups"][key]
            self.assertAlmostEqual(sum(x[4] for x in records)/(12+len(records)),row[3],delta=.006)
            self.assertEqual(sum(row[6::2]),len(records))
            if int(key.split("-")[0])>=27:
                self.assertTrue(all(x[1]>=2025 for x in records))
        m["examples"]["3-139"][0][0]="unexpected"
        with self.assertRaises(ValueError):
            lab_data.validate(data)

    def test_transformation_intervals(self):
        snapshot={"season":2026}
        lab_data.attach(snapshot, Path(__file__).resolve().parents[1]/"data")
        if "transform" not in snapshot.get("lab",{}):
            self.skipTest("Projection cache unavailable")
        data=snapshot["lab"]
        projection=data["transform"]
        self.assertEqual(len(projection["quality"]),26)
        for profile in projection["profiles"].values():
            for key,row in profile.items():
                k=int(key)
                if k in range(20,25) or k%4==3:
                    self.assertTrue(all(0<=v<=100 for v in row[:32]))
                if k not in range(20,25):
                    for value,n in zip(row[2:32],row[32:]):
                        if n<3:self.assertEqual(value,row[1])
        projection["quality"]["0"][1]="unexpected"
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
