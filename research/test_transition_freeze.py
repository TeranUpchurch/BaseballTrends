"""Exercise archive integrity and arrival accounting without live records."""

import tempfile
import unittest
from pathlib import Path

from transition_freeze import FILE, freeze, score, verified
from transition_replay import METHODS


class ForwardTests(unittest.TestCase):
    def setUp(self):
        self.rows = {
            f"npb:{i}:pit": {
                "mlbam": None,
                "source": {"role": "Starter"},
                "overlap": False,
                "predicted": {m: [0.10, 0.23, 0.03] for m in METHODS},
            }
            for i in range(1, 5)
        }
        self.entrants = {
            key: {"mlbam": i, "source": "https://example.org/roster"}
            for i, key in enumerate(self.rows, 1)
        }

    def test_archive_is_write_once_and_verified(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            data = {"rows": self.rows}
            digest = freeze(folder, data)
            self.assertEqual(verified(folder, digest), self.rows)
            with self.assertRaises(FileExistsError):
                freeze(folder, data)
            (folder / FILE).write_bytes(b"{}")
            with self.assertRaises(ValueError):
                verified(folder, digest)

    def test_zero_short_overlap_and_role_change(self):
        outcomes = {
            True: {2: {"n": 30}, 3: {"n": 110, "role": "Reliever", "values": [0.10, 0.25, 0.03]}}
        }
        report = score(self.rows, self.entrants, outcomes, {True: {4}})
        self.assertEqual(report["documented"], 4)
        self.assertEqual(report["status"], {"zero": 1, "short": 1, "qualified": 1, "overlap": 1})
        self.assertEqual(report["rates"]["n"], 1)
        self.assertEqual(report["role_changes"], 1)

    def test_cannot_score_one_pitcher_twice(self):
        self.entrants["npb:2:pit"]["mlbam"] = 1
        with self.assertRaises(ValueError):
            score(self.rows, self.entrants, {True: {}}, {True: {}})

    def test_unverified_arrivals_and_conflicts(self):
        key = "npb:1:pit"
        self.entrants[key]["source"] = ""
        with self.assertRaises(ValueError):
            score(self.rows, self.entrants, {True: {}}, {True: {}})
        self.entrants[key]["source"] = "https://example.org"
        self.rows[key]["mlbam"] = 999
        with self.assertRaises(ValueError):
            score(self.rows, self.entrants, {True: {}}, {True: {}})
