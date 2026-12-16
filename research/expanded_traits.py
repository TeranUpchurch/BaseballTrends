"""Recheck the B2 trade signal after restoring players outside the old workload filter."""
from collections import Counter

from intel_seasons import folder, read
from opening_data import lines
from preference_replay import alignment
from trait_estimates import enrich
from trait_validation import History, load


def expanded_profiles(original):
    """Admit valid season measurements without fabricating rates for missing metrics."""
    result = dict(original)
    for year in range(2021, 2026):
        tracking = read(year)["traits"]
        season = lines(year, True, False)
        rows = []
        for pid in sorted({pid for pid, _ in season}):
            if (year, pid) in original:
                continue
            pitched, hit = season.get((pid, True)), season.get((pid, False))
            role = "Pitcher" if pitched and (not hit or pitched.n > hit.n) else "Hitter"
            rows.append(dict(year=year, pid=pid, role=role, traits={k:v for k,v in tracking.get(pid, {}).items() if 0 <= v <= 100}))
        enrich(rows, year)
        result.update({(year, r["pid"]): r["traits"] for r in rows if r["traits"]})
    return result


class TradeTraits:
    def __init__(self):
        evidence, self.original = load(folder)
        self.evidence = [r for r in evidence if r["market"] == "trade"]
        self.extra = expanded_profiles(self.original)
        self.histories = {}
        self.counts = {}

    def signals(self, market, year, pid, clubs):
        if year not in self.histories:
            self.histories[year] = History(self.evidence, year)
        season = year - int(market == "deadline")
        counts = self.counts.setdefault(market, Counter())
        original = self.original.get((season, pid))
        latest = self.extra.get((season, pid))
        traits = latest or self.extra.get((season-1, pid))
        counts["original" if original else "added" if latest else "prior" if traits else "missing"] += 1
        signals = {}
        for label, values in (("original_traits", original), ("expanded_traits", traits)):
            scores = alignment(self.histories[year], pid, values, clubs, "trade", 10)
            counts[label] += int(max(scores) != min(scores))
            signals[label] = scores
        return signals
