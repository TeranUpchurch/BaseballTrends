"""Replay a local Pages build in disposable browsers. Never touches the publisher."""
import argparse
import gzip
import json
import os
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import subprocess
import tempfile
import threading

from build_public import pages_export

ROOT = Path(__file__).resolve().parents[1]
SUITES = ("navigation", "keyboard", "ui", "flows", "profile", "highlights", "layouts", "directory", "share", "daily")
CANDIDATE = ("affiliates","international","offers","history")


class Preview(ThreadingHTTPServer):
    request_queue_size = 64


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def list_directory(self, path):
        self.send_error(404)


def export(folder, checkout, cache):
    if checkout:
        from qa_release import candidate
        snapshot = candidate(checkout, cache)
    else:
        source = (ROOT/"preview/current.js").read_text(encoding="utf8")
        snapshot = json.loads(source.split("=", 1)[1].strip().rstrip(";"))
    files = pages_export(snapshot)
    # WebKit upgrades even loopback HTTP subresources. Leave the release export untouched.
    for name, raw in files.items():
        if name.endswith(".html"):
            raw = raw.replace(b"; upgrade-insecure-requests", b"")
        target = (folder/name).resolve()
        if not target.is_relative_to(folder):
            raise ValueError("Unexpected export path")
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(raw)
    initial = [raw for name, raw in files.items() if name.startswith("data-") and name.endswith(".js")]
    print(snapshot["dates"][-1], len(files), "assets,", len(initial), "startup data scripts,",
          sum(map(len, initial)), "bytes,", sum(len(gzip.compress(raw, 6)) for raw in initial),
          "bytes with local gzip", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--browser", choices=("chrome","firefox","webkit"), action="append")
    parser.add_argument("--suite", choices=SUITES+CANDIDATE+('access','lab','storage','timing'), action="append")
    parser.add_argument("--candidate", type=Path, help="Rebuild from a completed publisher checkout")
    parser.add_argument("--approvals", type=Path, default=ROOT/"data/qa")
    args = parser.parse_args()
    failed = []
    with tempfile.TemporaryDirectory(dir=ROOT/"data/qa") as tmp:
        export(Path(tmp).resolve(), args.candidate, args.approvals)
        def serve(*args):
            return Handler(*args, directory=tmp)
        with Preview(("127.0.0.1", 0), serve) as server:
            url = f"http://127.0.0.1:{server.server_port}/"
            worker = threading.Thread(target=server.serve_forever, daemon=True)
            worker.start()
            try:
                for browser in args.browser or ["chrome"]:
                    env = dict(os.environ, BT_TEST_BROWSER=browser, BT_TEST_BASE=url)
                    for suite in args.suite or (CANDIDATE if args.candidate else SUITES):
                        print(browser, suite, flush=True)
                        result = subprocess.run(["node", f"research/check_{suite}.cjs"], cwd=ROOT, env=env)
                        if result.returncode:
                            failed.append(f"{browser}/{suite}")
            finally:
                server.shutdown()
                worker.join()
    if failed:
        raise SystemExit("Failed checks: "+", ".join(failed))


if __name__ == "__main__":
    main()
