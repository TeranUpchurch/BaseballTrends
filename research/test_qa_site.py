"""Local browser replay keeps aborted response diagnostics separate from failures."""
from contextlib import redirect_stdout
from io import BytesIO, StringIO
import unittest
from unittest.mock import Mock

import gzip
from pathlib import Path
from tempfile import TemporaryDirectory

from qa_site import Handler, Preview, compress_assets


class CompressionTests(unittest.TestCase):
    def test_cold_frames_use_compressed_scripts_in_both_exports(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "plain").mkdir()
            for folder in (root, root / "plain"):
                for name in ("data-start.js", "data-report-x.json", "data-peers-x.json", "explorer.js"):
                    (folder / name).write_bytes(b"x" * 100)
            compress_assets(root, {"reportframes"})
            for folder in (root, root / "plain"):
                for name in ("data-start", "data-report-x", "data-peers-x"):
                    self.assertEqual(gzip.decompress((folder / (name + ".gz")).read_bytes()), b"x" * 100)
                self.assertFalse((folder / "explorer.gz").exists())


class PreviewTests(unittest.TestCase):
    def setUp(self):
        self.server = Preview(("127.0.0.1", 0), Handler, bind_and_activate=False)
        self.addCleanup(self.server.server_close)
        self.handler = Handler.__new__(Handler)
        self.handler.server = self.server
        self.handler.path = "/data-report-private.json?user=private"

    def send(self, error):
        output = Mock()
        output.write.side_effect = error
        self.handler.copyfile(BytesIO(b"sample"), output)

    def test_response_disconnects_are_counted_without_request_details(self):
        for error in (BrokenPipeError, ConnectionAbortedError, ConnectionResetError):
            self.send(error)
        self.assertTrue(self.handler.close_connection)
        self.handler.path = "/unknown?file=data-peers-private"
        self.send(ConnectionResetError)
        with redirect_stdout(StringIO()) as output:
            self.server.report_interruptions()
            self.server.report_interruptions()
        self.assertEqual(output.getvalue().splitlines(),
                         ["Loopback response writes interrupted {'report': 3, 'other': 1}"])

    def test_unrelated_errors_propagate(self):
        for error in (TimeoutError, PermissionError, OSError):
            with self.assertRaises(error):
                self.send(error)
        self.assertFalse(self.server.interruptions)

    def test_normal_transfer(self):
        output = BytesIO()
        self.handler.copyfile(BytesIO(b"payload"), output)
        self.assertEqual(output.getvalue(), b"payload")
        self.assertFalse(self.server.interruptions)
