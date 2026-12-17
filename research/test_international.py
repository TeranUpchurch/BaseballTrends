"""Synthetic checks for roster evidence independent of the publisher caches."""
from pathlib import Path
import unittest
from unittest.mock import patch

from international import age_matches, domestic_overlap, npb_identity, compile_players, kbo_destination, kbo_evidence, kbo_position


class ApprovalTests(unittest.TestCase):
    @staticmethod
    def rows(*rows):
        def cells(row):
            return "<tr>"+"".join(f"<tc><t>{v}</t></tc>" for v in row)+"</tr>"
        return '<doc xmlns="urn:test">'+cells(["2027년 FA 승인 선수 명단"])+"".join(map(cells,rows))+"</doc>"

    def test_merged_team_and_identity(self):
        from international import parse_approvals, approval_matches
        doc = self.rows(["LG","A","투수","1997.1.1","","","",""],
                        ["","B","외야수","1996.1.1","","","",""])
        results = parse_approvals(doc,2027,2)
        self.assertEqual(results["B","Twins (KBO)"],(1996,False))
        player = dict(performanceYear=2026,role="Starter",bio=dict(age=28))
        self.assertTrue(approval_matches(results["A","Twins (KBO)"],player))
        self.assertFalse(approval_matches((1997,False),player))
        self.assertFalse(approval_matches((1995,True),player))
        self.assertFalse(approval_matches(None,player))

    def test_wrong_year_duplicates_and_incomplete_list(self):
        from international import parse_approvals
        row = ["LG","A","투수","1997.1.1","","","",""]
        for doc,year in [(self.rows(row,row),2027),(self.rows(row),2027),(self.rows(row),2028)]:
            with self.assertRaises(ValueError):
                parse_approvals(doc,year,2)


class NpbIdentityTests(unittest.TestCase):
    def test_league_errors_exclude_duplicate_destinations(self):
        from league_replay import summary
        a = dict(level="NPB", role="Hitter", ranks=[10, 60, 100])
        b = dict(id=1, ranks=[30, 60, 90])
        self.assertEqual(summary([(a,b), (a,b)]), {})
        self.assertEqual(summary([(a,b)])["NPB Hitter"],
                         dict(players=1, carry=[20,0,10], midpoint=[20,10,40]))

    def test_reviewed_link_requires_current_index_and_expected_name(self):
        player = dict(id="npb:sa3063705", name="Taiki Hamada")
        record = dict(id="91495138")
        people = {"hamada taiki": {"91495138": record, "other": dict(id="other")}}
        self.assertIs(npb_identity(player, people, people["hamada taiki"]), record)
        self.assertIsNone(npb_identity(player, people, {}))
        self.assertIsNone(npb_identity(dict(player, name="Different"), people, people["hamada taiki"]))
        self.assertIsNone(npb_identity(dict(player, id="unknown"), people, people["hamada taiki"]))

    def test_historical_id_alone_is_not_current_evidence(self):
        player = dict(id="npb:sa3063526", name="Takuya Kai")
        self.assertIsNone(npb_identity(player, {}, {}, {}))
        self.assertEqual(npb_identity(player, {}, {}, {"91595133": "Club"})["id"], "91595133")

    def test_age_at_performance_separates_namesakes(self):
        player = dict(performanceYear=2025, bio=dict(age=30))
        self.assertFalse(domestic_overlap(player, dict(bio=dict(birthDate="2003-08-09"))))
        self.assertTrue(domestic_overlap(player, dict(bio=dict(birthDate="1995-02-02"))))
        self.assertTrue(domestic_overlap(player, dict(bio={})))
        self.assertIsNone(age_matches(player, dict(bio={})))
        previous = dict(performanceYear=2025, bio=dict(age=32))
        self.assertTrue(age_matches(previous, dict(bio=dict(age=34, birthDate="1992-11-09"))))


class KboIdentityTests(unittest.TestCase):
    def test_buyer_before_seller(self):
        self.assertEqual(kbo_destination("→SSG 이적(삼성에서)"), "Landers (KBO)")
        self.assertEqual(kbo_destination("→ KIA 이적(LG에서)"), "Tigers (KBO)")
        self.assertEqual(kbo_destination("삼성 잔류"), "Lions (KBO)")
        self.assertIsNone(kbo_destination("unknown (LG에서)"))

    def test_shared_name_cannot_inherit_one_transaction(self):
        key = ("A", "Club")
        people = {key: {"1": "P", "2": "P"}}
        roster = {key: ["P", "P"]}
        for uid in people[key]:
            self.assertEqual(kbo_evidence(key, uid, people, roster, {}, {}), "reserved")
            self.assertIsNone(kbo_evidence(key, uid, people, {key: ["P"]}, {}, {}))
            self.assertIsNone(kbo_evidence(key, uid, people, roster, {key: True}, {}))
            self.assertIsNone(kbo_evidence(key, uid, people, roster, {}, {key: "Club"}))
        unique = {key: {"1": "P"}}
        self.assertIsNone(kbo_evidence(key, "1", unique, roster, {key: True}, {key: "Club"}))
        self.assertIsNone(kbo_evidence(key, "1", unique, roster, {}, {key: None}))

    def test_unranked_namesake_and_signed_player(self):
        def hitter(uid, name, pos, sample):
            return dict(Season=2026, UPID=uid, Team="Club", PlayerName="Test " + uid,
                        KName=name, Name=f'<a href="?position={pos}">', PA=sample,
                        BB=12, SO=20, ISO=.15, AVG=.25, OBP=.3, SLG=.4, SB=0, CS=0,
                        **{"wRC+": 90, "wOBA": .31, "BABIP": .29})

        rows = [hitter("a", "A", "OF", 110), hitter("b", "A", "1B", 5),
                hitter("c", "C", "SS", 120), hitter("d", "D", "C", 140)]
        slot = ("A", "Club")
        pending = {("D", "Club"): dict(type="pending", date=None, source="tracker")}
        signed = {("C", "Club"): "New club"}
        roster = {slot: [kbo_position(rows[0])]}
        self.assertEqual(roster[slot], ["외야수"])

        def replay():
            with patch("international.npb_status", return_value=({}, {}, {}, set())), \
                 patch("international.kbo_status", return_value=(roster, pending, signed)), \
                 patch("international.leaderboard", side_effect=lambda p: rows if p.name == "kbo-2026-bat.html" else []):
                snapshot = dict(season=2026, dates=["2026-12-16"], players=[])
                return {p["id"]: p for p in compile_players(Path("."), snapshot, snapshot["dates"][0])}

        result = replay()
        self.assertEqual(set(result), {"kbo:a", "kbo:c", "kbo:d"})
        self.assertEqual(result["kbo:c"]["internationalTeam"], "New club")
        self.assertFalse(result["kbo:c"]["free"])
        self.assertEqual(result["kbo:d"]["marketSource"], "tracker")
        roster[slot] = ["내야수"]
        self.assertNotIn("kbo:a", replay())
        pending[slot] = pending["D", "Club"]
        self.assertNotIn("kbo:a", replay())
