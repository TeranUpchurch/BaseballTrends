"""Synthetic checks for roster evidence independent of the publisher caches."""
from pathlib import Path
import unittest
from unittest.mock import patch

from international import compile_players, kbo_destination, kbo_evidence, kbo_position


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
