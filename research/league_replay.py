"""Descriptive, offline check of prior NPB/KBO ranks against observed MLB ranks."""
import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path
from statistics import mean

from international import compile_players


def summary(transitions):
    # Exclude ambiguous destinations rather than voting twice.
    counts = Counter(target["id"] for _, target in transitions)
    groups = defaultdict(list)
    for old, new in transitions:
        if counts[new["id"]] == 1:
            groups[old["level"], old["role"]].append((old["ranks"], new["ranks"]))
    result = {}
    for (league, role), rows in sorted(groups.items()):
        def error(baseline):
            return [round(mean(abs((50 if baseline else a[i]) - b[i]) for a,b in rows), 2)
                    for i in range(3)]
        result[league+" "+role] = dict(players=len(rows), carry=error(False), midpoint=error(True))
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="Local current.js")
    parser.add_argument("stage", type=Path, help="Corresponding dated refresh folder")
    args = parser.parse_args()
    data = json.loads(args.source.read_text(encoding="utf8").split("=", 1)[1].strip().rstrip(";"))
    day = data["dates"][-1]
    if not args.stage.name.startswith(day+"-"):
        parser.error("Refresh folder must match the preview date")
    transitions = []
    compile_players(args.stage, data, day, transitions=transitions)
    print(day, "Mean absolute percentile errors in BB%, K%, ISO (hitters) or HR rate (pitchers)")
    print(json.dumps(summary(transitions), indent=2))
