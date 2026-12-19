"""Offline tests for the dated chart queue."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import call, patch
from urllib.error import HTTPError

import prospective


class DepthQueueTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)
        self.cached = self.folder / "depth-A.html"
        self.cached.write_bytes(b"saved")
        clubs = patch.object(prospective, "SLUGS", dict(A="a", B="b", C="c"))
        clubs.start()
        self.addCleanup(clubs.stop)

    def test_dates(self):
        for value in ("", None, "invalid", "1", "Thu, 01 Jan 1970 00:00:01 GMT"):
            self.assertEqual(prospective.throttle_until(value, 100), 220)
        self.assertEqual(prospective.throttle_until("Thu, 01 Jan 1970 00:05:00 GMT", 100), 300)

    @patch("prospective.time.sleep")
    @patch("prospective.time.time", return_value=100)
    def test_stop_and_resume(self, now, sleep):
        error = HTTPError("https://example.org", 429, "limited", {"Retry-After": "420"}, None)
        with patch("fetch_current.urlopen", side_effect=error) as request:
            with self.assertRaisesRegex(RuntimeError, "depth-B.html.*420"):
                prospective.download_depth(self.folder)
            with self.assertRaisesRegex(RuntimeError, "paused"):
                prospective.download_depth(self.folder)
            request.assert_called_once()
            sleep.assert_not_called()
        now.side_effect = [400, 522]
        with patch("prospective.fetch", return_value=None) as fetch:
            prospective.download_depth(self.folder)
            self.assertEqual([c.args[1][0] for c in fetch.call_args_list], ["depth-B.html", "depth-C.html"])
            self.assertEqual(sleep.call_args_list, [call(120), call(2)])
        self.assertEqual(self.cached.read_bytes(), b"saved")

    @patch("prospective.fetch", return_value="missing")
    def test_other_failures_stop(self, fetch):
        with self.assertRaisesRegex(RuntimeError, "missing"):
            prospective.download_depth(self.folder)
        fetch.assert_called_once()
        self.assertFalse((self.folder / ".depth-retry-after").exists())
