"""B2 evidence rules for matched MLB acquisitions. Private, exploratory, no rankings."""
from collections import defaultdict
from hashlib import sha256
from statistics import mean
import json
import random

from acquisition_cohort import stratum
from trait_estimates import enrich, estimate

SOURCE = "cohort-v1-4dc0637298e5"
WIDTHS = ("original", "wide")
PRIORS = (0, 5, 10, 20, 40)
SHUFFLES = 499


def locked(folder, name):
    raw = (folder / (name + ".json")).read_bytes().replace(b"\r\n", b"\n")
    if not sha256(raw).hexdigest().startswith(name.split("-")[-1]):
        raise ValueError("Source digest mismatch: "+name)
    return json.loads(raw)


def write(folder, label, result):
    payload = json.dumps(result, sort_keys=True, allow_nan=False).encode()
    dest = folder / (label+"-"+sha256(payload).hexdigest()[:12]+".json")
    if not dest.exists():
        dest.write_bytes(payload)
    return dest.name


def load(folder):
    rows = [r for r in locked(folder, SOURCE)["rows"] if r["level"] == "MLB"]
    for year in range(2021, 2026):
        enrich(rows, year)
    profiles = {(r["year"], r["pid"]): r["traits"] for r in rows if r["market"] == "roster"}
    return [r for r in rows if r["market"] in ("signing", "trade") and r["origin"] is not None], profiles


def blocks(rows, width="original"):
    """Retain market, role, position and season even in the wider sensitivity check."""
    groups = defaultdict(list)
    for r in rows:
        key = stratum(r)
        if width == "wide":
            key = (*key[:-1], int(r["workload"] >= 300))
        groups[key].append(r)
    return list(groups.values())


def observations(groups, rng=None):
    # Shuffle the destination labels once per block across all correlated measurements.
    for group in groups:
        if len(group) < 4:
            continue
        clubs = [p["club"] for p in group]
        if rng is not None:
            rng.shuffle(clubs)
        by_trait = defaultdict(list)
        for p, club in zip(group, clubs):
            for trait, value in p["traits"].items():
                by_trait[trait].append((club, p["pid"], value))
        for trait, records in by_trait.items():
            if len(records) < 4:
                continue
            for club, pid, value in records:
                peers = {i: v for c, i, v in records if c != club and i != pid}
                if len(peers) >= 3:
                    yield (club, group[0]["market"], trait), dict(
                        pid=pid, year=group[0]["year"], value=value, reference=sum(peers.values())/len(peers))


def group_by_key(pairs):
    result = defaultdict(list)
    for key, row in pairs:
        result[key].append(row)
    return result


def distinct(rows):
    by_player = defaultdict(list)
    for r in rows:
        by_player[r["pid"]].append(r["value"]-r["reference"])
    return [sum(v)/len(v) for v in by_player.values()]


class History:
    """Rebuild affected matches when a repeat player was either a subject or a peer."""
    def __init__(self, rows, year, width="original"):
        self.groups = blocks([r for r in rows if r["year"] < year], width)
        self.by_player = defaultdict(set)
        self.cached = []
        for i, group in enumerate(self.groups):
            for p in group:
                self.by_player[p["pid"]].add(i)
            self.cached.append(list(observations([group])))
        self.base = group_by_key(p for group in self.cached for p in group)

    def excluding(self, pid):
        affected = self.by_player.get(pid)
        if not affected:
            return self.base
        clean = [[p for p in self.groups[i] if p["pid"] != pid] for i in sorted(affected)]
        out = group_by_key(p for i, group in enumerate(self.cached) if i not in affected for p in group)
        for key, value in observations(clean):
            out[key].append(value)
        return out


def forecast_error(rows, width):
    """Compare to a zero gap on the same validation cases for every prior strength."""
    pairs = list(observations(blocks(rows, width)))
    results = {}
    for year in range(2022, 2026):
        history = History(rows, year, width)
        cases = defaultdict(list)
        for key, p in pairs:
            if p["year"] == year:
                cases[p["pid"]].append((key, p["value"]-p["reference"]))
        loss = {str(k): [] for k in (*PRIORS, "zero")}
        for pid, items in cases.items():
            previous = history.excluding(pid)
            for key, actual in items:
                deltas = distinct(previous.get(key, []))
                for k in PRIORS:
                    prediction = sum(deltas)/(len(deltas)+k) if deltas else 0
                    loss[str(k)].append((actual-prediction)**2)
                loss["zero"].append(actual**2)
        results[year] = dict(n=len(loss["zero"]), mse={k: mean(v) for k,v in loss.items()})
    return results


def eligible(rows):
    return len({r["pid"] for r in rows}) >= 8 and len({r["year"] for r in rows}) >= 3


def statistic(deltas):
    # Common percentile scale. A fixed shrinkage penalty downweights sparse cells.
    return abs(sum(deltas))/(len(deltas)+10)


def screen(rows, repeats=SHUFFLES):
    groups = blocks(rows)
    evidence = group_by_key(observations(groups))
    wide = group_by_key(observations(blocks(rows, "wide")))
    rng = random.Random(20261215)
    maxima = []
    for _ in range(repeats):
        shuffled = group_by_key(observations(groups, rng))
        maxima.append(max((statistic(distinct(v)) for v in shuffled.values() if eligible(v)), default=0))
    output = []
    for (club, market, trait), records in sorted(evidence.items()):
        key = club, market, trait
        est = estimate(records)
        delta = distinct(records)
        alt = distinct(wide.get(key, []))
        status = "insufficient"
        if eligible(records):
            sign = 1 if est["gap"] > 0 else -1
            leave = [(sum(delta)-d)/(len(delta)-1) for d in delta]
            est["omit_player_range"] = [min(leave), max(leave)]
            est["wide_gap"] = mean(alt) if alt else None
            est["adjusted_p"] = (1+sum(m >= statistic(delta) for m in maxima))/(1+repeats)
            stable = (eligible(wide.get(key, [])) and sign*sum(alt) > 0 and
                      all(sign*v > 0 for v in leave + est["omit_year_range"]))
            status = ("unstable" if not stable else "unsupported" if est["adjusted_p"] > .05
                      else "passes_screen")
        output.append(dict(club=club, market=market, trait=trait, status=status, **est))
    return output


def build():
    from collections import Counter
    from intel_seasons import folder

    rows, _ = load(folder)
    estimates = screen(rows)
    print(Counter(r["status"] for r in estimates))
    errors = {width: forecast_error(rows, width) for width in WIDTHS}
    for width, periods in errors.items():
        for years in ((2022, 2023, 2024), (2025,)):
            n = sum(periods[y]["n"] for y in years)
            print(width, years, n, {k: round(sum(periods[y]["mse"][k]*periods[y]["n"] for y in years)/n, 3)
                                    for k in periods[2025]["mse"]})
    print(write(folder, "evidence-v2", dict(source=SOURCE, shuffles=SHUFFLES,
                                            estimates=estimates, validation=errors)))


if __name__ == "__main__":
    build()
