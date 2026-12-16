"""Check payroll cutoffs independently of the private market cache."""
import importlib.util
import unittest


@unittest.skipUnless(importlib.util.find_spec("numpy"), "Offline study requires NumPy")
class FinanceTests(unittest.TestCase):
    def test_service_and_commitments(self):
        from affordability import reserve
        def salary(service):
            return reserve(dict(service=service, annual=4, present=True))
        self.assertEqual(salary(None), 0)
        self.assertEqual(salary(171), .75)
        self.assertAlmostEqual(salary(344), 5.4)
        self.assertEqual(salary(860), 0)

    def test_assignment_and_same_day_exclusion(self):
        from affordability import payroll
        pay = dict(present=True, fixed=[9, 6], annual=8, service=600)
        s = dict(year=2024, pay={108:{1:pay,2:pay}}, events=[
            ["2024-11-01",1,1,"Trade",109,108],
            ["2024-11-02",2,3,"Signed as Free Agent",109,0],
            ["2024-11-03",3,4,"Signed as Free Agent",109,0]])
        costs, arb = payroll(s,"2024-11-03",2,({3:(5,2)}, {3:(1,1),4:(99,2)}, []))
        self.assertEqual(costs[108].sum(),0)
        self.assertEqual(costs[109][:3].tolist(),[14,11,0])
        self.assertEqual(sum(arb.values()),0)

    def test_prior_fold_contract_fit(self):
        from affordability import predict
        estimates,_ = predict([([1,0],(8,3))]*5, [[1,0]])
        self.assertAlmostEqual(estimates[0,0], 8)
        self.assertAlmostEqual(estimates[0,1], 3)
