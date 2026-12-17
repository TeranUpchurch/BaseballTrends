"""Private signing ledger. Keep dated evidence, explicit review and projections separate."""

import argparse
import json
from hashlib import sha256
from pathlib import Path

from arrival_ledger import DIGEST, attach_usage, current, historical
from arrival_sources import CACHE, OPEN, ROOT
from opportunity import forecast
from transition_dataset import mlb
from transition_freeze import verified

BUNDLE = "opportunity-2027-v1.json"
COMMITMENT = "965d9598b2815b677ceb140e1a7a48a039dbbad4c1e1e33a5beb3b48490ef523"


def save_once(path, data):
    raw = json.dumps(data, sort_keys=True, allow_nan=False, ensure_ascii=False, indent=2).encode()
    if not path.exists():
        with path.open("xb") as f:
            f.write(raw)
    elif path.read_bytes() != raw:
        raise ValueError(f"Refusing to replace {path.name}")
    return sha256(raw).hexdigest()


def prepare(folder, sources, rows):
    profiles = verified(folder, DIGEST)
    attach_usage(profiles.values(), sources)
    train = [r for r in rows if not r["overlap"]]
    projections = {}
    for key, row in profiles.items():
        if row["overlap"]:
            continue
        projections[key] = {}
        for label in ("minor", "unmarked"):
            row["signing"] = {"minor": label == "minor"}
            projections[key][label] = forecast(train, row)
    return save_once(
        folder / BUNDLE, {"training": len(train), "rates": DIGEST, "cases": projections}
    )


def in_window(day):
    return "2026-10-01" <= day <= OPEN[2027].isoformat()


def expected_ledger(stage, folder):
    day = json.loads((stage / "completed.json").read_bytes())["asOf"]
    if not in_window(day):
        return None
    bundle = (folder / BUNDLE).read_bytes()
    if sha256(bundle).hexdigest() != COMMITMENT:
        raise ValueError("Forecast bundle differs from registered archive")
    cases = json.loads(bundle)["cases"]
    entries, rejected = current(stage, folder)
    if any(e["date"] > day for e in entries.values()):
        raise ValueError("Signing after snapshot")
    for key, e in entries.items():
        e["overlap"] = key not in cases
        e["scenario"] = "minor" if e["minor"] else "unmarked"
    data = {
        "day": day,
        "bundle": sha256(bundle).hexdigest(),
        "entries": entries,
        "rejected": rejected,
    }
    out = folder / "ledger"
    tag = sha256(json.dumps(data, sort_keys=True).encode()).hexdigest()[:16]
    return out / f"{day}-{tag}.json", data


def capture(stage, folder):
    expected = expected_ledger(stage, folder)
    if not expected:
        return None
    path, data = expected
    path.parent.mkdir(exist_ok=True)
    save_once(path, data)
    return path


def checked(path):
    data = json.loads(path.read_bytes())
    folder = path.parent.parent
    if (
        data["bundle"] != COMMITMENT
        or sha256((folder / BUNDLE).read_bytes()).hexdigest() != data["bundle"]
    ):
        raise ValueError("Bundle changed")
    tag = sha256(json.dumps(data, sort_keys=True).encode()).hexdigest()[:16]
    if path.stem != data["day"] + "-" + tag:
        raise ValueError("Evidence changed")
    return data


def review(path, ids):
    data = checked(path)
    selected = {k: r for k, r in data["entries"].items() if r["event"] in ids}
    if set(ids) != {r["event"] for r in selected.values()}:
        raise ValueError("Unknown event")
    token = sha256(json.dumps(sorted(ids)).encode()).hexdigest()[:12]
    return save_once(path.with_suffix(f".{token}.reviewed.json"), selected)


def audit(path):
    data = checked(path)
    approved = {}
    # Date hashes have no chronological order. Prefer the current version on a same-day retry.
    for history in sorted(
        path.parent.glob("*.reviewed.json"),
        key=lambda h: (h.name[:10], h.name.startswith(path.stem + "."), h.name),
    ):
        if history.name[:10] > data["day"]:
            continue
        evidence = checked(history.with_name(history.name.split(".")[0] + ".json"))
        for key, e in json.loads(history.read_bytes()).items():
            if e != evidence["entries"].get(key):
                raise ValueError("Review disagrees with evidence")
            approved[key] = e
    fresh = data["entries"]
    pending = [key for key, e in fresh.items() if approved.get(key) != e]
    missing = sorted(approved.keys() - fresh.keys())
    return pending, missing


def report(path):
    data = checked(path)
    folder = path.parent.parent
    cases = json.loads((folder / BUNDLE).read_bytes())["cases"]
    pending, missing = audit(path)
    verified_entries = {}
    print(
        data["day"],
        "pending",
        len(pending),
        "previously reviewed now absent",
        missing,
        "rejections",
        data["rejected"],
    )
    for key, e in data["entries"].items():
        print(e["event"], e["date"], e["description"], e["source"])
        if key in pending:
            print("Awaiting review")
            continue
        verified_entries[key] = e
        if e["overlap"]:
            print("Prior MLB overlap, excluded")
            continue
        p = cases[key][e["scenario"]]["full"]
        unit = "PA" if key.endswith(":bat") else "BF"
        print(f"  {p['volume']:.0f} {unit} | appearance {p['play']:.1%} | 100+ {p['qualify']:.1%}")
        if unit == "BF":
            print(
                f"  rotation {p['starter']:.1%} | relief {p['play'] - p['starter']:.1%} | no MLB {1 - p['play']:.1%}"
            )
    if not pending and not missing and not data["rejected"]:
        save_once(path.with_suffix(".entrants.json"), verified_entries)


def daily(stage, folder):
    if not (folder / BUNDLE).is_file():
        day = json.loads((stage / "completed.json").read_bytes())["asOf"]
        if in_window(day):
            import sys
            print("WARNING: International arrival tracking inactive. Verify private inputs with "
                  "research/stage_arrivals.py before installing.", file=sys.stderr)
        return
    path = capture(stage, folder)
    if path:
        pending, missing = audit(path)
        print(
            "International review",
            path.name,
            "pending",
            len(pending),
            "removed",
            len(missing),
            "unresolved",
            sum(checked(path)["rejected"].values()),
        )


def grade(path):
    """Use completed regular season totals and the exact archived scenarios."""
    from opportunity import losses, metrics

    data = checked(path)
    pending, missing = audit(path)
    if data["day"] != OPEN[2027].isoformat() or pending or missing or data["rejected"]:
        raise ValueError("Require reviewed opening-day ledger")
    folder = path.parent.parent
    cases = json.loads((folder / BUNDLE).read_bytes())["cases"]
    profiles = verified(folder, DIGEST)
    for side in ("hitting", "pitching"):
        name = f"2026-{side}.json"
        if (
            sha256((folder / name).read_bytes()).hexdigest()
            != json.loads((folder / "international-2027-v1.json").read_bytes())["inputs"][name]
        ):
            raise ValueError("Source-year overlap data changed")
    outcomes = {(y, p): mlb(folder, y, p) for y in (2026, 2027) for p in (False, True)}
    test = []
    for key, e in data["entries"].items():
        pitch = key.endswith(":pit")
        pid = e["mlbam"]
        if e["overlap"] or pid in outcomes[2026, pitch]:
            continue
        row = {**profiles[key], "mlbam": pid, "target": outcomes[2027, pitch].get(pid)}
        row["errors"] = {m: losses(row, v) for m, v in cases[key][e["scenario"]].items()}
        test.append(row)
    print(json.dumps(metrics(test, True), indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="action", required=True)
    sub.add_parser("history").add_argument("--download-bios", action="store_true")
    sub.add_parser("prepare").add_argument("sources", type=Path)
    sub.add_parser("capture").add_argument("stage", type=Path)
    sub.add_parser("report").add_argument("path", type=Path)
    sub.add_parser("grade").add_argument("path", type=Path)
    audit_parser = sub.add_parser("review")
    audit_parser.add_argument("path", type=Path)
    audit_parser.add_argument("events", type=int, nargs="+")
    args = parser.parse_args()
    if args.action == "history":
        lines = historical(args.download_bios)
        (CACHE / "arrival-lines.json").write_text(json.dumps(lines), encoding="utf8")
    elif args.action == "prepare":
        print(prepare(ROOT, args.sources, json.loads((CACHE / "arrival-lines.json").read_bytes())))
    elif args.action == "capture":
        print(capture(args.stage, ROOT))
    elif args.action == "grade":
        grade(args.path)
    elif args.action == "review":
        print(review(args.path, args.events))
    else:
        report(args.path)
