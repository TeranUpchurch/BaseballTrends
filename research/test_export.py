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
