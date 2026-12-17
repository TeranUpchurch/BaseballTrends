"""Rolling C2 comparison of grouped rankers. No publishing or daily dependencies."""
import json
import sys
from time import perf_counter

import numpy as np

from connection_replay import event_weights, verify
from connections import adjust
from ranking_inputs import SOURCE, folder, locked, CLUBS, read
from rankers import blend, linear, scale, softmax, tree_boost
from signing_benchmark import score, ranks, paired
from trait_validation import write


def restore(data,z):
    if np.all(data["home"]<0):
        return z
    result = np.array([adjust(base,row-old,h) for base,row,old,h in
                       zip(data["opening"],z,data["offset"],data["home"],strict=True)])
    index = np.arange(len(z)),data["home"]
    np.testing.assert_allclose(softmax(result)[index],softmax(data["opening"])[index],atol=1e-12)
    return result


def walk(data,columns,weight):
    years,y,offset = (data[k] for k in ("years","target","offset"))
    x = data["x"][:,:,columns]
    models = {k:offset.copy() for k in ("openings","conditional","pairwise","boosted")}
    mixed = offset.copy()
    saved = {}
    for year in sorted(set(years.tolist())):
        train = (years<year)&(y>=0)
        test = years==year
        if not train.any():
            continue
        a,b,sigma = scale(x[train],x[test])
        fit = dict(train=int(train.sum()),scale=sigma.tolist())
        train_weight = weight[train]/weight[train].mean()
        args = a,y[train],offset[train],train_weight
        for key,penalty in (("conditional",200.),("pairwise",100.)):
            w = linear(*args,penalty,key=="pairwise")
            models[key][test] += b@w
            fit[key] = w.tolist()
        delta,fit["trees"] = tree_boost(*args,b)
        models["boosted"][test] += delta
        prob,fit["calibration"] = blend(models,y,years,year,weight)
        mixed[test] = np.log(prob)
        saved[str(year)]=fit
    models["blend"] = mixed
    return models,saved


def guided(data,rule,columns,weight,primary):
    """Exploratory lower-variance updates around the best prior market rule."""
    years,y = data["years"],data["target"]
    pred = {"rule":rule,"openings":data["offset"],"primary":primary}
    for name in ("ridge","stumps","conservative","stack","lambda_rank"):
        pred[name] = rule.copy()
    fits = {}
    for year in sorted(set(years.tolist())):
        train = (years<year)&(y>=0)
        test = years==year
        if not train.any():
            continue
        x = data["x"][:,:,columns]
        a,b,sigma = scale(x[train],x[test])
        args = a,y[train],rule[train],weight[train]/weight[train].mean()
        w = linear(*args,600.)
        delta,stumps = tree_boost(*args,b,rounds=16,depth=1)
        ranked,rank_trees = tree_boost(*args,b,ranking=True)
        pred["lambda_rank"][test] += ranked
        pred["ridge"][test] += b@w
        pred["stumps"][test] += delta
        # Reserve at least half the logit weight for the simple prior.
        pred["conservative"][test] += .25*(b@w+delta)
        pool = {k:pred[k] for k in ("rule","openings","primary","ridge","stumps")}
        prob,cal = blend(pool,y,years,year,weight)
        pred["stack"][test] = np.log(prob)
        fits[str(year)] = dict(scale=sigma.tolist(),weights=w.tolist(),trees=stumps,rank_trees=rank_trees,calibration=cal)
    return {k:pred[k] for k in ("ridge","stumps","conservative","stack","lambda_rank")},fits


def table(data,models,weight,mask):
    y,years,ids = (data[k][mask] for k in ("y","years","ids"))
    clubs = np.searchsorted(CLUBS,data["clubs"][mask])
    baseline = ranks(models["openings"][mask],y)
    hurdle = ranks(models["rule"][mask],y)
    outputs = {}
    for key,z in models.items():
        z = z[mask]
        if not np.isfinite(z).all():
            raise ValueError("Nonfinite prediction")
        summary = score(z,y,clubs,ids,years,baseline)
        values = ranks(z,y)
        summary["vs_rule"] = paired(values[:,0]-hurdle[:,0],ids,years)
        summary["event_weighted"] = np.average(values,axis=0,weights=weight[mask]).tolist()
        p = softmax(z)
        summary["brier"] = float(((p-np.eye(p.shape[1])[y])**2).sum(axis=1).mean())
        outputs[key]=summary
    return dict(n=len(y),scores=outputs)


def evaluate(key,data,reference):
    names = data["names"].tolist()
    col = lambda k:data["x"][:,:,names.index(k)]
    trade = key.startswith(("winter","deadline"))
    weight = event_weights(data["events"]) if trade else np.ones(len(data["years"]))
    # Fixed market-specific comparisons from C2 experiments 3 and 5.
    rule = "directional" if key=="winter/control" else "overlap" if trade else "control"
    benchmark = "openings" if key=="deadline/pressure" else "spending"
    if key=="full/combined":
        benchmark = "openings"
    simple = data["opening"].copy()
    if benchmark=="spending":
        simple += .1*data["spend"]
    if trade:
        simple += col(rule)
    verify(simple,data["y"],reference["controls"][benchmark][rule])
    groups = dict(
        original=[i for i,k in enumerate(names) if k.startswith("original_")],
        openings=[i for i,k in enumerate(names) if k.startswith("room_")],
        finance=[i for i,k in enumerate(names) if k.startswith("cost_")],
        competition=[i for i,k in enumerate(names) if k.startswith("market_")],
        relationships=[i for i,k in enumerate(names) if k in
                       ("former","recent","organization","tenure","overlap","partners","pipeline","directional")],
        acquisitions=[i for i,k in enumerate(names) if k in
                      ("traits","similar3","similar10","similar25","basic","volume","raw")])
    columns = sorted(sum(groups.values(),[]))
    start = perf_counter()
    predictions,fits = walk(data,columns,weight)
    duration = perf_counter()-start
    models = {k:restore(data,v) for k,v in predictions.items()}
    models.update(original=data["base"],rule=simple)
    # Separate follow-up. Never choose these columns using the held-out labels in a fold.
    compact = ("room_updated","room_restored","room_projected","cost_spending","cost_multiyear",
               "cost_term","market_recent","traits","raw","directional","overlap","volume")
    keep = [names.index(k) for k in compact if k in names and (trade or k!="directional")]
    rule_away = simple if key!="full/combined" else data["offset"]
    extra,extra_fits = guided(data,rule_away,keep,weight,predictions["blend"])
    models.update({k:restore(data,z) for k,z in extra.items()})
    # Keep the exact same folds and recalibrate after removing each group.
    for group,indices in groups.items():
        if not indices:
            continue
        cols = [i for i in columns if i not in indices]
        short,_ = walk(data,cols,weight)
        models["without_"+group] = restore(data,short["blend"])
    if trade:
        equal,_ = walk(data,columns,np.ones(len(weight)))
        models["per_player"] = equal["blend"]
    output = dict(compact_columns=[names[i] for i in keep],guided=extra_fits,columns=[names[i] for i in columns],fits=fits,full=table(data,models,weight,data["years"]>=2022),
                  trained=table(data,models,weight,data["years"]>2022))
    print(key,round(duration,2),"seconds",len(json.dumps(fits)),"bytes")
    for label,r in output["trained"]["scores"].items():
        if label.startswith("without_"):
            continue
        print(label,round(float(r["first"]*output["trained"]["n"]),2),round(float(r["five"]),4),
              round(float(r["log_loss"]),5))
    return output


def run(name):
    source = locked(folder,SOURCE)
    out = {"inputs":name,"source":SOURCE,"tasks":{}}
    for key,data in read(name):
        out["tasks"][key] = evaluate(key,data,source["tasks"][key])
    if out["tasks"].keys()!=source["tasks"].keys():
        raise ValueError("Incomplete replay")
    print(write(folder,"ranking-v3",out))


if __name__=="__main__":
    run(sys.argv[1])
