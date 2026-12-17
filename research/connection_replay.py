"""Matched signing and trade destination experiments. Requires the private C2 caches."""
from collections import defaultdict
import numpy as np

from affordability import OPENINGS, prepare, signals, shuffle
from connections import adjust, describe, features, memberships, prior_moves
from expanded_traits import expanded_profiles
from landing import CLUBS, folder, read
from opening_replay import candidate_features, project_all
from preference_replay import ARTIFACTS, signing_cases, trade_cases
from signing_benchmark import probabilities, ranks, score
from trait_validation import load, locked, write

FINANCE = "affordability-v1-146f27d39ce1"


def verify(matrix,y,reference):
    np.testing.assert_allclose(ranks(matrix,y).mean(axis=0),[reference[k] for k in
        ("first","five","ten","mean_rank","log_loss")],rtol=0,atol=1e-9)


def association(index,control,y):
    """How often the observed destination had this tie vs the model expectation."""
    mask = index>0
    actual = mask[np.arange(len(y)),y]
    return dict(eligible=int(mask.any(axis=1).sum()), destinations=int(mask.sum()),
                observed=int(actual.sum()), expected=float((probabilities(control)*mask).sum()))


def matched_test(control,y,placebo,observed):
    # Score the same opening odds with role/year-matched random neighbors.
    null = np.array(placebo)
    totals = np.array([ranks(control+.1*x,y).mean(axis=0) for x in null.transpose(1,0,2)])
    return dict(draws=len(totals),first=float((1+sum(totals[:,0]>=observed["first"]-1e-9))/(1+len(totals))),
                loss=float((1+sum(totals[:,4]<=observed["log_loss"]+1e-9))/(1+len(totals))),
                average_first=float(totals[:,0].mean()))


def event_weights(events):
    """One unit per transaction, divided among all its eligible moved players."""
    _,index,counts = np.unique(events,return_inverse=True,return_counts=True)
    return 1/counts[index]


def replay(key,rows,previous,finance,placebo,events):
    weights = event_weights(events) if events else None
    years,ids,clubs,y,base,opening,spend,home,sizes = map(np.array,list(zip(*rows))[:-1])
    flags = {k:np.array([r[-1][k] for r in rows]) for k in rows[0][-1]}
    full = key=="full/combined"
    def change(control,d):
        if not full:
            return control+d
        updated = np.array([adjust(b,v,h) for b,v,h in zip(control,d,home)])
        idx = np.arange(len(y))
        np.testing.assert_allclose(probabilities(updated)[idx,home],probabilities(control)[idx,home])
        return updated
    result = dict(n=len(y), peers=np.quantile(sizes,[0,.25,.5,.75,1]).tolist(),
                  distinct=int((np.ptp(flags["similar10"],axis=1)>0).sum()),controls={})
    if events:
        result["events"] = len(set(events))
    controls = dict(baseline=base,openings=base+.1*opening)
    if key in finance["tasks"]:
        controls["spending"]=controls["openings"]+.1*spend
    for name,control in controls.items():
        expected = (finance["tasks"][key]["variants"]["open_habits"] if name=="spending" else
                    previous["scores"][previous["primary"] if name=="openings" else "baseline"])
        verify(control,y,expected)
        ref = ranks(control,y)
        scores = {}
        for label,z in [("control",control),*((k,change(control,v)) for k,v in flags.items())]:
            row = score(z,y,np.searchsorted(CLUBS,clubs),ids,years,ref)
            for group,mask in [("connected",flags["former"].any(axis=1)),
                               ("no_ties",~flags["former"].any(axis=1))]:
                if mask.any():
                    row[group] = [int(mask.sum()),*ranks(z[mask],y[mask]).mean(axis=0).tolist()]
            if events:
                row["equal_events"] = np.average(ranks(z,y),axis=0,weights=weights).tolist()
            scores[label]=row
        if not full:
            for k in ("former","organization"):
                scores[k]["exposure"]=association(flags[k],control,y)
            if name=="openings":
                result["matched_shuffle"]=matched_test(control,y,placebo,scores["similar10"])
                for k in ("former","similar10","joint","volume","raw","overlap","pipeline","partners","network","directional","flow_types"):
                    scores[k]["placebo"]=shuffle(control,flags[k]*10,clubs,y)
        result["controls"][name]=scores
        print(key,name,len(y),{k:round(float(v["first"]*len(y)),2) for k,v in scores.items()
                               if name=="openings" or k in ("control","former","similar10","joint")})
    return result


def build_cases(extend=None):
    """Reuse the same chronological inputs for fixed tests and trained rankers."""
    seasons={y:read(y) for y in range(2021,2026)}
    history=memberships()
    evidence,original=load(folder)
    traits=expanded_profiles(original)
    books,_=prepare(seasons)
    boards={market:project_all(market=="winter",seasons)[0] for market in ("winter","deadline")}
    result=dict(rosters=history[2],duplicates=history[3],openings=OPENINGS,
                spending=FINANCE,tasks={},matches={})
    for market in ("signing","winter","deadline"):
        signing=market=="signing"
        study=locked(folder,ARTIFACTS[market])
        designs={} if extend else None
        data=signing_cases(study,designs=designs) if signing else trade_cases(study,market,designs=designs)
        board=boards["winter" if signing else market]
        past=prior_moves(market,seasons,boards,traits)
        result["matches"][market]=len(past)
        event_ids = {(m.year,m.pid):m.event for m in past}
        if market=="deadline":
            from trade_benchmark import season_rows
            roster = season_rows(2026,market,seasons)[3]
            event_ids.update({(2026,pid):move[2] for _,pid,_,move in roster if move})
        groups=defaultdict(list)
        placebo=None if extend else []
        for task,model,year,pid,day,clubs,y,base in data:
            if model=="need" or (task=="away" and model=="combined"):
                continue
            full=task=="full"
            origin=seasons[year]["people"][pid]["club"] if signing else board[year][0][pid].club
            buyers=[c for c in clubs if c!=origin]
            if len(buyers)!=29:
                raise ValueError("Buyer universe changed")
            player=describe(year,pid,origin,clubs[y],market,boards,seasons,traits)
            current=defaultdict(set)
            for i,r in board[year][0].items():
                current[r.club].add(i)
            z,n=features(player,buyers,history,past,current,None if full else placebo)
            opening=candidate_features(board[year],market,year,pid,clubs,day,seasons)
            money={}
            if market!="deadline":
                cutoff=day if signing else f"{year}-11-01"
                _,money=signals(seasons,books,year,pid,cutoff,clubs,not signing)
                spend=money["habits"]
            else:
                spend=np.zeros(len(clubs))
            if extend:
                extend(z,player,market,day,buyers,designs[year,pid],opening,money,seasons,books,evidence)
            groups[task+"/"+model].append((year,pid,clubs,y,base,
                opening["updated" if signing else "projected"],spend,
                clubs.index(origin) if full else -1,n,z))
        for key,rows in groups.items():
            events=[] if signing else [event_ids[r[0],r[1]] for r in rows]
            yield key,rows,events,placebo,result


def run():
    frozen=locked(folder,OPENINGS)["destinations"]
    finance=locked(folder,FINANCE)
    for key,rows,events,placebo,result in build_cases():
        result["tasks"][key]=replay(key,rows,frozen[key],finance,placebo,events)
    print(write(folder,"connections-v1",result))


if __name__=="__main__":
    run()
