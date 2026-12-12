"""Trade-level identity, options and export boundary regression checks."""
import json
import tempfile
import unittest
from pathlib import Path
from office import packages, summary, check
from explorer_data import transaction_history


class TradeTest(unittest.TestCase):
    def test_publisher_uses_matching_cache(self):
        import run_daily
        import sqlite3
        from unittest.mock import patch
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            date=run_daily.pacific_today().isoformat()
            stage=root/"data"/"refreshes"/(date+"-test")
            stage.mkdir(parents=True)
            (root/"preview").mkdir()
            meta=dict(asOf=date,completedAt="stamp")
            (stage/"completed.json").write_text(json.dumps(meta))
            s=dict(refresh=meta,season=2026,orgs={},players=[],internationalPlayers=[],transactions=[])
            (root/"preview/current.js").write_text("window.currentFit="+json.dumps(s)+";")
            db=sqlite3.connect(root/"data/fit.sqlite3")
            db.execute("create table refresh_meta(key,value)")
            db.execute("insert into refresh_meta values('refresh',?)",(json.dumps(meta),))
            for table in ("profiles","international_profiles","transactions"):
                db.execute(f"create table {table}(id)")
            db.commit()
            db.close()
            with patch.object(run_daily,"ROOT",root), patch.object(run_daily,"validate_snapshot"):
                self.assertEqual(run_daily.checked_snapshot()["office"],dict(terms={},deals=[]))

    def test_distinct_players_one_event(self):
        def trade(pid, a, b):
            return dict(id=42, person={"id":pid}, fromTeam={"id":a}, toTeam={"id":b},
                        typeDesc="Trade", date="2026-10-05", description="A traded B for C")
        events=[trade(1,111,110),trade(2,110,111),trade(3,110,111)]
        s=dict(season=2026, orgs={110:"A",111:"B"}, players=[], dates=["2026-09-01","2026-11-15"])
        transaction_history(s,events,{110:110,111:111})
        self.assertEqual(len({e["id"] for e in s["transactions"]}),3)
        with tempfile.TemporaryDirectory() as tmp:
            f=Path(tmp)/"transactions-test.json"
            f.write_text(json.dumps(dict(transactions=events+events)))
            self.assertEqual(packages(f.parent,{110,111}),[["2026-10-05",110,111,[2,3],[1]]])
            for e in events:
                e["description"]+=" and cash"
            f.write_text(json.dumps(dict(transactions=events)))
            self.assertFalse(packages(f.parent,{110,111}))

    def test_contract_stops_before_option(self):
        rows=[dict(Season=y,Type=k,BaseSalary=b) for y,k,b in [
            (2027,"GUARANTEED",5000000),(2028,"ARB 3",None),(2029,"CLUB OPTION",20000000)]]
        report=summary(dict(contractYears=rows,contractSummary={}),2027)
        self.assertEqual(report["stages"],[0,3])
        self.assertEqual(report["total"],5000000)
        self.assertEqual(report["option"],1)
        check(dict(terms={"1":report},deals=[]))
        with self.assertRaises(ValueError):
            check(dict(terms={"1":dict(report,note="unexpected")},deals=[]))
