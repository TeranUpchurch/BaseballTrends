"""Point-in-time affiliation and historical neighbor safeguards."""
from collections import defaultdict
import importlib.util
import unittest

from connections import Move, adjust, connections, features, neighbors


def move(pid, year=2022, club=109, role="Hitter", event=0):
    return Move(year,pid,108,club,role,"C",(1.,),{},event)


class ConnectionTests(unittest.TestCase):
    def test_distinct_history_and_organizational_only(self):
        clubs = {(2021,109):{1,2,3},(2022,109):{1,2,4}}
        years = {("fullSeason",2021,1):{109},("fullSeason",2022,1):{109},
                 ("fullRoster",2022,1):{110},("fullRoster",2020,1):{111,112},
                 ("fullSeason",2023,1):{112},("fullSeason",2014,1):{111}}
        current = defaultdict(set,{109:{1,2},110:{3,4}})
        x = connections((clubs,years),2023,1,108,[109,110,111,112],current)
        self.assertEqual(x["former"],[1,0,0,0])
        self.assertEqual(x["tenure"],[2,0,0,0])
        self.assertEqual(x["organization"],[0,1,0,0])
        self.assertEqual(x["overlap"],[1,2,0,0])

    def test_exclude_subject_future_ineligible_and_repeat(self):
        peers = [move(1),move(2,2021),move(2,2022,110),move(3,2023),move(4,2024),
                 move(5,role="SP"),move(6,club=108)]
        z,n = neighbors(move(1,2023),peers,[109,110])
        self.assertEqual(n,1)
        self.assertGreater(z["volume"][1],0)
        self.assertEqual(z["similar10"],[0.,0.])

    def test_ties_do_not_manufacture_preference(self):
        peers = [move(i,club=109+i%2) for i in range(2,17)]
        z,n = neighbors(move(1,2023),peers,[109,110])
        self.assertEqual(n,15)
        self.assertEqual(z["similar10"],[0.,0.])

    def test_deal_frequency_deduplicates_multiple_players(self):
        peers = [move(2,event=8),move(3,event=8),move(4,club=110,event=9)]
        z,_ = features(move(1,2023),[109,110],({},{}),peers,defaultdict(set))
        self.assertEqual(z["partners"],[0.,0.])
        self.assertEqual(z["directional"],[0.,0.])
        self.assertGreater(z["pipeline"][0],0)

    @unittest.skipUnless(importlib.util.find_spec("numpy"),"Offline replay requires NumPy")
    def test_home_probability_and_shuffled_ties(self):
        import numpy as np
        from connection_replay import event_weights
        np.testing.assert_allclose(event_weights([1,1,2,3,3]),[.5,.5,1,.5,.5])
        base = np.array([.5,.1,-.3])
        z = adjust(base,np.array([1.,-1.]),1)
        self.assertAlmostEqual(np.exp(z).sum(),np.exp(base).sum())
        self.assertEqual(z[1],base[1])
        shuffled = []
        neighbors(move(1,2023),[move(i,club=109+i%2) for i in range(2,17)],[109,110],shuffled)
        np.testing.assert_allclose(shuffled[0],0,atol=1e-6)
