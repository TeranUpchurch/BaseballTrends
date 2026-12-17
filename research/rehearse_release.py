"""Offline release rehearsal with two local snapshots and a disposable browser."""
import argparse
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

from build_public import ROOT, pages_export
from minor_lines import attach


def read(path):
    data = json.loads(path.read_text(encoding="utf8").split("=", 1)[1].strip().rstrip(";"))
    attach(data, path.resolve().parents[1] / "data")
    return data


def prepare(snapshot, folder):
    output = pages_export(snapshot)
    if any(Path(k).name != k or k.startswith(".") or k.endswith((".sqlite3", ".db")) for k in output):
        raise ValueError("Unexpected release path")
    folder.mkdir()
    for name, raw in output.items():
        (folder / name).write_bytes(raw)
    print(snapshot["refresh"]["asOf"], len(output), "files", flush=True)


def rehearse(old, new):
    with TemporaryDirectory(dir=ROOT / "data") as work:
        folder = Path(work)
        previous = read(old)
        first = previous["refresh"]["asOf"]
        prepare(previous, folder / "previous")
        del previous
        current = read(new)
        if current["refresh"]["asOf"] <= first:
            raise ValueError("Supply two snapshots in chronological order")
        for key, bad in [("transactionCoverage", {"asOf": first}), ("unreviewed", True)]:
            try:
                prepare({**current, key: bad}, folder / "invalid")
            except (ValueError, AssertionError):
                if (folder / "invalid").exists():
                    raise RuntimeError("Failed refresh left output")
            else:
                raise RuntimeError("Invalid release was accepted")
        prepare(current, folder / "candidate")
        subprocess.run(["node", str(ROOT / "research/check_rollback.cjs"), work], check=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("previous", type=Path)
    parser.add_argument("candidate", type=Path)
    args = parser.parse_args()
    rehearse(args.previous, args.candidate)
