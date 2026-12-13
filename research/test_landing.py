import unittest
import destinations as d
from landing_data import combined, PARTS, validate


class LandingTest(unittest.TestCase):
    def test_origin_without_self(self):
        club=min(d.SLUGS)
        p=dict(pos="C",role="Hitter",n=450,quality=.8,ranks=[90]*3,price=None,club=club)
        values=dict.fromkeys(d.SLUGS,80)
        season=({1:p,2:{**p,"n":100}},values,values)
        state=d.context(season,[],"2026-11-01",2026)
        clubs,_,raw=d.features(season,state,1,all_clubs=True)
        self.assertEqual(len(clubs),30)
        self.assertEqual(raw[clubs.index(club)][:2],[-1,-100])
        self.assertEqual(len(d.features(season,state,1)[0]),29)

    def test_terms_and_salary(self):
        self.assertEqual(sorted(sum(PARTS,())),list(range(25)))
        x=[1]*25
        self.assertEqual(sum(combined(x,x,None)),220000)
        self.assertEqual(sum(combined(x,x,20)),250000)

    def test_numeric_export(self):
        obj={"tables":[[[[1]*6]*4]*4]*2,"players":{"1":[[min(d.SLUGS)]+[0]*26,[[c]+[0]*12 for c in sorted(d.SLUGS)]]}}
        validate(obj)
        obj["players"]["1"][0][1]="private"
        with self.assertRaises(ValueError):validate(obj)
