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
        fetch.side_effect = [b"today", b"old", b"today", b"new"]
        pages.verify({"refresh.json": b"today", "index.html": b"new"})
        sleep.assert_called_once()
