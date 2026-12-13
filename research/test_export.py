"""Check the release layout without a snapshot, hosting account or network."""
import contextlib
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import build_public
import pages


class ExportTest(unittest.TestCase):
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
            sample=dict(dates=["2026-12-11"],players=[],internationalPlayers=[],transactions=[],
                        refresh={"asOf":"2026-12-11"},transactionCoverage={"asOf":"2026-12-11"})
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

    def test_pages_export_only_serves_reviewed_data(self):
        sample=dict(dates=["2026-12-11"],players=[],internationalPlayers=[],transactions=[],
                    refresh={"asOf":"2026-12-11"},transactionCoverage={"asOf":"2026-12-11"})
        with self.assertRaisesRegex(ValueError,"snapshot fields"):
            pages.pages_export(dict(sample,unreviewed="test"))
        files=pages.pages_export(sample)
        self.assertEqual(json.loads(files["refresh.json"]),sample["refresh"])
        self.assertTrue(any(name.startswith("data-") for name in files))
        self.assertNotIn(b'name="activity"',files["index.html"])
        self.assertNotIn("profiles.json.gz",files)
