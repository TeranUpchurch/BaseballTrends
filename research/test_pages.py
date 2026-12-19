import unittest
from unittest.mock import patch

import build_public
import pages


class PublishingTests(unittest.TestCase):
    def test_wrong_project_or_production_label(self):
        projects = [{"Project Name": pages.PROJECT, "Project Domains": pages.HOST}]
        deployments = [{"Environment": "Production", "Branch": pages.PRODUCTION}]
        pages.check_target(projects, deployments)
        for invalid in ([], [{"Project Name": pages.PROJECT, "Project Domains": "other.pages.dev"}]):
            with self.assertRaises(RuntimeError):
                pages.check_target(invalid, deployments)
        for invalid in ([], [{"Environment": "Production", "Branch": "other"}],
                        [{"Environment": "Preview", "Branch": pages.PRODUCTION}]):
            with self.assertRaises(RuntimeError):
                pages.check_target(projects, invalid)

    def test_cloudflare_static_files(self):
        snapshot = {"refresh": {"asOf": "2026-12-11"}, "transactions": [],
                    "players": [], "internationalPlayers": []}
        with patch.object(build_public, "validate_snapshot"):
            files = build_public.pages_export(snapshot)
        self.assertIn(b"frame-ancestors 'none'", files["_headers"])
        self.assertIn(b"Cache-Control: no-store", files["_headers"])
        self.assertIn(b'href="/"', files["404.html"])
        self.assertIn(pages.URL.encode(), files["index.html"])
        self.assertIn(b"explorer.js?v=", files["index.html"])
        self.assertNotIn(b"current.js", files["index.html"])
        self.assertNotIn(b'name="activity"', files["index.html"])
        self.assertNotIn(b"noindex", files["index.html"])
        self.assertFalse(set(files) & {"_worker.js", "functions", ".env", "current.js"})

    @patch("pages.time.sleep")
    @patch("pages.subprocess.check_output")
    def test_same_day_publish_also_checks_ui(self, fetch, sleep):
        fetch.side_effect = [b"today", b"old", b"today", b"new", b"new"]
        pages.verify({"refresh.json": b"today", "index.html": b"new"})
        sleep.assert_called_once()

    @patch("pages.time.sleep")
    @patch("pages.subprocess.check_output")
    def test_stale_edge_and_partial_index_rollout(self, fetch, sleep):
        files = {"refresh.json": b"today", "index.html": b"new",
                 "data-clubfits-a.json": b"mlb", "data-clubfits-b.json": b"minor"}
        fetch.side_effect = [b"today", b"new", b"old",
                             b"today", b"new", b"new", b"mlb", b"old",
                             b"today", b"new", b"new", b"mlb", b"minor"]
        pages.verify(files)
        self.assertEqual(sleep.call_count, 2)
        self.assertIn("--header", fetch.call_args_list[1].args[0])
        self.assertNotIn("--header", fetch.call_args_list[2].args[0])
