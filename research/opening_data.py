"""Dated workload inputs, independent team-level validation labels and roster openings."""
from collections import Counter, defaultdict
from dataclasses import dataclass
from functools import lru_cache
import json
import math

from collect_playing_time import CACHE, LEVELS

# Regular half-season usage units, in PA or BF. No conversion between the two.
FULL = {"SP": 325, "RP": 125, "P": 200}
SLOTS = {"OF": 3, "SP": 5, "RP": 8, "P": 13}


def position(name):
    return {"LF": "OF", "RF": "OF", "CF": "OF", "Starter": "SP", "Reliever": "RP"}.get(name, name)


def groups(path, both=True):
    obj = json.loads(path.read_bytes())["stats"]
    if both and {g["group"]["displayName"] for g in obj} != {"hitting", "pitching"}:
        raise ValueError(f"Incomplete sides in {path.name}")
    for g in obj:
        if not g["splits"] or g["totalSplits"] != len(g["splits"]):
            raise ValueError(f"Partial season in {path.name}")
        yield g["group"]["displayName"] == "pitching", g["splits"]


def opportunities(stats, pitch):
    return stats.get("battersFaced" if pitch else "plateAppearances") or 0


def labels(year, winter, clubs):
    """Only read post-cutoff statistics as labels, from separately team-filtered requests."""
    result = Counter()
    mismatches = 0
    period = f"spring-{year+1}" if winter else f"late-{year}"
    for c in clubs:
        for pitch, rows in groups(CACHE/f"{period}-{c}.json"):
            total = 0
            for row in rows:
                if int(row["season"]) != year+(1 if winter else 0):
                    raise ValueError("Wrong validation year")
                if row["team"]["id"] != c or row["sport"]["id"] != 1:
                    mismatches += 1
                    continue
                n = opportunities(row["stat"], pitch)
                result[c, row["player"]["id"], pitch] += n
                total += n
            if not 2000 < total < 4300:
                raise ValueError(f"Review team total {period}, {c}, {total}")
    return result, mismatches


@dataclass(frozen=True)
class Line:
    n: int = 0
    quality: float = 0.
    starter: bool = False
    level: int = 0
    multi: bool = False


@lru_cache(None)
def lines(year, winter, minor):
    from collect_lab import CACHE as lab
    from intel_seasons import folder

    best = {}
    for level in LEVELS if minor else [1]:
        if winter:
            base = folder if minor else folder.parent
            stem = f"{year}-{level}" if minor else str(year)
            files = [base/f"{stem}-{side}.json" for side in ("hitting", "pitching")]
        elif minor:
            files = [CACHE/f"mid-{year}-{level}.json"]
        else:
            files = [lab/f"mid-{year}-{side}.json" for side in ("hitting", "pitching")]
        for path in files:
            for pitch, rows in groups(path, len(files) == 1):
                for row in rows:
                    if int(row["season"]) != year:
                        raise ValueError(f"Wrong input season in {path.name}")
                    if row["sport"]["id"] != level:
                        continue
                    s = row["stat"]
                    n = opportunities(s, pitch)
                    pid = row["player"]["id"]
                    if not n or n <= best.get((pid, pitch), Line()).n:
                        continue
                    starter = pitch and 2*s["gamesStarted"] >= s["gamesPitched"]
                    raw = ((s["strikeOuts"]-s["baseOnBalls"])/n-.14 if pitch else
                           (s["totalBases"]+s["baseOnBalls"])/n-.5)
                    quality = min(2, max(-2, raw/.12))*n/(n+80)
                    best[pid, pitch] = Line(n, quality, starter, level, row.get("numTeams", 1)>1)
    return best


@dataclass(frozen=True)
class Profile:
    club: int
    pid: int
    pos: str
    mlb: Line
    minor: Line
    scale: float
    status: str
    service: float | None
    fixed: int
    salary: float | None
    previous: int

    @property
    def pitch(self):
        return self.pos in FULL

    @property
    def unit(self):
        return FULL.get(self.pos, 300)

    @property
    def usage(self):
        return min(1.5, self.mlb.n*self.scale/self.unit)

    def features(self):
        control = self.service
        return [1, int(self.pitch), int(self.pos == "SP"), int(self.pos == "C"),
                self.usage, self.usage**2, self.mlb.quality, int(self.mlb.multi),
                int(self.status == "A"), int(self.status == "RM"), int(self.status.startswith("D")),
                min(self.previous/(2*self.unit), 1.5), self.minor.n*self.scale/self.unit,
                int(self.minor.level == 11), self.minor.quality, int(self.mlb.n == 0),
                int(control is None), min((control or 0)/6, 2), int(control is not None and control >= 5),
                min(self.fixed, 3), math.log1p(max(0, self.salary or 0))/3, int(self.salary is None)]


def roster(year, winter, clubs, season):
    from collect_lab import CACHE as lab
    major, minor = (lines(year, winter, m) for m in (False, True))
    prior = lines(year-1, True, False) if year > 2021 else {}
    profiles, ambiguous = {}, set()
    for c in clubs:
        path = lab/f"{'oct' if winter else 'july'}-{year}-{c}.json"
        for row in json.loads(path.read_bytes())["roster"]:
            pid = row["person"]["id"]
            if pid in profiles:
                ambiguous.add(pid)
            pos = position(row["position"]["abbreviation"])
            if pos == "TWP":
                pos = "P" if major.get((pid, True), Line()).n > major.get((pid, False), Line()).n else "DH"
            arm = pos == "P"
            mlb, low, last = (pool.get((pid, arm), Line()) for pool in (major, minor, prior))
            if arm:
                role = next((r for r in (mlb, low, last) if r.n), None)
                if role:
                    pos = "SP" if role.starter else "RP"
            # No year-end contract or seasonal profile data are admitted to July.
            pay = season["pay"][c].get(pid, {}) if winter else {}
            days = pay.get("service")
            profiles[pid] = Profile(c, pid, pos, mlb, low, .5 if winter else 1,
                row["status"]["code"], days/172 if days is not None else None,
                len(pay.get("fixed", [])), pay.get("annual"), last.n)
    return {pid: p for pid, p in profiles.items() if pid not in ambiguous}


def workloads(profiles, actual):
    return [actual[p.club, p.pid, p.pitch]/p.unit for p in profiles.values()]


def predict(train, profiles):
    """Ridge regression with a free intercept and a modest penalty on scaled inputs."""
    import numpy as np
    x, y = zip(*train)
    x = np.array(x)
    reg = np.eye(x.shape[1])*8
    reg[0, 0] = 0
    beta = np.linalg.solve(x.T@x+reg, x.T@np.array(y))
    estimate = np.array([p.features() for p in profiles.values()])@beta
    return dict(zip(profiles, np.clip(estimate, 0., 1.5).tolist())), beta.tolist()


def ledger(profiles, amounts, changes=(), cutoff="", exclude=None, mode="transfer", additions=None):
    """Reassign existing projected workloads strictly before a signing decision."""
    teams = {}
    for day, _, pid, kind, club, _ in changes:
        if day >= cutoff:
            break
        if kind in ("Signed as Free Agent", "Trade", "Claimed Off Waivers"):
            teams[pid] = 0 if mode == "departures" else club
        elif kind in ("Released", "Retired", "Declared Free Agency"):
            teams[pid] = 0
    usage = Counter()
    for pid, p in profiles.items():
        if pid == exclude:
            continue
        club = teams.get(pid, p.club)
        if club:
            usage[club, p.pos] += (max(p.usage, amounts[pid])
                                   if mode == "restored" and pid in teams else amounts[pid])
    if additions:
        for pid, club in teams.items():
            if club and pid != exclude and pid not in profiles and pid in additions:
                p = additions[pid]
                pos = position(p["pos"])
                usage[club, pos] += min(1.5, p["n"]/(2*FULL.get(pos, 300)))
    return usage


def room(usage, c, pos):
    if pos == "P":
        load = sum(usage[c, k] for k in FULL)
    else:
        load = usage[c, pos]
    return 1-load/SLOTS.get(pos, 1)


def opportunity(usage, clubs, pos):
    """Center within each choice set. Preserve the ordering of crowded clubs."""
    values = [room(usage, c, pos) for c in clubs]
    avg = sum(values)/len(values)
    scale = max(.1, math.sqrt(sum((x-avg)**2 for x in values)/len(values)))
    return [max(-3, min(3, (x-avg)/scale)) for x in values]
