"""Run locally against the same locked cases as the C2 ranking replay."""
from datetime import date, timedelta
from hashlib import sha256
import json

import numpy as np

from intel_seasons import folder, read as season
from interest import interested, review, shift, shortlist
from ranking_inputs import read
from trait_validation import write

INPUT = "ranking-inputs-cbb5edd37e6e.npz"


def trade_dates(year):
    from destinations import timeline
    from landing import folder as cache

    dates = {}
    for day in (1, 29):
        start = date(year, 7, day)
        path = cache.parent / f"transactions-{start}-{start + timedelta(days=27)}.json"
        for stamp, event, pid, kind, *_ in timeline(json.loads(path.read_bytes())["transactions"], year):
            if kind == "Trade":
                dates[event, pid] = stamp
    return dates


def cases(table, data, winter, july="07-01"):
    for year in sorted(map(int, set(table["years"]))):
        rows = np.flatnonzero(table["years"] == year)
        start = f"{year}-11-01" if winter else f"{year}-06-01"
        cutoff = f"{year}-11-25" if winter else f"{year}-{july}"
        if winter:
            s = season(year)
            keep = shortlist({int(p): s["people"][int(p)]["price"] for p in table["ids"][rows]})
        else:
            dates = trade_dates(year)
        for i in rows:
            pid = int(table["ids"][i])
            if winter:
                if pid not in keep:
                    continue
                moved = min(day for day, _, p, kind, *_ in s["events"]
                            if p == pid and kind == "Signed as Free Agent" and day >= start)
            else:
                moved = dates[table["events"][i], pid]
            links = interested(data, pid, start, cutoff, moved)
            if links is not None:
                yield year, table["base"][i], table["clubs"][i], table["home"][i], table["y"][i], links


def score(rows, factor):
    ranks, losses = [], []
    for _, base, clubs, home, y, links in rows:
        logits = shift(base, clubs, home, links, factor)
        ranks.append(1 + int(np.sum(logits > logits[y])))
        losses.append(np.logaddexp.reduce(logits) - logits[y])
    return dict(first=ranks.count(1), five=sum(r <= 5 for r in ranks),
                rank=round(float(np.mean(ranks)), 3), loss=round(float(np.mean(losses)), 5))


def compare(rows):
    return dict(n=len(rows), covered=sum(bool(r[-1]) for r in rows),
                named=sum(r[2][r[4]] in r[-1] for r in rows),
                scores={str(f): score(rows, f) for f in (1, 1.5, 2, 4)})


def main():
    raw = (folder / "interest-review.json").read_bytes()
    data = review(json.loads(raw))
    tables = dict(read(INPUT))
    winter = list(cases(tables["full/combined"], data, True))
    deadline = list(cases(tables["deadline/pressure"], data, False))
    late = [r for r in cases(tables["deadline/pressure"], data, False, "07-19") if r[-1]]
    print("July 19 linked only", compare(late) if late else None)
    result = dict(july19_linked=compare(late) if late else None, inputs=INPUT, review=sha256(raw).hexdigest(), winter=compare(winter),
                  deadline=compare(deadline), years={str(y): compare([r for r in winter if r[0] == y])
                                                     for y in sorted({r[0] for r in winter})})
    print(write(folder, "interest-v1", result))
    print(result["winter"], result["deadline"])
    for y, row in result["years"].items():
        print(y, row["n"], row["covered"], row["scores"]["1"], row["scores"]["2"])


if __name__ == "__main__":
    main()
