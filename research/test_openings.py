"""Small fixtures for historical playing time and the daily chart trial."""
from collections import Counter
import json
import math
from pathlib import Path
import tempfile
import unittest

from collect_playing_time import jobs
from dated_openings import dated_loads, forecasts, positions, projected_board
from opening_data import Line, Profile, groups, ledger, opportunity, room


def player(pid, org=108, pos="C"):
    return Profile(org, pid, pos, Line(300), Line(), .5, "A", None, 0, None, 0)


class OpeningsTests(unittest.TestCase):
    def test_cache_horizons(self):
        files = dict(jobs(range(30)))
        self.assertEqual(len(files), 360)
        self.assertIn("endDate=2024-06-30", files["mid-2024-11.json"])
        self.assertIn("startDate=2021-07-02", files["late-2021-0.json"])
        self.assertIn("teamId=29", files["spring-2025-29.json"])

    def test_partial_team_response(self):
        with tempfile.TemporaryDirectory() as d:
            path = Path(d)/"team.json"
            path.write_text(json.dumps({"stats": [dict(group={"displayName": side}, splits=[{}],
                                                        totalSplits=2) for side in ["hitting", "pitching"]]}))
            with self.assertRaises(ValueError):
                list(groups(path))

    def test_updates_exclude_subject_and_same_day(self):
        profiles = {i: player(i) for i in (1, 2, 3)}
        events = [
            ("2024-11-01", 1, 1, "Released", 0, 108),
            ("2024-11-02", 2, 1, "Signed as Free Agent", 109, 0),
            ("2024-11-02", 3, 2, "Trade", 110, 108),
            ("2024-11-03", 4, 3, "Trade", 109, 108)]
        amounts = {1:.2, 2:.3, 3:.6}
        args = profiles, amounts, events, "2024-11-03", 2
        self.assertEqual(ledger(*args), {(109, "C"):.2, (108, "C"):.6})
        self.assertEqual(ledger(*args, mode="departures"), {(108, "C"):.6})
        self.assertEqual(ledger(*args, mode="restored")[(109, "C")], .5)

    def test_empty_board_and_arm_depth(self):
        self.assertEqual(opportunity(Counter(), [1, 2], "C"), [0., 0.])
        loads = Counter({(1, "SP"): 3, (1, "RP"): 8, (1, "P"): 2})
        self.assertEqual(room(loads, 1, "P"), 0.)
        a, b = opportunity(loads, [1, 2], "SP")
        self.assertLess(a, b)
        self.assertAlmostEqual(a+b, 0.)


class DatedChartTests(unittest.TestCase):
    def setUp(self):
        self.day = "2026-12-14"
        self.clubs = [108, 109, 110]
        self.context = dict(clubs={str(c): dict(depth=[dict(
            mlbamid=i+1, proj_PT=300, position=role, loaddate=self.day+"T07:00:00")])
            for i, (c, role) in enumerate(zip(self.clubs, ["SP", "C/1B", "C"]))})

    def test_single_count_and_utility_distribution(self):
        loads = dated_loads(self.context, self.clubs, self.day)
        self.assertEqual(positions("LF/RF"), ("OF",))
        self.assertEqual(len(positions("INF/OF")), 5)
        board = projected_board(loads, 3, True)
        self.assertEqual(board[109, "C"], .25)
        self.assertEqual(board[109, "1B"], .25)
        self.assertEqual(board[110, "C"], 0)
        self.assertEqual(projected_board(loads, 3, False)[109, "C"], 0)

    def test_control_is_unchanged_and_mass_is_preserved(self):
        params = dict(clubs=self.clubs, roster={"3": [108, "C"]})
        base = [[108, .4], [109, .3], [110, .3]]
        result = forecasts(params, self.day, self.context, {"3":{"rolling":base}})["3"]
        self.assertEqual(result["rolling"], base)
        self.assertEqual(dict(result["shared_slots"])[108], .4)
        self.assertGreater(dict(result["shared_slots"])[110], .3)
        self.assertAlmostEqual(sum(v for c,v in result["shared_slots"]), 1.)
        self.assertEqual(dict(result["primary_slots"])[109], .3)

    def test_remaining_demand_counts_only_external_candidates(self):
        from dated_openings import demand_report
        params = dict(clubs=self.clubs,roster={"7":[109,"C"],"8":[108,"C"]})
        batch = {k:{"shared_slots":[[108,.3],[109,.4],[110,.3]]} for k in params["roster"]}
        events = [("2026-12-15",1,7,"Signed as Free Agent",108,0)]
        text = demand_report(self.context,self.day,params,batch,{"7":"External","8":"Local"},events)
        self.assertIn("| LAA | C |",text)
        self.assertIn("| 0 | 1 | External |",text)

    def test_reject_invalid_chart(self):
        row = self.context["clubs"]["109"]["depth"][0]
        for k, v in [("loaddate","2026-12-15"), ("loaddate","2026-12-01"), ("mlbamid",1),
                     ("proj_PT",math.nan), ("proj_PT",None), ("position","Unknown")]:
            with self.subTest(field=k, value=v):
                original = row[k]
                row[k] = v
                with self.assertRaises(ValueError):
                    dated_loads(self.context, self.clubs, self.day)
                row[k] = original
