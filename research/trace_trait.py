"""Rebuild every screened acquisition estimate and trace one to its eligible movers."""
import argparse
from collections import Counter, defaultdict
from pathlib import Path
from statistics import mean

from trait_estimates import estimate
from trait_validation import blocks, group_by_key, load, locked, observations, SOURCE

REFERENCE = "evidence-v2-494f1ed9a2a2"


def verify(groups, reference):
    selected = {(r["club"], r["market"], r["trait"]): r for r in reference["estimates"]}
    if reference["source"] != SOURCE or groups.keys() != selected.keys() or len(selected) != len(reference["estimates"]):
        raise ValueError("Evidence population differs from the reviewed study")
    for key, events in groups.items():
        row = estimate(events)
        if any(selected[key][k] != row[k] for k in row):
            raise ValueError(f"Evidence mismatch for {key}")
    return selected


def trace(records):
    """Give each player one vote even if the same club acquired him twice."""
    players = defaultdict(list)
    for item in records:
        players[item["pid"]].append(item)
    for pid, events in sorted(players.items()):
        yield pid, sorted({r["year"] for r in events}), mean(r["value"] for r in events), mean(r["reference"] for r in events)


def main(club, market, trait):
    folder = Path(__file__).resolve().parents[1]/"data/backtest/history"
    rows, _ = load(folder)
    groups = group_by_key(observations(blocks(rows)))
    results = verify(groups, locked(folder, REFERENCE))
    print("Reproduced", len(results), "estimates across", len({k[0] for k in results}), "clubs")
    print(Counter(row["status"] for row in results.values()))
    key = club, market, trait
    if key not in results:
        raise SystemExit("No matching observations. Check the club, market and trait.")
    print(*key, results[key]["status"])
    print("MLB ID | season(s) | player percentile | reference")
    for pid, years, value, reference in trace(groups[key]):
        print(pid, ",".join(map(str, years)), f"{value:.3f}", f"{reference:.3f}", sep=" | ")
    result = results[key]
    for name in ("n", "observed", "reference", "gap", "shrunk", "adjusted_p"):
        if name in result:
            print(name, round(result[name], 4))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--club", type=int, required=True)
    parser.add_argument("--market", choices=["trade", "signing"], required=True)
    parser.add_argument("--trait", required=True)
    main(**vars(parser.parse_args()))
