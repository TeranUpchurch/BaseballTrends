"""Offline release checks for startup ordering and deferred assets."""
import hashlib
import json
import unittest
from unittest.mock import patch

import verify_public


class PublicDataTests(unittest.TestCase):
    def asset(self, kind, body, extension="json"):
        path = f"data-{kind}-{hashlib.sha256(body).hexdigest()[:12]}.{extension}"
        self.files[path] = body
        return path

    def setUp(self):
        self.files = {}
        self.roles = {role: [self.asset("peers", json.dumps([role]).encode())]
                      for role in ("Hitter", "Starter", "Reliever")}
        self.clubs = [self.asset("clubfits", json.dumps([list(range(30)), [[i]*31]]).encode())
                      for i in (1, 2)]
        self.last = self.asset("001", b"rows", "js")
        request = patch.object(verify_public, "request", side_effect=lambda path: (200, self.files[path]))
        self.requests = request.start()
        self.addCleanup(request.stop)

    def check(self, day="2026-12-19", **fields):
        metadata = dict(dates=["2026-12-18", "2026-12-19"], peerAssets=self.roles,
                        clubFitAsset=self.clubs[0], minorFitAsset=self.clubs[1], **fields)
        data = b"window.currentFit=" + json.dumps(metadata).encode() + b";\n"
        first = self.asset("000", data, "js")
        verify_public.verify_data([first, self.last], day)

    def test_every_asset(self):
        with patch("builtins.print"):
            self.check()
        self.assertCountEqual([c.args[0] for c in self.requests.call_args_list], self.files.keys())

    def test_dashboard_radar(self):
        clubs = list(range(30))

        def check(rows):
            self.check(orgs={str(i): str(i) for i in clubs},
                       radarAsset=self.asset("radar", json.dumps([clubs, rows]).encode()))

        with patch("builtins.print"):
            check([None, [None, 0, 1000] * 10])
        for bad in ([], [[0]], [[True]*30], [[1001]*30], [[-1]*30], [["name"]*30]):
            with self.assertRaisesRegex(RuntimeError, "dashboard radar"):
                check(bad)

    def test_dashboard_war(self):
        with patch("builtins.print"):
            self.check(depthAsset=self.asset("depth", b"[[1,0],[2,-0.5]]"))
        for rows in ([], [[1, 0], [1, 1]], [[-1, 0]], [[0, False]], [[1, 2, 3]]):
            with self.assertRaisesRegex(RuntimeError, "dashboard WAR"):
                self.check(depthAsset=self.asset("depth", json.dumps(rows).encode()))

    def test_batched_report_matches_its_leader(self):
        path = self.asset("report", json.dumps([dict(index=i, org=111, score=90, metrics=[[1]])
                                                 for i in (7, 3)]).encode())
        with patch("builtins.print"):
            self.check(marketLeaders=[[3,111,90,None,path]])
        for row in ([3,111,90,None,"../private"], [8,111,90,None,path], [3,111,91,None,path]):
            with self.assertRaisesRegex(RuntimeError, "market report"):
                self.check(marketLeaders=[row])

    @patch("builtins.print")
    def test_exhaustive_market_batches(self, _):
        def batch(*indexes):
            return self.asset("report", json.dumps([dict(index=i, org=111, score=90, metrics=[[1]])
                                                    for i in indexes]).encode())
        first, last = batch(1, 2), batch(3)
        rows = [[i, 111, 90, None, path] for i, path in enumerate([first, first, last], 1)]
        verify_public.verify_reports(rows, False)
        self.assertEqual([c.args[0] for c in self.requests.call_args_list], [first])
        self.requests.reset_mock()
        verify_public.verify_reports(rows, True)
        self.assertEqual([c.args[0] for c in self.requests.call_args_list], [first, last])
        for broken in ([], rows[1:], rows + rows[:1], rows[:2] + [[3, 111, 91, None, last]],
                       [[1, 111, 90, None, batch(1, 1)]]):
            with self.subTest(rows=broken), self.assertRaises(RuntimeError):
                verify_public.verify_reports(broken, True)
        self.files[last] = b"stale"
        with self.assertRaisesRegex(RuntimeError, "mismatched"):
            verify_public.verify_reports(rows, True)

    def test_hitter_comparison_subset(self):
        with patch("builtins.print"):
            self.check(hitterFG=self.roles["Hitter"])
        for invalid in (None, self.roles["Starter"], self.roles["Hitter"] * 2, ["../local"], [{}]):
            with self.subTest(value=invalid), self.assertRaisesRegex(RuntimeError, "hitter comparison"):
                self.check(hitterFG=invalid)

    def test_marker_must_match_latest_day(self):
        with self.assertRaisesRegex(RuntimeError, "disagree"):
            self.check("2026-12-18")

    def test_wrong_chunk_order(self):
        self.last = self.asset("002", b"rows", "js")
        with self.assertRaisesRegex(RuntimeError, "Invalid data-001"):
            self.check()

    def test_corrupt_asset(self):
        for path in (self.last, self.roles["Starter"][0], self.clubs[0]):
            with self.subTest(path=path), patch.dict(self.files, {path: b"wrong"}):
                with self.assertRaisesRegex(RuntimeError, "mismatched"):
                    self.check()

    def test_manifest(self):
        for invalid in ([], self.roles["Hitter"], ["../local"]):
            self.roles["Reliever"] = invalid
            with self.assertRaises(RuntimeError):
                self.check()
        del self.roles["Reliever"]
        with self.assertRaisesRegex(RuntimeError, "Incomplete role"):
            self.check()
