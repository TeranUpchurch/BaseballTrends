"""B4. Test persistence without reusing players across windows or splitting deals."""
from collections import Counter, defaultdict
from pathlib import Path
from statistics import mean

from trace_trait import REFERENCE, verify
from trait_validation import blocks, distinct, eligible, group_by_key, load, locked, observations


def matched(rows):
    return group_by_key(observations(blocks(rows)))


def adjacent(rows, split):
    """Two consecutive pairs of winters. Give repeat players to the later window only."""
    later = [r for r in rows if split <= r["year"] < split+2]
    seen = {r["pid"] for r in later}
    earlier = [r for r in rows if split-2 <= r["year"] < split and r["pid"] not in seen]
    first, second = matched(earlier), matched(later)
    result = {}
    for key in first.keys() & second.keys():
        a, b = first[key], second[key]
        if min(len({p["year"] for p in events}) for events in (a,b)) < 2:
            continue
        x, y = distinct(a), distinct(b)
        result[key] = min(len(x),len(y)), mean(x), mean(y)
    return result


def omit_deals(rows, baseline):
    """Rebuild each affected peer stratum, including clubs on the opposite side of a trade."""
    groups = blocks(rows)
    cache = [list(observations([group])) for group in groups]
    affected = defaultdict(set)
    for index, group in enumerate(groups):
        for p in group:
            affected[p["date"],p["event"]].add(index)
    gaps = {k:mean(distinct(v)) for k,v in baseline.items() if eligible(v)}
    unstable, sparse = set(), set()
    for event, indices in affected.items():
        keys = {k for i in indices for k,_ in cache[i] if k in gaps}
        if not keys:
            continue
        reduced = [[p for p in groups[i] if (p["date"],p["event"]) != event] for i in sorted(indices)]
        changed = group_by_key((k,v) for k,v in observations(reduced) if k in keys)
        for i, records in enumerate(cache):
            if i not in indices:
                for key, row in records:
                    if key in keys:
                        changed[key].append(row)
        for key in keys:
            remaining = changed[key]
            if not eligible(remaining):
                sparse.add(key)
            if not remaining or mean(distinct(remaining))*gaps[key] <= 0:
                unstable.add(key)
    return len(affected), unstable, sparse


def main():
    folder = Path(__file__).resolve().parents[1]/"data/backtest/history"
    rows, _ = load(folder)
    groups = matched(rows)
    estimates = verify(groups, locked(folder, REFERENCE))
    total, unstable, sparse = omit_deals(rows, groups)
    print(len(rows), "moves", total, "events")
    print("Eligible, sign reversal, loses coverage, loses either",
          sum(eligible(r) for r in groups.values()), len(unstable), len(sparse), len(unstable | sparse))
    print("Status of affected estimates", Counter(estimates[k]["status"] for k in unstable | sparse))
    for split in (2023,2024):
        results = adjacent(rows, split)
        for minimum in (2,4,8):
            pairs = [r for r in results.values() if r[0]>=minimum]
            same = sum(x*y>0 for _,x,y in pairs)
            print(split, minimum, len(pairs), same)
        for club, trait in [(111,"fastball_extension"), (110,"angle")]:
            for market in ("signing","trade"):
                key = club, market, trait
                print(key, results.get(key), "full:", estimates.get(key,{}).get("status","missing"),
                      "unstable:", key in unstable, "sparse:", key in sparse)


if __name__ == "__main__":
    main()
