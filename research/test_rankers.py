"""Synthetic no-leakage checks. No historical data or network required."""
import importlib.util
import unittest


@unittest.skipUnless(importlib.util.find_spec("numpy"),"Offline replay requires NumPy")
class RankingTests(unittest.TestCase):
    def setUp(self):
        import numpy as np
        self.np = np
        self.x = np.random.default_rng(4).normal(size=(120,5,3))
        self.y = self.x[:,:,0].argmax(axis=1)
        self.base = np.zeros((120,5))
        self.w = np.ones(120)
        self.years = np.repeat([2022,2023,2024],40)
        self.data = dict(x=self.x,years=self.years,offset=self.base,target=self.y)

    def test_both_losses_learn_direction_and_ignore_candidate_order(self):
        from rankers import linear
        for pair in (False,True):
            coef = linear(self.x,self.y,self.base,self.w,10.,pair)
            self.assertGreater(coef[0],0)
            perm = linear(self.x[:,::-1],4-self.y,self.base,self.w,10.,pair)
            self.np.testing.assert_allclose(coef,perm)

    def test_tree_learns_nonlinear_preference(self):
        from rankers import tree_boost
        y = abs(self.x[:,:,0]).argmax(axis=1)
        delta,forest = tree_boost(self.x,y,self.base,self.w,self.x)
        self.assertGreater((delta.argmax(axis=1)==y).mean(),.55)
        _,other = tree_boost(self.x,y,self.base,self.w,self.x*100)
        self.assertEqual(forest,other)

    def test_rank_gradients_balance_and_ties(self):
        from rankers import rank_gradients
        np = self.np
        scores = np.array([[2.,2.,0.,-1.],[1.,1.,1.,1.]])
        g,h = rank_gradients(scores,np.array([2,1]))
        np.testing.assert_allclose(g.sum(axis=1),0,atol=1e-12)
        self.assertTrue((h>0).all())
        self.assertAlmostEqual(g[0,0],g[0,1])
        self.assertGreater(g[1,1],0)
        self.assertLess(g[0,0],g[0,3])

    def test_no_current_or_future_label_influence(self):
        from ranking_replay import walk,guided
        from rankers import softmax
        for stage in (2023,2024):
            changed = self.y.copy()
            changed[self.years>=stage] = (changed[self.years>=stage]+1)%5
            def run(target):
                data = dict(self.data,target=target)
                main,_ = walk(data,[0,1,2],self.w)
                extra,_ = guided(data,self.base,[0,1],self.w,main["blend"])
                return {**main,**extra}
            a,b = run(self.y),run(changed)
            for name,values in a.items():
                before = self.years<=stage
                self.np.testing.assert_allclose(values[before],b[name][before])
                self.np.testing.assert_allclose(softmax(values[:40]),.2)

    def test_original_club_mass_and_alternative_order(self):
        from ranking_replay import restore
        from rankers import softmax
        np = self.np
        base = np.array([[1.,0.,2.],[3.,1.,-2.]])
        data = dict(opening=base,home=np.array([0,2]),offset=np.array([[0.,2.],[3.,1.]]))
        updated = restore(data,np.array([[5.,0.],[0.,1.]]))
        idx = np.arange(2),data["home"]
        np.testing.assert_allclose(softmax(base)[idx],softmax(updated)[idx])
        self.assertGreater(updated[0,1],updated[0,2])
        self.assertLess(updated[1,0],updated[1,1])

    def test_return_rows_do_not_train_alternative_choice(self):
        from ranking_replay import walk
        self.y[::2] = -1
        first,_ = walk(self.data,[0,1],self.w)
        altered = self.x.copy()
        altered[:80:2]*=999
        second,_ = walk(dict(self.data,x=altered),[0,1],self.w)
        for key in first:
            self.np.testing.assert_allclose(first[key][80:],second[key][80:])
