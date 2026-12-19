"""Season participation and current club records are independent."""

import json
import tempfile
import unittest
from pathlib import Path

from affiliate_audit import reconcile
from refresh_daily import SLUGS
from test_coverage_report import snapshot


class AffiliateTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)
        self.data = snapshot()
        self.write("completed", self.data["refresh"])
        for org in SLUGS:
            self.write(
                f"roster-{org}", {"roster": [{"person": {"id": 1}}] if org in {108, 111} else []}
            )
        self.write(
            "teams",
            {
                "teams": [
                    {
                        "id": 501,
                        "sport": {"id": 16},
                        "parentOrgId": 108,
                        "league": {"name": "Dominican Summer League"},
                    }
                ]
            },
        )
        for level in (11, 12, 13, 14, 16):
            self.write(
                f"bios-{level}",
                {
                    "people": [
                        {"id": 1, "currentTeam": {"id": 501}},
                        {"id": 99, "currentTeam": {"id": 501}},
                    ]
                    if level == 16
                    else []
                },
            )

    def write(self, name, value):
        (self.folder / (name + ".json")).write_text(json.dumps(value))

    def test_union_and_zero_value(self):
        audit = reconcile(self.data, self.folder)
        self.assertEqual(audit["multiple_parents"], 1)
        self.assertEqual(audit["multiple_resolved_one"], 1)
        self.assertEqual(audit["conflicting_current"], 0)
        self.assertEqual(audit["status"], {"listed": 1})
        self.assertEqual(
            audit["teams"][501],
            {
                "level": "DSL",
                "parent": 108,
                "season_ids": 2,
                "on_parent": 1,
                "same_club_visible": 1,
            },
        )
        self.assertEqual(audit["groups"]["DSL/Hitter"]["line"], 1)
        self.assertNotIn("Private test name", json.dumps(audit))

    def test_missing_parent_player_and_date_mismatch(self):
        self.write("roster-111", {"roster": [{"person": {"id": 999}}]})
        self.assertEqual(reconcile(self.data, self.folder)["status"]["absent"], 1)
        self.write("completed", {"asOf": "2025-02-01"})
        with self.assertRaises(ValueError):
            reconcile(self.data, self.folder)

    def test_conflicting_two_way_roles(self):
        p = self.data["players"][0]
        self.data["players"].append(dict(p, role="Starter", org=111, members=[111]))
        audit = reconcile(self.data, self.folder)
        self.assertEqual(audit["multiple_resolved_one"], 0)
        self.assertEqual(audit["conflicting_current"], 1)
