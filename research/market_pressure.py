"""C2. Replay the market at the start of each signing day on frozen choice sets."""
from collections import Counter, defaultdict
from datetime import date
import math

import numpy as np

from affordability import prepare, signals, shuffle
from competition import market, profiles, similarity
from destinations import standard
from landing import CLUBS, folder, read
from opening_replay import candidate_features, project_all
from preference_replay import ARTIFACTS, fit_strength, signing_cases
from signing_benchmark import probabilities, ranks, score
from trait_validation import locked, write

FINANCE = "affordability-v1-146f27d39ce1"


def alternatives(pid, day, clubs, players, prices, pool, gaps, budgets):
    """Each unsigned rival contributes one unit distributed across plausible buyers."""
    gaps = np.asarray(gaps)
    key = str(pid)
    focal = players[key]
    n = len(clubs)
    idx = {club:i for i,club in enumerate(clubs)}
    today = date.fromisoformat(day)
    lost, filled, recent, supply, simple, unpriced = np.zeros((6,n))
    substitutions = []
    remaining = 0
    for other,(buyer,stamp) in pool.items():
        if other==key or other not in players:
            continue
        rival = players[other]
        sim = similarity(focal,rival)
        if not sim:
            continue
        # Discount substitutes outside a similar price and commitment tier.
        a,b = prices[key]
        c,d = prices[other]
        weight = sim*math.exp(-abs(math.log(a/c))*.5-abs(b-d)/4)
        home = idx.get(rival[0])
        dest = idx.get(buyer)
        if home is not None and buyer!=rival[0]:
            lost[home] += weight
            simple[home] += 1
            unpriced[home] += sim
        if buyer and dest is None:
            continue
        demand = np.exp(.6*gaps+.35*min(c/12,2)*budgets)
        if home is not None:
            demand[home] *= 3
        demand /= demand.sum()
        if not buyer:
            remaining += 1
            supply += weight*demand
            unpriced -= sim*demand
            simple -= demand
        else:
            filled[dest] += weight
            recent[dest] += weight*2**(-(today-date.fromisoformat(stamp)).days/14)
            simple[dest] -= 1
            unpriced[dest] -= sim
            # Reverse only this signing, holding roster and financial controls fixed.
            undo = -weight*demand
            undo[dest] += weight
            if home == dest:
                undo[home] += weight
            substitutions.append((other,stamp,dest,undo))
    net = lost-filled-supply
    features = dict(unmet=net, departures=lost, filled=-filled, supply=-supply,
                    turnover=lost-filled, recent=lost-recent-supply,
                    same_role=simple, no_price=unpriced, recruiting=filled)
    return {k:np.array(standard(v)) for k,v in features.items()},net,substitutions,remaining


def changes(base,net,substitutions,pid,clubs,day):
    """Probability-point shifts at later decisions, not causal claims."""
    if not substitutions:
        return []
    shifts = np.array([standard(net+r[3]) for r in substitutions])
    now = probabilities((base+.1*np.array(standard(net)))[None,:])
    delta = (now-probabilities(base+.1*shifts))*100
    return [[stamp,int(other),int(clubs[i]),day,int(pid),float(row[i]),
             int(clubs[row.argmax()]),float(row.max())]
            for (other,stamp,i,_),row in zip(substitutions,delta,strict=True)]


def orthogonal(signal, openings):
    """Subtract the within-choice-set component already represented by room."""
    centered = openings-openings.mean(axis=1,keepdims=True)
    coef = (signal*centered).sum(axis=1,keepdims=True)
    return signal-centered*coef/np.maximum(1e-8,(centered**2).sum(axis=1,keepdims=True))


def prior_fit(control,matrix,years,y):
    # Penalized conditional choice with frozen offset. Allow either sign.
    columns = ("departures","filled","supply","recent")
    x = np.stack([matrix[k] for k in columns],axis=2)
    output,weights = control.copy(),{}
    for year in sorted(set(years.tolist())):
        train = years<year
        if not train.any():
            continue
        a,b,t = x[train],control[train],y[train]
        w = np.zeros(len(columns))
        for _ in range(8):
            p = probabilities(b+a@w)
            mu = (p[:,:,None]*a).sum(axis=1)
            centered = a-mu[:,None,:]
            gradient = (a[np.arange(len(t)),t]-mu).sum(axis=0)-100*w
            information = np.einsum("ij,ijk,ijl->kl",p,centered,centered)+100*np.eye(len(w))
            w += np.linalg.solve(information,gradient)
        output[years==year] += x[years==year]@w
        weights[str(year)]=dict(zip(columns,w.tolist()))
    return output,weights


def evaluate(rows,expected):
    years, ids, clubs, y, base, opening, habits, long, remaining = map(np.array,
        list(zip(*rows))[:-1])
    matrix = {name:np.array([r[-1][name] for r in rows]) for name in rows[0][-1]}
    result = dict(n=len(rows),remaining=np.quantile(remaining,[.25,.5,.75]).tolist(),controls={})
    for name,control in dict(base=base,open_base=base+.1*opening,
            open_habits=base+.1*opening+.1*habits,open_multiyear=base+.1*opening+.1*long).items():
        ref = ranks(control,y)
        check = expected["variants"][name]
        np.testing.assert_allclose(ref.mean(axis=0),[check[k] for k in
            ("first","five","ten","mean_rank","log_loss")],rtol=0,atol=1e-9)
        variants = {k:control+.1*v for k,v in matrix.items()}
        variants["control"] = control
        variants["residual"] = control+.1*orthogonal(matrix["unmet"],opening)
        variants["signed"],weights = prior_fit(control,matrix,years,y)
        variants["learned"], slopes = fit_strength(control,y,matrix["unmet"],years)
        scores = {}
        for label,z in variants.items():
            row = score(z,y,np.searchsorted(CLUBS,clubs),ids,years,ref)
            for segment,mask in [("thin",remaining<10),("deep",remaining>=10)]:
                if mask.any():
                    row[segment] = [int(mask.sum()),*ranks(z[mask],y[mask]).mean(axis=0).tolist()]
            scores[label]=row
            if name=="open_base" or label in ("control","unmet"):
                print(name,label,round(row["first"]*len(y),2),round(row["five"],4),round(row["log_loss"],5))
        result["controls"][name]=dict(scores=scores,slopes=slopes,weights=weights)
        if name=="open_base":
            result["shuffle"]=shuffle(control,matrix["unmet"],clubs,y)
    return result


def run():
    seasons = {y:read(y) for y in range(2021,2026)}
    locked_finance = locked(folder,FINANCE)
    boards,_ = project_all(True,seasons)
    books,_ = prepare(seasons)
    players = {y:profiles(s["people"]) for y,s in seasons.items()}
    prices = {y:{str(i):crowd.get(i,p) for i,p in fallback.items()}
              for y,(crowd,fallback,_) in books.items()}
    records = defaultdict(list)
    effects = []
    for task,model,year,pid,day,clubs,y,base in signing_cases(locked(folder,ARTIFACTS["signing"])):
        if task=="away" and model!="rolling":
            continue
        s = seasons[year]
        gaps = candidate_features(boards[year],"signing",year,pid,clubs,day,seasons)["updated"]
        _,money = signals(seasons,books,year,pid,day,clubs,False)
        pool = market(s["events"],year,day)
        budget = np.array(standard([s["budgets"][c] for c in clubs]))
        extra,net,prior,remaining = alternatives(pid,day,clubs,players[year],prices[year],
                                                pool,gaps,budget)
        records[task+"/"+model].append((year,pid,clubs,y,base,gaps,money["habits"],
                                        money["multiyear"],remaining,extra))
        if task=="away":
            effects.extend(changes(base+.1*np.asarray(gaps),net,prior,pid,clubs,day))
    tasks = {}
    for key,rows in records.items():
        print(key,len(rows))
        tasks[key]=evaluate(rows,locked_finance["tasks"][key])
    events = Counter(tuple(row[:3]) for row in effects)
    print("Impacts",len(events),len(effects),np.quantile([r[5] for r in effects],[.1,.5,.9]))
    print(write(folder,"market-pressure-v1",dict(finance=FINANCE,tasks=tasks,effects=effects)))


if __name__=="__main__":
    run()
