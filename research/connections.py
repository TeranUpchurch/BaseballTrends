"""Offline C2 test of former clubs, roster overlap and repeated acquisitions."""
from collections import Counter, defaultdict
from dataclasses import dataclass
from hashlib import sha256
import json
import math
from functools import lru_cache

from collect_connections import ROOT, jobs


def memberships():
    clubs, years = defaultdict(set), defaultdict(set)
    hashes, counts = {}, Counter()
    for name, _ in jobs():
        kind, season, team = name[:-5].split("-")
        year, club = int(season), int(team)
        raw = (ROOT/name).read_bytes()
        hashes[name] = sha256(raw).hexdigest()
        data = json.loads(raw)
        ids = {r["person"]["id"] for r in data["roster"]}
        if (data["teamId"] != club or data["rosterType"] != kind or
                len(ids) < (25 if kind=="fullSeason" else 100) or not all(ids)):
            raise ValueError("Review roster "+name)
        counts[kind+"_duplicates"] += len(data["roster"])-len(ids)
        for pid in ids:
            years[kind,year,pid].add(club)
            if kind=="fullSeason":
                clubs[year,club].add(pid)
    return clubs,years,hashes,counts


def connections(data, year, pid, origin, buyers, current):
    """Full seasons end before the decision year, including for July forecasts."""
    clubs, years = data[:2]
    history, system, peers = defaultdict(list), set(), set()
    for lag in range(1,9):
        past = year-lag
        for c in years.get(("fullSeason",past,pid),()):
            history[c].append(lag)
            peers.update(clubs[past,c])
        orgs = years.get(("fullRoster",past,pid),())
        if lag<=4 and len(orgs)==1:
            system.update(orgs)
    peers.discard(pid)
    return {
        "former":[int(c in history) for c in buyers],
        "recent":[int(c in history and history[c][0]<=3) for c in buyers],
        "tenure":[min(3,len(history.get(c,()))) for c in buyers],
        "organization":[int(c in system and c not in history) for c in buyers],
        "overlap":[len(peers & current[c]) for c in buyers],
    }


@dataclass
class Move:
    year: int
    pid: int
    origin: int
    buyer: int
    role: str
    position: str
    values: tuple
    traits: dict
    event: int = 0


def distance(a,b,tracking=True):
    core = sum((x-y)**2 for x,y in zip(a.values,b.values,strict=True))
    if tracking:
        common = sorted(a.traits.keys() & b.traits.keys())
        if len(common)>=3:
            core += sum(((a.traits[k]-b.traits[k])/35)**2 for k in common)/len(common)
        else:
            core += 1.35
    return core + .6*(a.position!=b.position)


def neighbors(player, past, buyers, placebo=None):
    """One observation per earlier player, even if traded in multiple years."""
    from destinations import standard
    unique = {}
    for m in past:
        if m.year>=player.year or m.pid==player.pid or m.buyer not in buyers or m.role!=player.role:
            continue
        if m.pid not in unique or unique[m.pid].year<m.year:
            unique[m.pid]=m
    pool = list(unique.values())
    volume = Counter(m.buyer for m in pool)
    results = {"volume":standard([volume[c] for c in buyers])}
    for tracking in (True,False):
        order = sorted(pool,key=lambda m:(distance(player,m,tracking),m.pid))
        for k in ([3,10,25] if tracking else [10]):
            # Split credit at an exact distance tie. No ID-based preference.
            take = min(k,len(order))
            close = Counter()
            if take:
                cutoff = distance(player,order[take-1],tracking)
                tied = []
                for m in order:
                    d = distance(player,m,tracking)
                    if d<cutoff:
                        close[m.buyer]+=1
                    elif d==cutoff:
                        tied.append(m.buyer)
                fraction = (take-sum(close.values()))/len(tied)
                for club in tied:
                    close[club]+=fraction
            # Zero signal if the neighborhood exhausts its reference pool.
            diff = [close[c]-take*volume[c]/max(1,len(order)) for c in buyers]
            key = f"similar{k}" if tracking else "basic"
            results[key] = standard(diff) if take<len(order) and max(diff)-min(diff)>1e-8 else [0.]*len(buyers)
            if tracking and k==10:
                results["raw"] = standard([close[c] for c in buyers])
                if placebo is not None:
                    placebo.append(random_neighbors(order,buyers,take,volume,player))
    return results,len(pool)


def random_neighbors(order,buyers,take,volume,player,draws=499):
    """Shuffle historical buyers within year and role, preserving club counts."""
    import numpy as np
    if len(order)<=take:
        return np.zeros((draws,len(buyers)))
    sample = np.zeros((draws,len(buyers)))
    cutoff = distance(player,order[take-1])
    tied = [m for m in order if distance(player,m)==cutoff]
    closer = [m for m in order if distance(player,m)<cutoff]
    fraction = (take-len(closer))/len(tied)
    weights = {m.pid:1. for m in closer}
    weights.update({m.pid:fraction for m in tied})
    for year in sorted({m.year for m in closer+tied}):
        group = sorted((m for m in order if m.year==year),key=lambda m:m.pid)
        # Shared random keys per player and season preserve dependence across decisions.
        keys = np.column_stack([priorities(m.year,m.pid,draws) for m in group])
        labels = np.array([buyers.index(m.buyer) for m in group])
        # Permute over the full group, then apply to the original ten match slots.
        chosen = [i for i,m in enumerate(group) if m.pid in weights]
        shuffled = labels[np.argsort(keys,axis=1)[:,chosen]]
        np.add.at(sample,(np.arange(draws)[:,None],shuffled),[weights[group[i].pid] for i in chosen])
    sample -= take*np.array([volume[c] for c in buyers])/len(order)
    return np.clip((sample-sample.mean(axis=1,keepdims=True))/
                   np.maximum(sample.std(axis=1,keepdims=True),1e-8),-3,3).astype(np.float32)


@lru_cache(None)
def priorities(year,pid,draws):
    import numpy as np
    return np.random.default_rng([year,pid,314]).random(draws)


def adjust(base, delta, home):
    """Change conditional buyer odds while keeping the original club's mass fixed."""
    import numpy as np
    if home is None:
        return base+delta
    away = np.arange(len(base))!=home
    out = base.copy()
    changed = base[away]+delta
    out[away] = changed + np.logaddexp.reduce(base[away])-np.logaddexp.reduce(changed)
    return out


def describe(year,pid,origin,buyer,market,boards,seasons,traits):
    from opening_data import position
    prior = year-int(market=="deadline")
    metrics = traits.get((prior,pid)) or traits.get((prior-1,pid),{})
    if market=="signing":
        from winter import player_signals
        p = seasons[year]["people"][pid]
        role = position(p["pos"]) if p["role"]!="Hitter" else "Hitter"
        values = player_signals(p)
        vector = (values[3],values[4],*values[-3:])
        pos = position(p["pos"])
    else:
        p = boards[market][year][0][pid]
        role = p.pos if p.pitch else "Hitter"
        pos = p.pos
        vector = (p.usage*2,p.mlb.quality,p.minor.quality,
                  min(1.,p.minor.n*p.scale/p.unit),float(not p.mlb.n))
    return Move(year,pid,origin,buyer,role,pos,vector,metrics)


def prior_moves(market,seasons,boards,traits):
    from intel_study import targets
    from trade_benchmark import season_rows
    moves = []
    for year,s in seasons.items():
        if market=="signing":
            for pid,(trade,dest,_) in targets(s).items():
                p = s["people"].get(pid)
                if not trade and p and p["club"]!=dest:
                    moves.append(describe(year,pid,p["club"],dest,market,boards,seasons,traits))
        else:
            _,buyers,_,roster = season_rows(year,market,seasons)
            events = {pid:move[2] for _,pid,_,move in roster if move}
            for _,pid,org,_,dest in buyers:
                m = describe(year,pid,org,dest,market,boards,seasons,traits)
                m.event = events[pid]
                moves.append(m)
    return moves


def features(player, buyers, history, past, current, placebo=None):
    from destinations import standard
    ties = connections(history,player.year,player.pid,player.origin,buyers,current)
    similar,n = neighbors(player,past,buyers,placebo)
    pairs = Counter(m.buyer for m in past if m.year<player.year and
                    m.pid!=player.pid and m.origin==player.origin)
    partners, directed = set(), set()
    for m in past:
        if m.year>=player.year or m.pid==player.pid or not m.event:
            continue
        if m.origin==player.origin:
            directed.add((m.event,m.buyer))
        if player.origin in (m.origin,m.buyer):
            other = m.buyer if m.origin==player.origin else m.origin
            partners.add((m.event,other))
    deals = Counter(c for _,c in partners)
    outbound = Counter(c for _,c in directed)
    old = [math.log(1.5)*v for v in ties["former"]]
    z = {k:[.1*v for v in vs] for k,vs in similar.items()}
    z.update(former=old, recent=[math.log(1.5)*v for v in ties["recent"]],
             organization=[math.log(1.5)*v for v in ties["organization"]],
             tenure=[math.log(1.35)*v for v in ties["tenure"]],
             overlap=[.1*v for v in standard(ties["overlap"])],
             directional=[.1*v for v in standard([outbound[c] for c in buyers])],
             partners=[.1*v for v in standard([deals[c] for c in buyers])],
             pipeline=[.1*v for v in standard([pairs[c] for c in buyers])])
    z["network"] = [a+b for a,b in zip(z["pipeline"],z["overlap"])]
    z["flow_types"] = [(a+b)/2 for a,b in zip(z["directional"],z["raw"])]
    z["joint"] = [a+b for a,b in zip(old,z["similar10"])]
    return z,n
