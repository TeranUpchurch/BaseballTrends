"""Check or initialize private arrival tracking from the reviewed December baseline."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
from tempfile import TemporaryDirectory

from track_arrivals import BUNDLE, COMMITMENT, DIGEST, ROOT, audit, capture, checked
from transition_freeze import FILE

BASE = "2026-12-16-a8a87483da12a4c8"
REVIEW = "93207118cc98ee4bc94688219914351a930d1502b255e755cc69975cb9c0480c"
LEDGER = "4101dee7338b18658543ee4a0e9d1f31b437c508bceabd4b250954d89c981555"


def read_verified(source, name, expected):
    raw = (source / name).read_bytes()
    if sha256(raw).hexdigest() != expected:
        raise ValueError(f"Unexpected checksum for {name}")
    return raw


def baseline(source):
    """Allowlist the original inputs. Later signings and reviews stay with their owner."""
    files = {FILE: read_verified(source, FILE, DIGEST)}
    rates = json.loads(files[FILE])
    for side in ("hitting", "pitching"):
        name = f"2026-{side}.json"
        files[name] = read_verified(source, name, rates["inputs"][name])
    for suffix, digest in ((".json", LEDGER), (".reviewed.json", REVIEW)):
        name = f"ledger/{BASE}{suffix}"
        files[name] = read_verified(source, name, digest)
    # Activate last so an interrupted transfer never starts an incomplete first capture.
    files[BUNDLE] = read_verified(source, BUNDLE, COMMITMENT)
    forecast = json.loads(files[BUNDLE])
    expected = {key for key, p in rates["rows"].items() if not p["overlap"]}
    if forecast["rates"] != DIGEST or forecast["cases"].keys() != expected:
        raise ValueError("Inconsistent opportunity cohort")
    return files


def stage(files, target, install=False):
    """Check all conflicts before creating files. Never replace an existing record."""
    missing = []
    for name, raw in files.items():
        path = target / name
        if not path.resolve().is_relative_to(target.resolve()):
            raise ValueError("Unexpected staging path")
        if not path.exists():
            missing.append(name)
        elif path.read_bytes() != raw:
            raise ValueError(f"Existing {name} differs. Preserve both copies for review.")
    if install:
        for name in missing:
            path = target / name
            path.parent.mkdir(parents=True, exist_ok=True)
            with path.open("xb") as out:
                out.write(files[name])
    return missing


def rehearse(files, refreshes):
    """Recreate independent daily captures twice without approving any new evidence."""
    with TemporaryDirectory() as tmp:
        folder = Path(tmp)
        stage(files, folder, install=True)
        if stage(files, folder) or audit(folder/"ledger"/f"{BASE}.json") != ([], []):
            raise ValueError("Reviewed baseline did not round-trip")
        for path in refreshes:
            result = capture(path, folder)
            if not result or capture(path, folder) != result:
                raise ValueError(f"Missing or non-repeatable capture for {path.name}")
            row = checked(result)
            pending, missing = audit(result)
            print(row["day"], "tracked", len(row["entries"]), "pending", len(pending),
                  "removed", len(missing), "unresolved", sum(row["rejected"].values()))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="Trusted private transition-study folder")
    parser.add_argument("--refresh", action="append", type=Path, default=[])
    parser.add_argument("--install", action="store_true", help="Initialize this checkout's ignored study folder")
    args = parser.parse_args()
    files = baseline(args.source)
    rehearse(files, args.refresh)
    missing = stage(files, ROOT, args.install)
    print("Verified", len(files), "baseline files.", len(missing),
          "added" if args.install else "missing in this checkout (dry run)")


if __name__ == "__main__":
    main()
