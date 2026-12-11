"""Source-cohort and eligibility regression checks; no network required."""
import json
import unittest
from pathlib import Path
from explorer_data import custom_percentiles, transaction_history
from international import npb_status, kbo_status, name_key, leaderboard

ROOT=Path(__file__).resolve().parents[1]


class DataTests(unittest.TestCase):
    def test_complete_season_percentiles(self):
        profiles=[dict(level="NPB",performanceYear=2026,role="Hitter",ranks=[50],stats={"avg":v}) for v in (.2,.3,.3,.4)]
        custom_percentiles(profiles)
        self.assertEqual(profiles[1]["customRanks"]["stats:avg"],50)
        self.assertEqual(profiles[3]["customRanks"]["stats:avg"],87.5)
        # Filtering to current candidates cannot re-rank the source cohort.
        current=[profiles[-1]]
        self.assertEqual(current[0]["customRanks"]["stats:avg"],87.5)

    def test_baseline_repairs_future_affiliation(self):
        s=dict(players=[dict(id=7,members=[111])],orgs={111:"Boston",158:"Milwaukee"},dates=["2026-09-27","2026-12-10"],season=2026)
        e=dict(id=1,date="2026-11-01",typeDesc="Signed as Free Agent",person={"id":7,"fullName":"Example"},toTeam={"id":111})
        transaction_history(s,[e],{111:111,158:158})
        self.assertNotIn("7",s["transactionBaseline"])
        self.assertEqual(s["membershipEvents"][0][-1],111)
        self.assertTrue(s["transactions"][0]["arrival"])
        e.update(typeDesc="Trade",fromTeam={"id":158})
        transaction_history(s,[e],{111:111,158:158})
        self.assertEqual(s["transactionBaseline"]["7"],158)

    def test_snapshot_current_discovery(self):
        snapshot=ROOT/"preview/current.js"
        if not snapshot.is_file():
            self.skipTest("Local player snapshot is unavailable")
        s=json.loads(snapshot.read_text(encoding="utf8").split("=",1)[1].strip().rstrip(";"))
        for p in s["players"]:
            self.assertFalse(p["org"] and p["free"],p["name"])
            self.assertEqual(p["discoverable"],p["activeRoster"] or p["free"])
            if p.get("marketStatus") in {"retired","restricted","other_contract"}:
                self.assertFalse(p["discoverable"],p["name"])
            if p["discoverable"] and p["performanceYear"]==2025:
                self.assertTrue(p["ranks"] or (p.get("provisional") and p["stats"] and p["sample"]<25))
                self.assertTrue(p["fallbackReason"])
                self.assertIn("customRanks",p)
        for p in s["internationalPlayers"]:
            self.assertIn(p["performanceYear"],(2025,2026))
            self.assertGreaterEqual(p["sample"],100)
            self.assertTrue(p["rosterSource"])
            self.assertTrue(p["customRanks"])
            self.assertFalse(p["org"])
            if p["free"]:
                self.assertTrue(p["marketSource"])
        self.assertEqual(len({e["id"] for e in s["transactions"]}),len(s["transactions"]))

    def test_imported_market_sources(self):
        stage=ROOT/"data/refreshes/2026-12-10-international"
        if not stage.is_dir():
            self.skipTest("Local market source cache is unavailable")
        identities,reserved,free,retired=npb_status(stage,2026,"2026-12-10")
        self.assertGreater(len(reserved),600)
        self.assertTrue(free)
        self.assertFalse(set(free)&retired)
        reserved,pending,signed=kbo_status(stage,2026)
        self.assertGreater(len(reserved),500)
        self.assertFalse(set(pending)&set(signed))
        self.assertEqual(name_key("Sato, Teruaki"),name_key("Teruaki Satoh"))

    def test_international_source_seasons(self):
        sources=ROOT/"data/international-statistics"
        if not sources.is_dir():
            self.skipTest("Local international statistics cache is unavailable")
        for league in ("npb","kbo"):
            for year in (2025,2026):
                for side in ("bat","pit"):
                    rows=leaderboard(sources/f"{league}-{year}-{side}.html")
                    self.assertEqual({r["Season"] for r in rows},{year})


if __name__=="__main__":
    unittest.main()
