"""C2 winter affordability. Only completed earlier winters fit prices or spending habits."""
from collections import Counter, defaultdict
from hashlib import sha256
import math

import numpy as np

from destinations import cache, next_data, norm, standard
from intel_study import targets
from landing import CLUBS, folder, read
from opening_replay import candidate_features, project_all
from preference_replay import ARTIFACTS, fit_strength, signing_cases, trade_cases
from signing_benchmark import ranks, score
from trait_validation import locked, write
from winter_market import terms

OPENINGS = "openings-v1-da2ffd3ae707"


def contracts(s):
    year = s["year"]
    rows = next_data(cache/f"market-{year+1}.html", "roster-resource/free-agent-tracker/data")
    tracker = defaultdict(list)
    for row in rows:
        tracker[norm(row["playerName"])].append(row)
    counts = Counter(p["label"] for p in s["people"].values())
    crowd, actual = {}, {}
    for pid, p in s["people"].items():
        name = p["label"]
        if counts[name] != 1 or len(tracker[name]) != 1:
            continue
        row = tracker[name][0]
        if p["price"] and row["med_years"]:
            crowd[pid] = (p["price"], row["med_years"])
        if (row["aav"] or 0) > 0 and (row["contract_years"] or 0) > 0:
            actual[pid] = (row["aav"]/1e6, row["contract_years"])
    return crowd, actual


def features(p, pay):
    quality = (p["quality"]-.72)*5 if p["role"] == "Hitter" else (p["quality"]+4.3)/2
    age = pay.get("age")
    return [1, int(p["role"]=="Starter"), int(p["role"]=="Reliever"),
            min(1.2,p["n"]/600), max(-2,min(2,quality)), (float(age or 31)-31)/5,
            math.log1p(pay.get("annual") or 0), int(age is None),
            *[v/100 for v in p["ranks"]]]


def predict(past, x):
    inputs, labels = map(np.array, zip(*past))
    penalty = np.eye(inputs.shape[1])*3
    penalty[0, 0] = 0
    beta = np.linalg.solve(inputs.T@inputs+penalty, inputs.T@np.log(labels))
    return np.clip(np.exp(np.array(x)@beta), [.7, 1], [50, 12]), beta


def prepare(seasons):
    past, spending, books, report = [], [], {}, {}
    for year, s in sorted(seasons.items()):
        crowd, actual = contracts(s)
        signed = {i:c for i,(trade,c,_) in targets(s).items() if not trade and i in actual}
        x = {i:features(p, s["pay"][p["club"]].get(i, {})) for i,p in s["people"].items()}
        if past:
            values, weights = predict(past, list(x.values()))
            fallback = dict(zip(x, values))
            books[year] = (crowd, fallback, spending[-3:])
            report[str(year)] = dict(weights=weights.tolist(), training=len(past), errors={})
            def errors(rows):
                a = np.array(rows)
                return [len(a), *np.abs(a).mean(axis=0).tolist()] if rows else [0]
            for key, model in [("estimated",fallback), ("crowd",crowd),
                               ("blended",{**fallback, **crowd})]:
                residuals = []
                for i in signed.keys() & model.keys():
                    a,b = model[i]
                    c,d = actual[i]
                    residuals.append([a-c,b-d,a*b-c*d])
                report[str(year)]["errors"][key] = errors(residuals)
        # Update only AFTER projecting the entire winter. Never use the final
        # contract of an earlier signer as a same-winter payroll input.
        ledger = defaultdict(list)
        for pid, club in signed.items():
            past.append((x[pid],actual[pid]))
            ledger[club].append((pid,*actual[pid]))
        spending.append(ledger)
    return books, report


def reserve(pay):
    # Approximate one season of elapsed service. No options or settlements assumed.
    service = pay.get("service")
    if service is None or not pay.get("present"):
        return 0.
    years = service//172+1
    if years >= 6:
        return 0.
    if years < 3:
        return .75
    return max(1.5, 1.35*(pay.get("annual") or .75))


def payroll(s, day, exclude, books):
    crowd, fallback, _ = books
    owner, costs = {}, {}
    for c, rows in s["pay"].items():
        for pid,p in rows.items():
            if pid == exclude or not (p["present"] or p["fixed"]):
                continue
            if pid in owner:
                home = s["people"].get(pid, {}).get("club")
                if home == owner[pid] or (home != c and len(p["fixed"]) <= len(costs[pid][0])):
                    continue
            owner[pid] = c
            costs[pid] = (p["fixed"], 0 if p["fixed"] else reserve(p))
    for stamp, _, pid, kind, club, _ in s["events"]:
        if stamp >= day:
            break
        if stamp < str(s["year"])+"-11-01" or pid == exclude:
            continue
        if kind in ("Trade","Claimed Off Waivers","Signed as Free Agent"):
            owner[pid] = club
            if kind == "Signed as Free Agent":
                a,b = crowd.get(pid,fallback.get(pid,(0,1)))
                costs[pid] = ([a]*round(b),0)
        elif kind in ("Released","Retired","Declared Free Agency"):
            if pid in costs and not costs[pid][0]:
                owner.pop(pid,None)
    bill = {c:np.zeros(15) for c in CLUBS}
    reserves = Counter()
    for pid,c in owner.items():
        if c not in bill or pid not in costs:
            continue
        fixed, arb = costs[pid]
        bill[c][:len(fixed[:15])] += fixed[:15]
        reserves[c] += arb
    return bill, reserves


def signals(seasons, books, year, pid, day, clubs, trade):
    s = seasons[year]
    crowd, fallback, spending = books[year]
    bill, arb = payroll(s, day, pid, books[year])
    if trade:
        remaining, cost = terms(s["pay"][s["people"][pid]["club"]].get(pid, {})) if pid in s["people"] else (None,None)
        a,b = cost or 0, remaining or 1
        known = bool(cost)
    else:
        a,b = crowd.get(pid,fallback[pid])
        known = pid in crowd
    length = min(15,max(1, round(b)))
    scale = min(2,a/12)
    z = lambda values: np.array(standard(list(values)))
    budget = np.array([s["budgets"][c] for c in clubs])
    prior = np.array([seasons[year-1]["budgets"][c] for c in clubs])
    balance = np.array([bill[c] for c in clubs])
    reserve_now = np.array([arb[c] for c in clubs])
    deferred = balance[:,:length].mean(axis=1)
    first = budget-balance[:,0]
    room = budget-deferred-reserve_now
    history = [[(v,t) for ledger in spending for i,v,t in ledger[c] if i!=pid] for c in clubs]
    spend = z(sum(v for v,t in deals) for deals in history)
    long = z(sum(t>=3 for v,t in deals) for deals in history)
    habits = (spend+long*min(1,(length-1)/3))/2
    proxy_a, proxy_b = (a,b) if trade else fallback[pid]
    proxy_long = min(1,(round(proxy_b)-1)/3)
    return known, dict(proxy_long=long*proxy_long,
        proxy_habits=(spend+long*proxy_long)*min(2,proxy_a/12)/2,
        volume=z(len(deals) for deals in history)*scale,
        budget=z(budget)*scale, guarantees=z(first)*scale,
        annual=z(first-reserve_now)*scale, term=z(room)*scale, flat=z(room),
        disclosed=z(room)*scale*known, trend=z(room+.5*(budget-prior))*scale,
        spending=spend*scale, multiyear=long*min(1,(length-1)/3), habits=habits*scale,
        blend=(z(room)+habits)*scale/2,
        squeeze=z(np.minimum(0,room-a))*scale)


def shuffle(control, signal, clubs, y, draws=999):
    """One club permutation per draw, shared across every player and winter.

    Resolve missing sellers by swapping their mapped franchise back out of
    that row. This induces a permutation on the eligible clubs only.
    """
    rng = np.random.default_rng(31415)
    ids = np.searchsorted(CLUBS, clubs)
    row = np.arange(len(y))[:,None]
    index = np.full((len(y),30), -1, dtype=int)
    index[row,ids] = np.arange(ids.shape[1])
    observed = ranks(control+.1*signal,y).mean(axis=0)
    better = np.zeros(2)
    for _ in range(draws):
        perm = rng.permutation(30)
        new = perm[ids]
        order = index[row,new]
        missing = order<0
        order[missing] = index[row,perm[new]][missing]
        if (order<0).any():
            raise ValueError("Expected at most one excluded franchise")
        test = ranks(control+.1*signal[row,order],y).mean(axis=0)
        better += [test[0]>=observed[0]-1e-10,test[4]<=observed[4]+1e-10]
    return dict(draws=draws,first=float((better[0]+1)/(draws+1)),
                loss=float((better[1]+1)/(draws+1)))


def run():
    seasons = {y:read(y) for y in range(2021,2026)}
    books, quality = prepare(seasons)
    frozen = locked(folder, OPENINGS)
    boards,_ = project_all(True,seasons)
    out = dict(openings=OPENINGS, contracts=quality, tasks={}, sources={})
    for year in seasons:
        for path in [cache/f"market-{year+1}.html", folder/f"season-{year}.json"]:
            out["sources"][path.name] = sha256(path.read_bytes()).hexdigest()
    for market in ("signing","winter"):
        benchmark = locked(folder, ARTIFACTS[market])
        data = signing_cases(benchmark) if market=="signing" else trade_cases(benchmark,market)
        rows = defaultdict(list)
        for task, model, year, pid, day, clubs, y, base in data:
            if model == "need" or (task=="away" and model!="rolling"):
                continue
            trade = market=="winter"
            cutoff = f"{year}-11-01" if trade else day
            known, extra = signals(seasons,books,year,pid,cutoff,clubs,trade)
            opening = candidate_features(boards[year],market,year,pid,clubs,day,seasons)
            rows[task+"/"+model].append((year,pid,clubs,y,base,known,
                                        opening["projected" if trade else "updated"],extra))
        for key, cases in rows.items():
            years,ids,clubs,y,base,known,opening = map(np.array,list(zip(*cases))[:-1])
            expected = frozen["destinations"][key]
            for name, z in [("baseline",base),(expected["primary"],base+.10*opening)]:
                ref = expected["scores"][name]
                np.testing.assert_allclose(ranks(z,y).mean(axis=0), [ref[k] for k in
                    ("first","five","ten","mean_rank","log_loss")],rtol=0,atol=1e-9)
            result = out["tasks"][key] = dict(n=len(y), known=int(known.sum()), variants={})
            adjustments = {k:np.array([row[-1][k] for row in cases]) for k in cases[0][-1]}
            print(key,len(y),int(known.sum()))
            for use in (False,True):
                control = base+.10*opening if use else base
                reference = ranks(control,y)
                variants = {k:control+.1*v for k,v in adjustments.items()}
                variants["base"] = control
                variants["learned"], slopes = fit_strength(control,y,adjustments["term"],years)
                for k,z in variants.items():
                    label = ("open_" if use else "")+k
                    row = score(z,y,np.searchsorted(CLUBS,clubs),ids,years,reference)
                    if k=="learned":
                        row["slopes"]=slopes
                    for group, mask in [("known",known),("other",~known)]:
                        if mask.any():
                            row[group]=ranks(z[mask],y[mask]).mean(axis=0).tolist()
                    result["variants"][label]=row
                    if use and k in ("habits","multiyear"):
                        result[label+"_shuffle"] = shuffle(control,adjustments[k],clubs,y)
                    print(label,round(row["first"]*len(y),2),round(row["five"],4),round(row["log_loss"],5))
    print(write(folder,"affordability-v1",out))


if __name__=="__main__":
    run()
