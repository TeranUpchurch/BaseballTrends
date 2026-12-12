"""Ensure recorded outcomes cannot use late or same-day forecasts."""
import gzip
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from accuracy import KEYS,marks,score_saved,summarize


class AccuracyTests(unittest.TestCase):
    def test_tied_cutoff_and_expected_rank(self):
        self.assertEqual(marks([5,4,3,2,1,1],4),[0,.5,1,5.5])
        self.assertEqual(marks([0]*29,4),[1/29,5/29,10/29,15])

    def test_earlier_only_and_no_duplicates(self):
        with TemporaryDirectory() as d:
            files=[]
            for day,values in ((8,[0,1]),(9,[1,0]),(10,[0,1])):
                f=Path(d)/f"2026-12-{day:02}.gz"
                files.append(f)
                f.write_bytes(gzip.compress(json.dumps({
                    str(pid):[trade,[110,111],{key:values for key in KEYS}]
                    for pid,trade in [(1,0),(2,1),(3,0),(4,0)]
                }).encode()))
            moves=[("2026-12-10",1,1,"Signed as Free Agent",110,None),
                   ("2026-12-11",2,1,"Signed as Free Agent",111,None),
                   ("2026-12-10",3,2,"Trade",111,None),
                   ("2026-12-10",4,3,"Trade",111,None),
                   ("2026-12-10",5,4,"Signed as Free Agent",120,None)]
            sign,trade=score_saved(files,moves,"2026-12-11")
            self.assertEqual((len(sign),len(trade)),(1,1))
            self.assertEqual(summarize(sign)[1][0][0],1)
            self.assertEqual(summarize(trade)[1][0][0],0)
            self.assertEqual(score_saved(files[2:],moves,"2026-12-11"),[[],[]])
