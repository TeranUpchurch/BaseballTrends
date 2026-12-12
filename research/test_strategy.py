"""No source downloads or numerical packages needed in CI."""
import unittest
from intel_data import contract,service_days
from strategy import score,validate

class TendenciesTests(unittest.TestCase):
    def test_service(self):
        self.assertEqual(service_days("2.001"),345)
        self.assertEqual(service_days("0.000"),0)
        for x in ("2.3","unknown",None,"3.172"):
            self.assertIsNone(service_days(x))

    def test_dated_terms(self):
        r=dict(contractSummary=dict(ContractDate="2024-06-01",servicetime="1.044"),
               contractYears=[dict(Season=year,TypeAtSigning=t,Type="GUARANTEED",BaseSalary=2000000)
                for year,t in [(2024,"GUARANTEED"),(2025,"GUARANTEED"),(2026,"CLUB OPTION")]])
        self.assertEqual(contract(r,2024)["fixed"],[2])
        r["contractSummary"]["ContractDate"]="2024-11-01"
        self.assertIsNone(contract(r,2024))
        r["contractSummary"]["ContractDate"]=None
        self.assertEqual(contract(r,2024)["fixed"],[])

    def test_deployed_weights(self):
        row=[110,*range(1,13)]
        self.assertEqual(score(row,[1]*14,[1]*4,True,20),
                         [10000,190000,200000,90000,110000,100000,120000])
        expected=[10000,0,0,0,110000,100000,120000]
        for price in (None,0,50):
            self.assertEqual(score(row,[1]*14,[1]*4,False,price),expected)

    def test_boundary(self):
        groups={f"{i}/{t}":{c:[None]*16 for c in range(100,130)} for i in (3,5) for t in (-1,0,1)}
        obj=dict(asOf="2026-12-12",groups=groups,scout={},players={},prospects={},ranks={},depth={},
                 weights={"FA":[0]*12,"trades":[0]*2})
        validate(obj)
        for bad in (dict(note="hidden"),dict(ranks={1:["test"]*14}),dict(depth={1:[0,0,float("nan"),0]})):
            with self.assertRaises(ValueError):validate(dict(obj,**bad))
