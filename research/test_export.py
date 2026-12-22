"""Check the release layout without a snapshot, hosting account or network."""
import contextlib
import io
import json
from pathlib import Path
import tempfile
import subprocess
import unittest
from unittest.mock import patch

import build_public
import pages


def export_fixture():
    from refresh_daily import SLUGS
    day = "2026-12-11"
    player = dict(id=1, role="Hitter", level="MLB", members=[108], org=108,
                  activeRoster=True, free=False, discoverable=True)
    return dict(dates=[day], season=2026, orgs={str(c): str(c) for c in SLUGS},
                players=[player], internationalPlayers=[], transactions=[],
                refresh=dict(asOf=day, performanceSeason=2026), transactionCoverage=dict(asOf=day))


class ExportTest(unittest.TestCase):
    def test_market_leaders_use_current_members_and_only_public_scores(self):
        sample = export_fixture()
        base = dict(sample["players"][0], bio={}, values=[0.5], ranks=[60], members=[None])
        sample["players"] = [dict(base, free=True), dict(base, id=2, free=True, level="AAA"),
                             dict(base, id=3, free=True, discoverable=False)]
        # Ignore the stale org field. Three dated peers give a mean of 40.
        sample["players"].extend(dict(base, id=i, members=[111], ranks=[rank])
                                 for i, rank in enumerate([10, 30, 80], 4))
        leaders, (clubs, rows) = build_public.market_index(sample)
        self.assertEqual(leaders, [[0, 111, 80], [1, 111, 80]])
        self.assertEqual(len(clubs), 30)
        self.assertEqual(rows[0][1 + clubs.index(111)], 80)
        self.assertEqual(rows[0].count(None), 29)
        self.assertEqual(rows[1][1:], rows[0][1:])
        sample["players"][0]["free"] = False
        self.assertEqual(build_public.market_index(sample)[0], [[1, 111, 80]])
        sample["players"].pop()
        self.assertEqual(build_public.market_index(sample)[0], [])

    def test_radar_current_team_excludes_self_and_requires_three_peers(self):
        sample = export_fixture()
        base = dict(sample["players"][0], bio={}, values=[0.5], members=[111])
        sample["players"] = [dict(base, id=i, ranks=[v]) for i, v in enumerate([60, 10, 30, 80], 1)]
        sample["players"].append(dict(base, id=5, level="AAA", ranks=[60], members=[108]))
        sample["players"].append(dict(base, id=6, ranks=[60], members=[None], free=True, level="AAA"))

        def scores():
            meta, files = {}, {}
            build_public.market_index(sample, files, meta=meta)
            clubs, rows = json.loads(files[meta["radarAsset"]])
            return [row[clubs.index(111)] if row else None for row in rows]

        self.assertEqual(scores()[0], 800)
        self.assertEqual(scores()[-2:], [850, None])
        del sample["players"][3]
        self.assertIsNone(scores()[0])

    def test_reject_invalid_market_leader_payload(self):
        sample = export_fixture()
        sample["players"][0]["free"] = True
        clubs = sorted(map(int, sample["orgs"]))
        scores = [80] * len(clubs)
        for bad in [[-1, 111, scores], [0, 999, scores], [0, 111, [101] * 30],
                    [0, 111, [None] * 30], [0, 111, scores[:-1]], [0, 111, ["private"] * 30]]:
            with patch("build_public.subprocess.check_output",
                       return_value=json.dumps(dict(clubs=clubs, rows=[[*bad, []]]))):
                with self.assertRaisesRegex(ValueError, "Invalid market leader"):
                    build_public.market_index(sample)

    def test_reports_group_by_score_with_count_and_size_limits(self):
        sample = export_fixture()
        sample["players"] = [dict(sample["players"][0], free=True, id=i) for i in range(9)]
        clubs = sorted(map(int, sample["orgs"]))
        rows = [[i, 111, [70+i]*len(clubs), []] for i in range(9)]
        reports = [dict(index=i, org=111, score=70+i, count=1, ids=[1,2,3], differences=[],
                        metrics=[["fg:AVG","overall",20,30,3,.2,.1,.4]]*(3000 if i<3 else 1),
                        recent=None, scores=[[111,70+i]]) for i in range(9)]
        output = {}
        with patch("build_public.subprocess.check_output",
                   return_value=json.dumps(dict(clubs=clubs, rows=rows, reports=reports))):
            leaders, _ = build_public.market_index(sample, output)
        self.assertEqual(len(output), 4)
        self.assertEqual([r["index"] for r in json.loads(output[leaders[8][4]])], [8,7,6,5,4,3])
        for index, *_, path in leaders:
            self.assertIn(index, [r["index"] for r in json.loads(output[path])])
            self.assertLessEqual(len(output[path]), 165_000)

    def test_only_large_first_batch_splits_without_reordering(self):
        sample = export_fixture()
        sample["players"] = [dict(sample["players"][0], free=True, id=i) for i in range(12)]
        clubs = sorted(map(int, sample["orgs"]))
        rows = [[i, 111, [70+i]*len(clubs), []] for i in range(12)]
        reports = [dict(index=i, org=111, score=70+i, count=500, ids=[1,2,3], differences=[],
                        metrics=[["fg:AVG","overall",20,30,3,.2,.1,.4]]*500,
                        recent=None, scores=[[111,70+i]]) for i in range(12)]
        output = {}
        with patch("build_public.subprocess.check_output",
                   return_value=json.dumps(dict(clubs=clubs, rows=rows, reports=reports))):
            leaders, _ = build_public.market_index(sample, output)
        batches = sorted((json.loads(raw) for raw in output.values()), key=lambda batch: -batch[0]["score"])
        self.assertEqual([len(batch) for batch in batches], [3, 3, 6])
        self.assertEqual([r for batch in batches for r in batch], reports[::-1])
        for index, *_, path in leaders:
            self.assertIn(reports[index], json.loads(output[path]))
        for n, size, lengths in [(3, 200_000, [3]), (4, 99_999, [4]), (4, 100_000, [2,2]), (5, 180_000, [2,3])]:
            with self.subTest(n=n, size=size):
                self.assertEqual(list(map(len, build_public.opening_parts(reports[:n], size))), lengths)

    def test_pitcher_reports_keep_roles_separate_across_a_two_way_id(self):
        sample = export_fixture()
        sample["players"] = []
        for role, org, values in [("Starter", 111, [2,3,4]), ("Reliever", 108, [5,7,9])]:
            base = dict(role=role, name="Player", bio={}, values=[1.0], level="MLB",
                        ranks=[60], members=[None], free=True, fg={"WAR": 2})
            # A traded player may have more than one measured line.
            sample["players"].extend(dict(base, id=i) for i in range(6))
            for i, value in enumerate(values, 21):
                sample["players"].append(dict(base, id=i, members=[org], free=False,
                                              fg={"WAR": value},
                                              acquisitions=[dict(org=org,date="2026-12-10")]))
        files = {}
        leaders, _ = build_public.market_index(sample, files)
        self.assertEqual(len(leaders), 12)
        self.assertEqual(sorted(len(json.loads(raw)) for raw in files.values()), [1,1,5,5])
        for raw in files.values():
            batch = json.loads(raw)
            roles = {sample["players"][r["index"]]["role"] for r in batch}
            self.assertEqual(len(roles), 1)
            org, mean = (111, 3) if roles == {"Starter"} else (108, 7)
            for report in batch:
                self.assertEqual(report["org"], org)
                self.assertEqual(report["recent"]["size"], 3)
                self.assertEqual(next(m for m in report["metrics"] if m[0] == "fg:WAR")[5], mean)

    def test_all_metrics_keeps_undercovered_fields_out_of_fit(self):
        sample = export_fixture()
        base = dict(sample["players"][0], name="Example", bio={}, values=[0.5], ranks=[60],
                    members=[None], fg={"WAR": 2})
        sample["players"] = [dict(base, free=True)]
        for i in range(3):
            sample["players"].append(dict(base, id=2+i, members=[111],
                                          fg={"WAR": i} if i else {}))
        output = {}
        build_public.market_index(sample, output)
        report, = json.loads(next(iter(output.values())))
        self.assertNotIn("fg:WAR", [m[0] for m in report["metrics"]])
        key, rank, mean, n, club, count = next(m for m in report["differences"] if m[0] == "fg:WAR")
        self.assertIsNotNone(rank)
        self.assertEqual((mean,n,club,count), (None,2,None,2))

    def test_hitter_report_uses_only_measured_peers_and_recent_moves(self):
        sample = export_fixture()
        base = dict(sample["players"][0], name="Example", bio={}, values=[0.5], ranks=[60],
                    fg={"AVG": .25}, members=[None], private="excluded")
        sample["players"] = [dict(base, free=True), dict(base, free=True, id=2, level="AAA")]
        dates = ["2026-12-11", "2026-11-10", "2026-07-01", "2025-12-11"]
        for i, day in enumerate(dates, 3):
            sample["players"].append(dict(base, id=i, members=[111], fg={"AVG": i/10},
                                          acquisitions=[dict(org=111, date=day)]))
        files = {}
        leaders, _ = build_public.market_index(sample, files)
        self.assertEqual(len(files), 1)
        raw = files[leaders[0][4]]
        self.assertNotIn(b"excluded", raw)
        self.assertNotIn(b"Example", raw)
        report, = json.loads(raw)
        self.assertEqual(report["recent"]["size"], 3)
        self.assertEqual(report["ids"], [3,4,5,6])
        item = next(m for m in report["metrics"] if m[0] == "fg:AVG")
        self.assertEqual(item[4], 4)
        self.assertAlmostEqual(item[5], .45)
        self.assertEqual(item[6:8], [.3,.6])

    def test_market_highlights_allow_only_two_qualified_categories(self):
        sample = export_fixture()
        sample["players"][0]["free"] = True
        clubs = sorted(map(int, sample["orgs"]))
        good = [["arsenal", 90, 6], ["execution", 42.1, 3]]

        def leaders(preview):
            row = [0, 111, [80]*len(clubs), preview]
            with patch("build_public.subprocess.check_output",
                       return_value=json.dumps(dict(clubs=clubs, rows=[row]))):
                return build_public.market_index(sample)[0]

        self.assertEqual(leaders(good), [[0, 111, 80, good]])
        for bad in ([good[0]], [good[0], good[0]], good[::-1], [["private", 92, 5], good[1]],
                    [["arsenal", 101, 5], good[1]], [["arsenal", 100, 2], good[1]]):
            with self.assertRaisesRegex(ValueError, "Invalid market highlights"):
                leaders(bad)

    def test_deferred_peer_metrics_round_trip_and_atomic_failure(self):
        rows = [dict(id=i, role="Hitter", free=i % 11 == 0, fg={"WAR": i/10},
                     tracking={"x": {"values": [None, i], "ranks": [10, i/30]}},
                     statcastSplits=[i, 12.3]) for i in range(2800)]
        rows[2]["customRanks"] = {"a": 0.001}
        rows[3] = dict(id=3, free=False)
        expected = json.loads(json.dumps(rows))
        output = {}
        manifest, extras = build_public.split_metrics(output, rows)
        paths = manifest["Hitter"]
        self.assertEqual(len(paths), 2)
        self.assertEqual(extras, paths[1:])
        self.assertEqual(rows[0], expected[0])
        self.assertNotIn("fg", rows[1])
        blocks = [json.loads(output[k]) for k in paths]
        script = r"""
        const fs=require("fs"),assert=require("assert/strict");
        const [players,blocks]=JSON.parse(fs.readFileSync(0));
        const apply=require("vm").runInThisContext(fs.readFileSync("preview/data.js","utf8")+"\napplyPeerMetrics");
        const before=JSON.stringify(players);
        assert.throws(()=>apply(players,[blocks[0],[{index:0,fg:{}}]],["Hitter","Hitter"]));
        assert.equal(JSON.stringify(players),before);
        assert.throws(()=>apply(players,blocks,["Hitter","Starter"]));
        assert.equal(JSON.stringify(players),before);
        assert.throws(()=>apply(players,[blocks[0],blocks[0]],["Hitter","Hitter"]));
        assert.equal(JSON.stringify(players),before);
        apply(players,blocks,blocks.map(()=>"Hitter"));
        process.stdout.write(JSON.stringify(players));
        """
        actual = subprocess.check_output(["node","-e",script], cwd=build_public.ROOT,
                                         input=json.dumps([rows,blocks]).encode())
        self.assertEqual(json.loads(actual), expected)

    def test_two_way_profiles_keep_separate_offsets(self):
        rows = [dict(id=42, role="Hitter", fg={"WAR": 2.5}),
                dict(id=42, role="Starter", fg={"WAR": 3.1}),
                dict(id=43, role="Starter", free=True, fg={"WAR": 0.7})]
        files = {}
        manifest, extras = build_public.split_metrics(files, rows)
        self.assertEqual(extras, manifest["Hitter"])
        self.assertEqual(set(manifest), {"Hitter", "Starter"})
        for i, role in enumerate(("Hitter", "Starter")):
            path, = manifest[role]
            self.assertEqual(json.loads(files[path]), [{"index": i, "fg": {"WAR": (2.5, 3.1)[i]}}])
        self.assertEqual(rows[2]["fg"]["WAR"], 0.7)

    def test_hitter_columns_mixed_cohorts_and_atomic_rejection(self):
        # Interleave older seasons and other leagues. Include missing fields,
        # repeated values, zero, an unrated player and a free agent outside the pack.
        rows = [dict(id=i, role="Hitter", performanceYear=2025 if i % 13 == 0 else 2026,
                     level="AAA" if i % 31 == 0 else "MLB", free=i % 20 == 0,
                     ranks=None if i == 51 else [50], fg={"w": (i % 11 - 5) / 10})
                for i in range(200)]
        for i, row in enumerate(rows):
            if i % 3:
                row["fg"]["sparse"] = i % 7
            if i % 17 == 0:
                row["fg"] = {}
        expected = json.loads(json.dumps(rows))
        files = {}
        _, extras = build_public.split_metrics(files, rows)
        blocks = [json.loads(files[path]) for path in extras]
        script = r"""
        const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
        const [players,blocks,expected]=JSON.parse(fs.readFileSync(0));
        const scope=vm.createContext({players,snapshot:{season:2026},atob});
        for(const file of ["data","model","metrics"])
          vm.runInContext(fs.readFileSync("preview/"+file+".js","utf8"),scope);
        const before=JSON.stringify(players),bad=structuredClone(blocks[0]);
        bad.columns[1].shapes[0].push(10000);
        assert.throws(()=>scope.applyPeerMetrics(players,[bad],["Hitter"]));
        assert.throws(()=>scope.applyPeerMetrics(players,[blocks[0],blocks[0]],["Hitter","Hitter"]));
        assert.equal(JSON.stringify(players),before);
        scope.applyPeerMetrics(players,blocks,blocks.map(()=>"Hitter"));
        const lazy=p=>!!Object.getOwnPropertyDescriptor(p,"fg").get;
        assert(lazy(players[1]));
        for(const i of [1,2,3,17]){
          assert.deepEqual(Array.from(scope.hitterFields(players[i])),Object.keys(expected[i].fg));
          for(const key of ["w","sparse","absent"])
            assert.equal(scope.hitterValue(players[i],key),expected[i].fg[key]);
        }
        assert(lazy(players[2]));
        for(const key of ["w","sparse"]){
          const read=scope.rankReader("fg:"+key);
          for(const i of [2,13,31,51,60,68,19]){
            const p=expected[i],v=p.fg[key];
            const group=expected.filter(q=>q.level===p.level&&q.performanceYear===p.performanceYear&&
              q.ranks&&Number.isFinite(q.fg[key]));
            const sum=group.reduce((n,q)=>n+(q.fg[key]<v?2:q.fg[key]===v?1:0),0);
            assert.equal(read(players[i]),p.ranks&&Number.isFinite(v)?50*sum/group.length:null);
          }
        }
        assert(lazy(players[1]));
        assert.deepEqual(JSON.parse(JSON.stringify(players)),expected);
        assert.equal(lazy(players[1]),false);
        assert(vm.runInContext("players.every(p=>!hitterColumns.has(p))",scope));
        // A later distribution still works after all column views are released.
        const member=players[2];
        const peers=expected.filter(q=>q.level===member.level&&q.performanceYear===member.performanceYear&&
          q.ranks&&Number.isFinite(q.fg.w)).map(p=>p.fg.w).sort((a,b)=>a-b);
        assert.deepEqual(Array.from(scope.distribution(scope.cohortMembers(member,false),p=>p.fg.w,"fg:w")),peers);
        """
        subprocess.run(["node", "-e", script], cwd=build_public.ROOT,
                       input=json.dumps([rows, blocks, expected]).encode(), check=True)

    def test_packed_rates_retain_source_and_skip_misaligned_rows(self):
        batch = [dict(index=i, fg={"H": i, "AB": 3*i, "AVG": 0.333333,
                                   "SO": i, "PA": i*4, "K%": 0.25}) for i in range(100)]
        batch[0]["fg"]["AVG"] = -0.0
        batch[1]["fg"]["AVG"] = 0.4567891
        del batch[2]["fg"]["SO"]
        del batch[3]["fg"]["K%"]  # equal lengths, different members
        block = build_public.pack_hitter_fg(batch)
        table = block["columns"][1]
        rate = table["columns"][table["keys"].index("AVG")]
        self.assertEqual(rate["fixes"], [[0, -0.0], [1, 0.4567891]])
        self.assertNotIn("ratio", table["columns"][table["keys"].index("K%")])
        script = r"""
        const unpack=require("./preview/data.js"),assert=require("node:assert/strict");
        const [block,batch]=JSON.parse(require("node:fs").readFileSync(0));
        assert.deepEqual(unpack(block),batch);
        const rate=block.columns[1].columns.find(c=>c.ratio);
        rate.fixes.push([batch.length,0]);
        assert.throws(()=>unpack(block),/Invalid rate correction/);
        """
        subprocess.run(["node", "-e", script], cwd=build_public.ROOT,
                       input=json.dumps([block,batch]).encode(), check=True)

    def test_hitter_offsets_all_widths_and_invalid_columns(self):
        columns = []
        for width in range(1, 33):
            maximum = (1 << width) - 1
            values = [0, maximum] + [(i * 101003) & maximum for i in range(67)]
            column = dict(data=[x - 100 for x in values], scale=1000000)
            compact = build_public.compact_column(column)
            self.assertEqual(compact["width"], width)
            columns.append([compact, [v / column["scale"] for v in column["data"]]])
        for values in ([0, 1], [0] * 100, [None, 1] * 50, [-0.0, 1] * 50,
                       [1 / 3, 0] * 50, [0, 2**32] * 50, [True, 1] * 50):
            self.assertIs(build_public.compact_column(values), values)
        script = r"""
        const unpack=require("./preview/data.js"),assert=require("node:assert/strict");
        const cases=JSON.parse(require("node:fs").readFileSync(0));
        for(const [column,values] of cases)assert.deepEqual(unpack(column),values);
        const first=cases[0][0];
        for(const patch of [{width:0},{width:33},{scale:0},{low:1.1},{count:0},
                            {offsets:""},{count:99999},{offsets:"////////////"}])
          assert.throws(()=>unpack({...first,...patch}));
        """
        subprocess.run(["node", "-e", script], cwd=build_public.ROOT,
                       input=json.dumps(columns).encode(), check=True)

    def test_shortest_exact_decimal_scale(self):
        for scale in (10, 10000, 100000):
            values = [1 / scale, -3 / scale, 0.0, 123 / scale]
            block = build_public.pack(values)
            self.assertEqual(block["scale"], scale)
            self.assertEqual([v / scale for v in block["data"]], values)
        precise = [1 / 3, 0.1, -0.00005, 9.0]
        self.assertEqual(build_public.pack(precise), precise)

    def test_packed_records_round_trip_in_browser_decoder(self):
        rows=[dict(id=i,stats={"K%":i/100,"rate":0.12345678},mixed=[None,False,"0",i],
                   nested=[[i],[]],names=["A","B"] if i else []) for i in range(15)]
        rows[1]["stats"]={"rate":None,"K%":0}
        rows[3]["optional"]={}
        rows[5]["stats"]={}
        rows[7]["city"]="Montréal"
        script="const unpack=require('./preview/data.js');process.stdout.write(JSON.stringify(unpack(JSON.parse(require('fs').readFileSync(0,'utf8')))))"
        actual=subprocess.check_output(["node","-e",script],cwd=build_public.ROOT,
                                       input=build_public.encoded(build_public.pack(rows)).encode())
        result=json.loads(actual)
        self.assertEqual(rows,result)
        for a,b in zip(rows,result):
            self.assertEqual(list(a["stats"]),list(b["stats"]))

    def test_activity_migration_and_refresh(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            site=root/"site"
            dist=site/"dist"
            hosting=site/".openai/hosting.json"
            hosting.parent.mkdir(parents=True)
            hosting.write_text(json.dumps({"project_id":"test","static":{"directory":"dist"}}))
            for name in build_public.ASSETS:
                (root/name).write_text("")
            (root/"index.html").write_text('<head></head><script src="current.js"></script>')
            sample=export_fixture()
            (root/"current.js").write_text("window.currentFit="+json.dumps(sample))
            with patch.multiple(build_public,SITE=site,DIST=dist,SOURCE=root), contextlib.redirect_stdout(io.StringIO()):
                build_public.main()
                self.assertNotIn('name="activity"',(dist/"index.html").read_text())
                build_public.main(enable_activity=True)
                self.assertFalse((dist/"index.html").exists())
                self.assertEqual(json.loads(hosting.read_bytes()),{"project_id":"test","d1":"DB"})
                build_public.main()
                self.assertIn('name="activity"',(dist/"client/index.html").read_text())
                self.assertTrue((dist/"server/index.js").is_file())
                self.assertTrue((site/"drizzle/0000_daily_activity.sql").is_file())
                (dist/"client/unreviewed.txt").write_text("unexpected")
                with self.assertRaisesRegex(ValueError,"Unexpected public asset"):
                    build_public.main()

    def test_research_assets_are_separate_and_versioned(self):
        sample=dict(players=[],internationalPlayers=[],transactions=[],refresh={},lab={
            "parks":{"batters":{"123":[111222333]},"layout":{}},
            "transform":{"profiles":{"456":[444555666]},"quality":{}}
        })
        # Test packing independently from the full MLB feed schema.
        with patch.object(build_public,"validate_snapshot"):
            files=build_public.pages_export(sample)
            scripts=b"".join(blob for name,blob in files.items() if name.startswith("data-") and name.endswith(".js"))
            for mode,key in (("parks","batters"),("transform","profiles")):
                name,= [n for n in files if n.startswith("data-"+mode+"-")]
                self.assertIn(name.encode(),scripts)
                self.assertEqual(json.loads(files[name]),sample["lab"][mode])
                player,=sample["lab"][mode][key]
                self.assertIn(('"'+player+'":1').encode(),scripts)
                self.assertNotIn(str(sample["lab"][mode][key][player][0]).encode(),scripts)
                self.assertNotIn(name.encode(),files["index.html"])
            sample["lab"]["parks"]["batters"]["123"].append(42)
            changed=build_public.pages_export(sample)
            self.assertEqual(len(set(files)-set(changed)),2)

    def test_tools_fetch_only_their_own_studies(self):
        lab=dict(parks=dict(batters={"1":[]},layout={}),position=dict(starts=[112233]),
                 mechanics=dict(profiles={"2":{"10":998877,"2":445566}},groups={},examples=[]),
                 deadline=dict(players=[778899],teams={},weights=[]),
                 operations=dict(office=[919191]),destinations=dict(winter=[828282]))
        sample=dict(export_fixture(),lab=lab,landing={},exchange={},strategy={})
        with patch.object(build_public,"validate_snapshot"):
            files=build_public.pages_export(sample)
        startup=b"".join(v for k,v in files.items() if k.startswith("data-") and k.endswith(".js"))
        for number in (112233,998877,445566,778899,919191,828282):
            self.assertNotIn(str(number).encode(),startup)
        self.assertIn(b'"profiles":{"2":{"2":1}}',startup)
        def asset(name):
            raw,=[v for k,v in files.items() if k.startswith("data-"+name+"-")]
            return json.loads(raw)
        self.assertEqual(asset("parks"),dict(lab["parks"],position=lab["position"]))
        for name in ("mechanics","deadline"):
            self.assertEqual(asset(name),lab[name])
        self.assertEqual(asset("strategy")["studies"],{k:lab[k] for k in ("operations","destinations")})

    def test_minor_contact_is_lazy_and_separate(self):
        sample=dict(players=[],internationalPlayers=[],transactions=[],refresh={},lab={
            "minorParks":{"batters":{"123":[111222333],"124":[444555666]}}})
        with patch.object(build_public,"validate_snapshot"):
            files=build_public.pages_export(sample)
        scripts=b"".join(v for k,v in files.items() if k.startswith("data-") and k.endswith(".js"))
        for key,row in sample["lab"]["minorParks"]["batters"].items():
            path,=[k for k,v in files.items() if k.startswith("data-minorparks-")
                   and key in json.loads(v)["batters"]]
            self.assertIn(path.encode(),scripts)
            self.assertNotIn(str(row[0]).encode(),scripts)
            self.assertEqual(json.loads(files[path])["batters"],{key:row})

    def test_pages_export_only_serves_reviewed_data(self):
        sample=export_fixture()
        with self.assertRaisesRegex(ValueError,"snapshot fields"):
            pages.pages_export(dict(sample,unreviewed="test"))
        files=pages.pages_export(sample)
        self.assertEqual(json.loads(files["refresh.json"]),sample["refresh"])
        self.assertTrue(any(name.startswith("data-") for name in files))
        self.assertNotIn(b'name="activity"',files["index.html"])
        self.assertNotIn("profiles.json.gz",files)
