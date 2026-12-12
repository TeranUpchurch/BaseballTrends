"""Rolling winter replays and write-once daily destination scores."""
import gzip
import json
from collections import defaultdict
from destinations import (cache, variants, fit, boosted, cases, features, SLUGS)

from winter import experiment, signals, components, inclination
ROOT=cache/"accuracy-v3"
KEYS=[*variants,"trees","blend","random","winter","committee"]


def models(data,trade):
    from destinations import train
    winter=experiment(data,trade)
    full=train(data,list(range(12)),.5,20,65,.12)
    base=train(data,variants["compact"],.25,20,65,.12)
    committee=[sum(values)/3 for values in zip(winter,full,base)]
    return {**{key:fit(data,key) for key in variants},"trees":boosted(data,export=True),"winter":winter,"committee":committee}


def predictions(design,weights,live=None):
    scores={key:[sum(a*b for a,b in zip(w,row)) for row in design]
            for key,w in weights.items() if key!="trees"}
    if live is not None:
        scores["compact"]=live
    scores["trees"]=[sum(l if row[j]<=cut else r for j,cut,l,r in weights["trees"]) for row in design]
    scores["blend"]=[sum(v)/3 for v in zip(scores["compact"],scores["combined"],scores["trees"])]
    scores["random"]=[0]*29
    return scores


def marks(values,index):
    score=values[index]
    better=sum(v>score for v in values)
    tied=values.count(score)
    return [min(1,max(0,k-better)/tied) for k in (1,5,10)]+[better+(1+tied)/2]


def summarize(results):
    totals={key:[0.]*4 for key in KEYS}
    n=0
    for scores,index in results:
        for key in KEYS:
            for i,v in enumerate(marks(scores[key],index)):
                totals[key][i]+=v
        n+=1
    return [n,[[round(v,6) for v in totals[key]] for key in KEYS]]


def prepare():
    ROOT.mkdir(exist_ok=True,parents=True)
    data=[r for year in range(2021,2026) for r in cases(year,extended=True) if r[4]>=0]
    records=[]
    final=[]
    for year in range(2022,2027):
        for trade in (False,True):
            model=models([r for r in data if r[0]<year and (trade or not r[1])],trade)
            if year==2026:
                final.append(model)
                continue
            n,table=summarize((predictions(x,model),index) for y,t,_,x,index in data if y==year and t==trade)
            records.append([year,int(trade),n,table])
            print(year,trade,n,"top 5 %", {k:round(table[KEYS.index(k)][1]*100/n,1) for k in ("compact","blend","fit")},flush=True)
    path=ROOT/"models.json"
    tmp=path.with_suffix(".part")
    tmp.write_text(json.dumps([records,final]))
    tmp.replace(path)


def record(snapshot,season,state,events):
    path=ROOT/"models.json"
    if not path.exists():prepare()
    history,models_by_type=json.loads(path.read_bytes())
    today=snapshot["dates"][-1]
    files=sorted(ROOT.glob("????-??-??.gz"))
    target=ROOT/(today+".gz")
    if snapshot["season"]==2026:
        frozen={}
        for p in snapshot["players"]:
            if not p.get("forecast"):continue
            trade=int(not p["free"])
            clubs,x,_=features(season,state,p["id"])
            person=season[0][p["id"]]
            x=signals(x,person,trade)
            assert clubs==[r[0] for r in p["forecast"]["teams"]]
            p["forecast"]["winter"]=[components(r,models_by_type[trade]["winter"]) for r in x]
            p["forecast"]["committee"]=[components(r,models_by_type[trade]["committee"]) for r in x]
            p["forecast"]["risk"]=inclination(person) if trade else 0
            live=[sum(row[1:5])/10000 for row in p["forecast"]["teams"]]
            frozen[str(p["id"])]=[trade,clubs,predictions(x,models_by_type[trade],live)]
    if not target.exists() and today<="2027-02-28":
        tmp=target.with_suffix(".part")
        tmp.write_bytes(gzip.compress(json.dumps(frozen,separators=(",",":")).encode(),compresslevel=2))
        tmp.replace(target)
        files.append(target)
    future=score_saved(files,events,today)
    snapshot["accuracy"]=history+[[2026,t,*summarize(future[t])] for t in (0,1)]


def score_saved(files,events,today):
    """Use only snapshots from earlier dates. Never backfill a missing prediction."""
    batches=defaultdict(list)
    seen=set()
    for when,_,pid,kind,club,_ in sorted(events):
        if not "2026-11-01"<=when<=min(today,"2027-02-28") or kind not in ("Trade","Signed as Free Agent") or pid in seen or club not in SLUGS:continue
        seen.add(pid)
        prior=max((f for f in files if f.stem<when),default=None)
        if prior:batches[prior].append((str(pid),int(kind=="Trade"),club))
    results=[[],[]]
    for f,moves in batches.items():
        records=json.loads(gzip.decompress(f.read_bytes()))
        for key,trade,club in moves:
            if key not in records:continue
            scenario,clubs,scores=records[key]
            if trade==scenario and club in clubs:
                results[trade].append((scores,clubs.index(club)))
    return results


if __name__=="__main__":
    prepare()
