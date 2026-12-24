"""Replay a local Pages build in disposable browsers. Never touches the publisher."""
import argparse
from collections import Counter
from datetime import date
import gzip
import json
import os
import re
import shutil
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import subprocess
import tempfile
import threading
import uuid

from build_public import pages_export

ROOT = Path(__file__).resolve().parents[1]
SUITES = ("navigation", "keyboard", "ui", "flows", "profile", "highlights", "layouts", "directory", "share", "daily")
CANDIDATE = ("affiliates","international","offers","history")


class Preview(ThreadingHTTPServer):
    request_queue_size = 64

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.interruptions = Counter()
        self.lock = threading.Lock()

    def interrupted(self, path):
        # Keep diagnostics bounded and omit client addresses, paths and queries.
        name = path.partition("?")[0].rsplit("/", 1)[-1]
        match = re.match(r"data-(peers|report|radar|clubfits|depth)-", name)
        with self.lock:
            self.interruptions[match[1] if match else "other"] += 1

    def report_interruptions(self):
        with self.lock:
            if self.interruptions:
                print("Loopback response writes interrupted", dict(self.interruptions), flush=True)
                self.interruptions.clear()


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def copyfile(self, source, outputfile):
        # Closing a disposable tab can interrupt a response mid-transfer.
        # Keep filesystem, timeout and other server errors visible.
        try:
            super().copyfile(source, outputfile)
        except (BrokenPipeError, ConnectionAbortedError, ConnectionResetError):
            self.close_connection = True
            self.server.interrupted(self.path)

    def send_head(self):
        path = Path(self.translate_path(self.path))
        if (path.name.startswith("data-")
                and path.suffix in (".js", ".json") and "gzip" in self.headers.get("Accept-Encoding", "")
                and path.with_suffix(".gz").is_file()):
            raw = path.with_suffix(".gz")
            self.send_response(200)
            self.send_header("Content-Type", "application/json" if path.suffix == ".json" else "text/javascript")
            # A cached response retains the same identifier. Used only by the
            # loopback browse test, where transferSize varies across engines.
            if path.name.startswith(("data-report-", "data-peers-")) and path.suffix == ".json":
                self.send_header("X-QA-Transfer", uuid.uuid4().hex)
            self.send_header("Content-Encoding", "gzip")
            self.send_header("Content-Length", str(raw.stat().st_size))
            self.send_header("Cache-Control", "public, max-age=3600, immutable")
            self.end_headers()
            return raw.open("rb")
        return super().send_head()

    def list_directory(self, path):
        self.send_error(404)


def export(folder, checkout, cache, check_packing=False, plain_hitters=False, *, expect_date=None):
    if checkout:
        from qa_release import candidate
        snapshot = candidate(checkout, cache, expect_date=expect_date)
    else:
        source = (ROOT/"preview/current.js").read_text(encoding="utf8")
        snapshot = json.loads(source.split("=", 1)[1].strip().rstrip(";"))
    original = json.dumps(snapshot, separators=(",", ":"), allow_nan=False).encode() if check_packing else None
    if os.environ.get("BT_RATE_REFERENCE")=="1":
        from unittest.mock import patch
        with patch("build_public.RATIOS", {}):
            write_export(folder / "plain", snapshot, original)
    elif plain_hitters:
        # Use the same pre-export data for both pages, including forecast inputs.
        from unittest.mock import patch
        from build_public import pack
        with patch("build_public.pack_hitter_fg", pack):
            write_export(folder / "plain", snapshot, original)
    if os.environ.get("BT_OPENING_PAIR") != "1":
        write_export(folder, snapshot, original)
    else:
        from unittest.mock import patch
        with patch("build_public.opening_parts", lambda batch, size: (batch,)):
            write_export(folder / "plain", snapshot, original)
        write_export(folder, snapshot, original)

        def reports(root):
            rows = {}
            for path in root.glob("data-report-*.json"):
                for report in json.loads(path.read_bytes()):
                    if report["index"] in rows:
                        raise ValueError("Duplicate market report")
                    rows[report["index"]] = report
            return rows
        current = reports(folder)
        if not current or current != reports(folder / "plain"):
            raise ValueError("Batch split changed market evidence")
        print(f"Matched {len(current)} reports across layouts", flush=True)


def write_export(folder, snapshot, original):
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
    if original is not None:
        subprocess.run(["node", "research/check_packing.cjs", folder, "-"], input=original,
                       cwd=ROOT, check=True)
    initial = [raw for name, raw in files.items() if name.startswith("data-") and name.endswith(".js")]
    print(snapshot["dates"][-1], len(files), "assets,", len(initial), "startup data scripts,",
          sum(map(len, initial)), "bytes,", sum(len(gzip.compress(raw, 6)) for raw in initial),
          "bytes with local gzip", flush=True)


def instrument(folder):
    """Instrument only the disposable export, never the publisher."""
    for script in [*folder.glob("data-*.js"), *folder.glob("data-peers-*.json")]:
        script.with_suffix(".gz").write_bytes(gzip.compress(script.read_bytes(), 6))

    def insert(name, token, replacement):
        path = folder / name
        source = path.read_text(encoding="utf8")
        if source.count(token) != 1:
            raise ValueError(f"Missing or ambiguous timing location in {name}: {token}")
        path.write_text(source.replace(token, replacement), encoding="utf8")

    insert("data.js", "function unpackRows(block){", """window.unpackTime=0;
function unpackRows(block){
  const start=performance.now();
  const rows=decodeBlock(block);
  window.unpackTime+=performance.now()-start;
  return rows;
}
function decodeBlock(block){""")
    path = folder / "data.js"
    path.write_text(path.read_text(encoding="utf8").replace(".map(unpackRows)", ".map(decodeBlock)"), encoding="utf8")
    insert("model.js", '"use strict";', '"use strict";performance.mark("loaded");')
    insert("explorer.js", "\n  routeFromHash();", '\nperformance.mark("route");routeFromHash();')
    insert("explorer.js", "lastRows=buildRows();",
           'performance.mark("score");lastRows=buildRows();performance.mark("ranked");')
    insert("explorer.js", 'document.body.classList.add("ready");',
           'performance.mark("ready");document.body.classList.add("ready");')


def compress_assets(root, suites):
    """Use the same transfer sizes for standalone and combined timing runs."""
    patterns = set()
    if suites & {"switchtime", "reportframes"}:
        patterns.add("data-*.js")
    if suites & {"reporttime", "switchtime", "browse", "reportframes", "revisit"}:
        patterns.update(("data-peers-*.json", "data-report-*.json"))
    if suites & {"dashboard", "dashboardtime", "watchreturn"}:
        patterns.update(("data-radar-*.json", "data-depth-*.json", "data-clubfits-*.json",
                         "data-peers-*.json", "data-*.js"))
    if "clubtime" in suites:
        patterns.add("data-clubfits-*.json")
    for pattern in sorted(patterns):
        for asset in root.rglob(pattern):
            packed = gzip.compress(asset.read_bytes(), 6)
            asset.with_suffix(".gz").write_bytes(packed)
            if "clubtime" in suites and asset.name.startswith("data-clubfits-"):
                print("Club fits bytes", asset.stat().st_size, "gzip", len(packed), flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--browser", choices=("chrome","firefox","webkit"), action="append")
    parser.add_argument("--suite", choices=SUITES+CANDIDATE+('access','lab','storage','timing','startup','leaders','clubfits','clubtime','peers','hitterload','roles','reporttime','journey','dashboard','dashboardtime','watchreturn','briefing','briefinglinks','profileload','panels','reporttouch','firsttap','fantabs','fanfocus','rosterupdate','switchtime','reports','revisit','rankfocus','rankcontrast','metricnav','textscale','localkeys','browse','metricstime','reportframes'), action="append")
    parser.add_argument("--candidate", type=Path, help="Rebuild from a completed publisher checkout")
    parser.add_argument("--expect-date", type=date.fromisoformat, metavar="YYYY-MM-DD",
                        help="Require this publisher roster date before rebuilding a candidate")
    parser.add_argument("--check-packing", action="store_true", help="Compare the export with its pre-pack snapshot")
    parser.add_argument("--approvals", type=Path, default=ROOT/"data/qa")
    parser.add_argument("--rank-baseline", help="Trusted Git commit or 'uncached' for paired Chrome timing")
    parser.add_argument("--plain-hitters", action="store_true", help="Pair switchtime with ordinary numeric columns")
    args = parser.parse_args()
    if args.expect_date and not args.candidate:
        parser.error("--expect-date requires --candidate")
    rates = os.environ.get("BT_RATE_REFERENCE") == "1"
    revision = os.environ.get("BT_PANEL_REFERENCE", "")
    opening = os.environ.get("BT_OPENING_PAIR") == "1"
    if opening:
        if revision and not re.fullmatch(r"[a-f0-9]{7,40}", revision):
            parser.error("Use a hexadecimal commit ID for BT_PANEL_REFERENCE")
        sweep = args.suite == ["switchtime"] and os.environ.get("BT_FIRST_PAGE") == "1"
        frames = args.suite == ["reportframes"] and revision
        if not (sweep or frames) or args.plain_hitters or rates or os.environ.get("BT_REPORT_PAIR") == "1":
            parser.error("BT_OPENING_PAIR needs switchtime with BT_FIRST_PAGE=1 or reportframes with BT_PANEL_REFERENCE")
    if rates and (args.suite != ["switchtime"] or args.plain_hitters or
                  not re.fullmatch(r"[a-f0-9]{7,40}", revision)):
        parser.error("BT_RATE_REFERENCE requires switchtime and a hexadecimal BT_PANEL_REFERENCE")
    if args.plain_hitters and (args.suite != ["switchtime"] or os.environ.get("BT_PANEL_REFERENCE")):
        parser.error("--plain-hitters requires switchtime without a script reference")
    if args.rank_baseline:
        if args.rank_baseline != "uncached" and not re.fullmatch(r"[a-f0-9]{7,40}", args.rank_baseline):
            parser.error("Use a hexadecimal commit ID for --rank-baseline")
        if args.suite != ["timing"] or args.browser not in (None, ["chrome"]):
            parser.error("--rank-baseline requires --suite timing with Chrome")
    failed = []
    with tempfile.TemporaryDirectory(dir=ROOT/"data/qa") as tmp:
        export(Path(tmp).resolve(), args.candidate, args.approvals, args.check_packing, args.plain_hitters,
               expect_date=args.expect_date)
        if opening and revision and sweep:
            # Keep Playwright routing off during timed report downloads.
            (Path(tmp) / "plain" / "explorer.js").write_bytes(subprocess.check_output(
                ["git", "show", f"{revision}:preview/explorer.js"], cwd=ROOT))
            print("Opening comparison against explorer.js at", revision, flush=True)
        if rates:
            # Deliver both builds through the same server and throttled connection.
            for name in ("model.js", "data.js", "metrics.js", "explorer.js", "wide.js",
                         "explorer.css", "ballpark.css"):
                (Path(tmp) / "plain" / name).write_bytes(subprocess.check_output(
                    ["git", "show", f"{revision}:preview/{name}"], cwd=ROOT))
        if args.rank_baseline:
            # Keep the data identical and disable the shortcut only in the comparison copies.
            root = Path(tmp)
            reference = root / "reference"
            reference.mkdir()
            for asset in root.iterdir():
                if asset.is_file():
                    shutil.copyfile(asset, reference / asset.name)
            for folder in ([reference] if args.rank_baseline == "uncached" else [reference, root]):
                path = folder / "explorer.js"
                source = path.read_text(encoding="utf8")
                if source.count("snapshot.marketLeaders||[]") != 1:
                    raise ValueError("Cannot disable the market shortcut for comparison")
                path.write_text(source.replace("snapshot.marketLeaders||[]", "[]"), encoding="utf8")
            if args.rank_baseline != "uncached":
                for name in ("metrics.js", "wide.js"):
                    source = subprocess.check_output(
                        ["git", "show", f"{args.rank_baseline}:preview/{name}"], cwd=ROOT)
                    (reference / name).write_bytes(source)
        compress_assets(Path(tmp), set(args.suite or []))
        if os.environ.get("BT_LOCAL_PROFILE") == "1":
            if args.suite != ["timing"]:
                parser.error("Local profiling requires --suite timing")
            for folder in ([root, reference] if args.rank_baseline else [Path(tmp)]):
                instrument(folder)
        def serve(*args):
            return Handler(*args, directory=tmp)
        with Preview(("127.0.0.1", 0), serve) as server:
            url = f"http://127.0.0.1:{server.server_port}/"
            worker = threading.Thread(target=server.serve_forever, daemon=True)
            worker.start()
            try:
                for browser in args.browser or ["chrome"]:
                    env = dict(os.environ, BT_TEST_BROWSER=browser, BT_TEST_BASE=url)
                    if opening and sweep:
                        env.pop("BT_PANEL_REFERENCE", None)  # Served directly from plain/.
                    if args.plain_hitters:
                        env["BT_PLAIN_HITTERS"] = "1"
                    if args.rank_baseline:
                        env["BT_RANK_REFERENCE"] = url + "reference/"
                        env["BT_COMPARE_LEADERS"] = str(int(args.rank_baseline == "uncached"))
                    for suite in args.suite or (CANDIDATE if args.candidate else SUITES):
                        print(browser, suite, flush=True)
                        result = subprocess.run(["node", f"research/check_{suite}.cjs"], cwd=ROOT, env=env)
                        server.report_interruptions()
                        if result.returncode:
                            failed.append(f"{browser}/{suite}")
            finally:
                server.shutdown()
                worker.join()
    if failed:
        raise SystemExit("Failed checks: "+", ".join(failed))


if __name__ == "__main__":
    main()
