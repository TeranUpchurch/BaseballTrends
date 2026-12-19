"""Private coverage and release boundary fixtures. No network or live snapshots."""
import copy
import json
from pathlib import Path
import tempfile
import unittest

from coverage_report import SLUGS, alerts, check_rosters, diagnostic, record, summarize


def snapshot():
    players = []
    for i, level in enumerate(["DSL", "ACL", "FCL", "Single-A", "High-A", "AA", "AAA", "MLB"], 1):
        p = dict(id=i, role="Hitter", level=level, activeRoster=True, org=108, members=[108],
                 discoverable=True, free=False, performanceYear=2026, stats={"homeRuns": 0},
                 name="Private test name")
        if level in {"DSL", "ACL", "FCL"}:
            p.update(level="Rookie", rookieLeague=level)
        players.append(p)
    day = "2026-03-26"
    return dict(dates=[day], season=2026, refresh=dict(asOf=day, performanceSeason=2026),
                transactionCoverage=dict(asOf=day), orgs={str(k): "" for k in SLUGS},
                players=players, internationalPlayers=[], transactions=[])


class Coverage(unittest.TestCase):
    def test_opening_day_two_way_injury_and_retirement(self):
        data = snapshot()
        data["players"].append(dict(data["players"][-1], role="Starter", performanceYear=2025))
        groups = summarize(data)["groups"]
        self.assertEqual(len(groups), 9)
        for level in ("DSL", "ACL", "FCL", "Single-A", "High-A", "AA", "AAA", "MLB"):
            self.assertEqual(groups["directory/"+level+"/Hitter"]["stats"], 1)
        self.assertEqual(groups["directory/MLB/Starter"]["prior"], 1)
        pitcher = data["players"][-1]
        pitcher.update(performanceYear=2026, tracking={"extensionAll": {"values": [7.2]}})
        self.assertEqual(summarize(data)["groups"]["directory/MLB/Starter"]["prior"], 0)
        pitcher["marketStatus"] = "retired"
        with self.assertRaises(ValueError):
            check_rosters(data)
        pitcher.update(discoverable=False, activeRoster=False, org=None, members=[None])
        self.assertNotIn("directory/MLB/Starter", summarize(data)["groups"])

    def test_sign_trade_promote_and_conflicting_history(self):
        data = snapshot()
        p = data["players"][0]
        p.update(members=[None], org=None, activeRoster=False, free=True)
        check_rosters(data)
        for day, club, action in [("2026-04-01", 108, "Signed as Free Agent"), ("2026-04-02", 111, "Trade")]:
            data["transactions"].append(dict(fromOrg=p["org"], toOrg=club, type=action))
            data["dates"].append(day)
            data["refresh"]["asOf"] = data["transactionCoverage"]["asOf"] = day
            p.update(org=club, activeRoster=True, free=False)
            for q in data["players"]:
                q["members"].append(q["org"])
            check_rosters(data)
        p.pop("rookieLeague")
        p["level"] = "Single-A"
        self.assertEqual(summarize(data)["groups"]["directory/Single-A/Hitter"]["profiles"], 2)
        p["members"][-1] = 108
        with self.assertRaises(ValueError):
            check_rosters(data)

    def test_stale_missing_and_corrupt_snapshot(self):
        for edit in (lambda d: d.update(players=[]),
                     lambda d: d["transactionCoverage"].update(asOf="2026-03-25"),
                     lambda d: d["orgs"].pop("111"),
                     lambda d: d["players"].append(d["players"][0]),
                     lambda d: d["players"][0].update(free=True),
                     lambda d: d["transactions"].append(dict(type="Trade", fromOrg=108, toOrg=108))):
            data = snapshot()
            edit(data)
            with self.assertRaises(ValueError):
                check_rosters(data)

    def test_dropped_feed_and_season_reset(self):
        data = snapshot()
        data["players"] = [dict(data["players"][-1], id=i, fg={"WAR": 0}) for i in range(30)]
        row = summarize(data)
        past = [dict(row, day=f"2026-03-{i}") for i in range(23, 26)]
        for p in data["players"]:
            p.pop("fg")
        self.assertEqual(len(alerts(summarize(data), past)), 1)
        self.assertEqual(alerts(summarize(data), past[:2]), [])
        data["season"] = data["refresh"]["performanceSeason"] = 2027
        self.assertEqual(alerts(summarize(data), past), [])
        self.assertEqual(len(alerts(dict(row, groups={}), past)), 1)

    def test_aggregate_only_and_retry(self):
        with tempfile.TemporaryDirectory() as root:
            data = snapshot()
            for _ in range(2):
                record(copy.deepcopy(data), Path(root))
            files = list((Path(root)/"coverage").iterdir())
            self.assertEqual(len(files), 2)
            for path in files:
                self.assertNotIn("Private test name", path.read_text(encoding="utf8"))
                if path.suffix == ".json":
                    self.assertEqual(json.loads(path.read_bytes()), summarize(data))

    def test_diagnostic_requires_dated_evidence(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            data = snapshot()
            day = data["dates"][-1]
            self.assertEqual(diagnostic(root, day)["profiles"]["status"], "unavailable")
            record(data, root)
            report = diagnostic(root, day)
            self.assertEqual(report["profiles"]["status"], "limited history")
            self.assertIsNone(report["profiles"]["change"])
            self.assertEqual(report["affiliates"]["status"], "unavailable")
            target = root / "affiliate-audits" / (day + "-affiliates.json")
            target.parent.mkdir()
            audit = dict(day=day, teams={"1":{"season_ids":2}}, status={"listed":2},
                         multiple_parents=1, multiple_resolved_one=1, conflicting_current=0)
            target.write_text(json.dumps(audit))
            self.assertEqual(diagnostic(root, day)["affiliates"]["status"], "no flags")
            target.write_text(json.dumps(dict(audit, conflicting_current=1)))
            self.assertEqual(diagnostic(root, day)["affiliates"]["status"], "review")
            target.write_text(json.dumps(dict(audit, day="2000-03-10")))
            self.assertEqual(diagnostic(root, day)["affiliates"]["status"], "unavailable")
