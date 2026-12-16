import importlib.util
import unittest


@unittest.skipUnless(importlib.util.find_spec("numpy"),"Offline replay needs NumPy")
class MarketTests(unittest.TestCase):
    def test_club_closes_slot_only_after_signing(self):
        from market_pressure import alternatives, market, changes
        from numpy import array, zeros
        p = {str(i):[108,"C",0,0,0,0,0] for i in (1,2,3)}
        p["3"][1]="SS"
        prices = {i:(5,2) for i in p}
        events = [("2025-11-01",0,i,"Declared Free Agency",0,108) for i in (1,2,3)]
        events.append(("2025-11-09",1,2,"Signed as Free Agent",109,108))
        def simulate(day):
            return alternatives(1,day,[108,109,110],p,prices,market(events,2025,day),zeros(3),zeros(3))
        _,before,undo,n = simulate("2025-11-09")
        self.assertEqual((len(undo),n),(0,1))
        _,after,undo,n = simulate("2025-11-10")
        self.assertEqual(n,0)
        self.assertEqual(len(undo),1)
        self.assertTrue((abs(after+undo[0][3]-before)<1e-8).all())
        self.assertLess(changes(array([0,0,0]),after,undo,1,[108,109,110],"2025-11-10")[0][5],0)

    def test_residual_and_prequential_training(self):
        import numpy as np
        from market_pressure import orthogonal, prior_fit
        x=np.array([[0.,1.,-1.],[1.,-1.,0.]])
        np.testing.assert_allclose(orthogonal(x,x),0)
        inputs=dict.fromkeys(("departures","filled","supply","recent"),x)
        args=(np.zeros_like(x),inputs,np.array([2022,2023]))
        z,_=prior_fit(*args,np.array([1,1]))
        other,_=prior_fit(*args,np.array([1,0]))
        np.testing.assert_allclose(z,other)
        np.testing.assert_allclose(z[0],0)
