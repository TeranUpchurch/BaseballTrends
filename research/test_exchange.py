import unittest
from exchange_data import validate, vector
from destinations import SLUGS


class ExchangeTest(unittest.TestCase):
    def test_private_payload(self):
        group=[[0,0,0] for _ in range(9)]
        scores=[[[0]*5 for _ in range(3)] for _ in range(18)]
        obj=dict(prior={str(c):group for c in SLUGS},tables=scores+[scores[0]],winner=12,
                 deals={"1":[[2,None,82],[[0]*18 for _ in SLUGS]],"2":[[],[[0]*8 for _ in SLUGS]]},
                 signs=scores[:2])
        validate(obj)
        obj["deals"]["1"][1][0][3]="private"
        with self.assertRaises(ValueError):validate(obj)

    def test_numeric_fields(self):
        for v in (float("nan"),float("inf"),False,None,"0"):
            with self.assertRaises(ValueError):vector([v],1)
