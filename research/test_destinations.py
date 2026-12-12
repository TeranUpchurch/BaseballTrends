import unittest
from destinations import context,forecast,SLUGS,softmax


class DestinationTests(unittest.TestCase):
    def setUp(self):
        self.season=({1:dict(pos="C",role="Hitter",club=120,n=300,quality=.8,price=25,ranks=[40,40,40]),
                      2:dict(pos="C",role="Hitter",club=110,n=200,quality=.7,price=None,ranks=[50,50,50])},
                     {c:c for c in SLUGS},{c:80 for c in SLUGS})

    def test_timing(self):
        moves=[("2026-11-10",1,2,"Trade",111,110),("2026-11-11",2,1,"Signed as Free Agent",111,None)]
        state=context(self.season,moves,"2026-11-11",2026)
        self.assertEqual(state[2][111],1)
        self.assertEqual(state[3][111,"C"],1)
        self.assertEqual(state[4][110,"C"],1)
        self.assertEqual(state[0][120,"C"][0][0],1)
        self.assertEqual(forecast(self.season,state,1,False),
                         forecast(self.season,context(self.season,moves[:1],"2026-11-11",2026),1,False))

    def test_no_return_feature_or_price_leak(self):
        state=context(self.season,[],"2026-11-11",2026)
        rows=forecast(self.season,state,1,False)["teams"]
        self.assertEqual(set(r[0] for r in rows),set(SLUGS)-{120})
        trade=forecast(self.season,state,1,True)
        self.season[0][1]["price"]=None
        self.assertEqual(trade,forecast(self.season,state,1,True))
        self.assertNotEqual(rows,forecast(self.season,state,1,False)["teams"])
        self.assertAlmostEqual(sum(softmax([1000,1002,-2000])),1)
