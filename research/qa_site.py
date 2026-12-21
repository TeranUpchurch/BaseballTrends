"""Replay a local Pages build in disposable browsers. Never touches the publisher."""
import argparse
import gzip
import hashlib
import json
import os
import re
import shutil
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import subprocess
import tempfile
import threading

from build_public import encoded, market_index, pages_export

ROOT = Path(__file__).resolve().parents[1]
SUITES = ("navigation", "keyboard", "ui", "flows", "profile", "highlights", "layouts", "directory", "share", "daily")
CANDIDATE = ("affiliates","international","offers","history")


class Preview(ThreadingHTTPServer):
    request_queue_size = 64


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def send_head(self):
        path = Path(self.translate_path(self.path))
        if (path.name.startswith("data-")
                and path.suffix in (".js", ".json") and "gzip" in self.headers.get("Accept-Encoding", "")
                and path.with_suffix(".gz").is_file()):
            raw = path.with_suffix(".gz")
            self.send_response(200)
            self.send_header("Content-Type", "application/json" if path.suffix == ".json" else "text/javascript")
            self.send_header("Content-Encoding", "gzip")
            self.send_header("Content-Length", str(raw.stat().st_size))
            self.send_header("Cache-Control", "public, max-age=3600, immutable")
            self.end_headers()
            return raw.open("rb")
        return super().send_head()

    def list_directory(self, path):
        self.send_error(404)


def opening_parts(batch, size):
    """Split only a large leading batch. Keep two adjacent taps per part."""
    if len(batch) < 4 or size < 100_000:
        return (batch,)
    cut = len(batch) // 2
    return batch[:cut], batch[cut:]


def split_market_index(snapshot, output):
    """Loopback experiment only. Preserve the publisher's later batch boundaries."""
    leaders, scores = market_index(snapshot, output)
    indexed = {row[0]: row for row in leaders if len(row) == 5}
    seen = set()
    for index, _, _, _, path in sorted(indexed.values(), key=lambda row: -row[2]):
        role = snapshot["players"][index]["role"]
        if role in seen:
            continue
        seen.add(role)
        raw = output[path]
        parts = opening_parts(json.loads(raw), len(raw))
        if len(parts) == 1:
            continue
        del output[path]
        for part in parts:
            content = encoded(part).encode()
            name = f"data-report-{hashlib.sha256(content).hexdigest()[:12]}.json"
            output[name] = content
            for report in part:
                indexed[report["index"]][4] = name
    return leaders, scores


def export(folder, checkout, cache, check_packing=False, plain_hitters=False):
    if checkout:
        from qa_release import candidate
        snapshot = candidate(checkout, cache)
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
        write_export(folder / "plain", snapshot, original)
        with patch("build_public.market_index", split_market_index):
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


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--browser", choices=("chrome","firefox","webkit"), action="append")
    parser.add_argument("--suite", choices=SUITES+CANDIDATE+('access','lab','storage','timing','startup','leaders','clubfits','clubtime','peers','hitterload','roles','reporttime','profileload','panels','reporttouch','switchtime','reports','browse','metricstime','reportframes'), action="append")
    parser.add_argument("--candidate", type=Path, help="Rebuild from a completed publisher checkout")
    parser.add_argument("--check-packing", action="store_true", help="Compare the export with its pre-pack snapshot")
    parser.add_argument("--approvals", type=Path, default=ROOT/"data/qa")
    parser.add_argument("--rank-baseline", help="Trusted Git commit or 'uncached' for paired Chrome timing")
    parser.add_argument("--plain-hitters", action="store_true", help="Pair switchtime with ordinary numeric columns")
    args = parser.parse_args()
    rates = os.environ.get("BT_RATE_REFERENCE") == "1"
    revision = os.environ.get("BT_PANEL_REFERENCE", "")
    if os.environ.get("BT_OPENING_PAIR") == "1" and (
            args.suite != ["switchtime"] or args.plain_hitters or rates or revision
            or os.environ.get("BT_FIRST_PAGE") != "1" or os.environ.get("BT_REPORT_PAIR") == "1"):
        parser.error("BT_OPENING_PAIR requires switchtime, BT_FIRST_PAGE=1 and no other reference")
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
        export(Path(tmp).resolve(), args.candidate, args.approvals, args.check_packing, args.plain_hitters)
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
        if "switchtime" in (args.suite or []):
            for asset in Path(tmp).rglob("data-*.js"):
                asset.with_suffix(".gz").write_bytes(gzip.compress(asset.read_bytes(), 6))
        if {"reporttime", "switchtime", "browse", "reportframes"}.intersection(args.suite or []):
            for asset in [*Path(tmp).rglob("data-peers-*.json"), *Path(tmp).rglob("data-report-*.json")]:
                asset.with_suffix(".gz").write_bytes(gzip.compress(asset.read_bytes(), 6))
        if "clubtime" in (args.suite or []):
            for asset in Path(tmp).glob("data-clubfits-*.json"):
                packed = gzip.compress(asset.read_bytes(), 6)
                asset.with_suffix(".gz").write_bytes(packed)
                print("Club fits bytes", asset.stat().st_size, "gzip", len(packed), flush=True)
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
                    if args.plain_hitters:
                        env["BT_PLAIN_HITTERS"] = "1"
                    if args.rank_baseline:
                        env["BT_RANK_REFERENCE"] = url + "reference/"
                        env["BT_COMPARE_LEADERS"] = str(int(args.rank_baseline == "uncached"))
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
