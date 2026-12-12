"""Winter feature alignment and public field constraints."""
import unittest
from build_public import reviewed_player
from winter import signals, components, inclination
from destinations import timeline

class WinterTests(unittest.TestCase):
    def setUp(self):
        self.p=dict(role="Hitter",pos="C",n=300,quality=.78,ranks=[10,30,40])

    def test_controls(self):
        row=[i/10 for i in range(12)]
        x=signals([row],self.p,True)[0]
        self.assertEqual([x[i] for i in (4,5,7)],[0,0,0])
        self.assertEqual(signals([row],self.p,False)[0][:12],row)
        self.assertEqual(inclination(self.p),inclination(dict(self.p,club=112,price=25)))
        w=[i/29 for i in range(16)]+[0]*4
        self.assertAlmostEqual(sum(components(x,w))/10000,sum(a*b for a,b in zip(x,w)),delta=.00026)

    def test_trade_legs_sort_when_empty(self):
        event=dict(id=88,date="2026-11-01",typeDesc="Trade",toTeam=dict(id=112))
        rows=sorted(timeline([event,dict(event,person={"id":123})],2026))
        self.assertEqual([r[2] for r in rows],[0,123])

    def test_export(self):
        f=dict(teams=[[0]*10 for _ in range(29)],position="C",price=None,previous=112,
               winter=[[0]*5 for _ in range(29)],committee=[[0]*5 for _ in range(29)],risk=1540)
        reviewed_player(dict(forecast=f))
        for extra in (dict(risk="private"),dict(committee=[]),dict(winter=[["bad"]*5]*29),dict(notes="no")):
            with self.assertRaises(ValueError):
                reviewed_player(dict(forecast=dict(f,**extra)))
