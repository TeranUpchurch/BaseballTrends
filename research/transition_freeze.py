"""One-time private 2027 forecasts and read-only scoring for verified entrants."""

import argparse
import json
import math
from collections import Counter
from hashlib import sha256
from pathlib import Path

from transition_dataset import features, foreign, identify, mlb, registry
from transition_replay import METHODS, fit, hitting, measures, project
from transition_sources import ROOT

YEAR = 2027
FILE = "international-2027-v1.json"


def build(folder, sources):
    raw = (folder / "cohort.json").read_bytes()
    cohort = json.loads(raw)
    hashes = dict(cohort["inputs"])
    for name, digest in hashes.items():
        if sha256((folder / name).read_bytes()).hexdigest() != digest:
            raise ValueError(f"Changed training input {name}")
    fg, people, _ = registry(folder)
    prior = [
        r
        for r in cohort["rows"]
        if r["target"] and r["year"] < YEAR and not r["overlap"] and r["target"]["n"] >= 100
    ]
    history = {(y, p): mlb(folder, y, p) for y in range(YEAR - 4, YEAR) for p in (False, True)}
    results = {}
    for pitch, side in ((False, "bat"), (True, "pit")):
        train = [r for r in prior if hitting(r) != pitch]
        model = fit(train, not pitch)
        for league in ("npb", "kbo"):
            path = sources / f"{league}-2026-{side}.html"
            hashes[path.name] = sha256(path.read_bytes()).hexdigest()
            for source in foreign(path, YEAR - 1, pitch):
                # A future MLB roster cannot supply names or prior-history keys.
                pid, method = identify(source, YEAR - 1, {}, fg, people)
                row = {
                    "source": source,
                    "year": YEAR,
                    "mlbam": pid,
                    "league": league,
                    "method": method,
                }
                features(row, history, pitch)
                key = f"{league}:{source['id']}:{side}"
                results[key] = {**row, "train": len(train), "predicted": project(row, model)}
    return {
        "version": 1,
        "year": YEAR,
        "cohort": sha256(raw).hexdigest(),
        "inputs": hashes,
        "rows": results,
    }


def freeze(folder, data):
    if not data["rows"]:
        raise ValueError("No forecasts")
    for r in data["rows"].values():
        pred = r["predicted"]
        if set(pred) != set(METHODS) or any(
            len(v) != 3 or not all(map(math.isfinite, v)) for v in pred.values()
        ):
            raise ValueError("Invalid projection")
    raw = json.dumps(data, sort_keys=True, allow_nan=False, separators=(",", ":")).encode()
    with (folder / FILE).open("xb") as out:
        out.write(raw)
    return sha256(raw).hexdigest()


def verified(folder, digest):
    raw = (folder / FILE).read_bytes()
    if sha256(raw).hexdigest() != digest:
        raise ValueError("Forecast checksum mismatch")
    return json.loads(raw)["rows"]


def score(rows, entrants, outcomes, overlap):
    """Only a documented signing or acquisition can put a player in the denominator."""
    seen, eligible = set(), []
    status = Counter()
    for key, evidence in entrants.items():
        pid = evidence["mlbam"]
        if type(pid) is not int or pid <= 0 or not evidence["source"].startswith("https://"):
            raise ValueError("Require a verified player ID and source")
        row = rows[key]
        pitch = not hitting(row)
        if (pid, pitch) in seen or row["mlbam"] not in (pid, None):
            raise ValueError("Duplicate or conflicting player")
        seen.add((pid, pitch))
        if row["overlap"] or pid in overlap[pitch]:
            status["overlap"] += 1
            continue
        line = outcomes[pitch].get(pid)
        if not line:
            status["zero"] += 1
        elif line["n"] < 100:
            status["short"] += 1
        else:
            status["qualified"] += 1
            eligible.append(
                {
                    "id": pid,
                    "hitter": not pitch,
                    "predicted": row["predicted"],
                    "actual": line["values"],
                    "switch": row["source"]["role"] != line["role"],
                }
            )
    return {
        "documented": len(entrants),
        "status": status,
        "role_changes": sum(r["switch"] for r in eligible),
        "rates": measures(eligible, True),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--folder", type=Path, default=ROOT)
    commands = parser.add_subparsers(dest="action", required=True)
    commands.add_parser("freeze").add_argument("sources", type=Path)
    audit = commands.add_parser("verify")
    audit.add_argument("digest")
    grade = commands.add_parser("score")
    grade.add_argument("digest")
    grade.add_argument("entrants", type=Path)
    args = parser.parse_args()
    if args.action == "freeze":
        data = build(args.folder, args.sources)
        print(len(data["rows"]), freeze(args.folder, data))
    elif args.action == "verify":
        print(len(verified(args.folder, args.digest)), "verified forecasts")
    else:
        frozen = verified(args.folder, args.digest)
        outcomes = {p: mlb(args.folder, YEAR, p) for p in (False, True)}
        overlap = {p: mlb(args.folder, YEAR - 1, p) for p in (False, True)}
        print(
            json.dumps(
                score(frozen, json.loads(args.entrants.read_bytes()), outcomes, overlap), indent=2
            )
        )
