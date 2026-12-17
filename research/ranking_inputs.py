"""Build an offline, digest-checked C2 choice matrix. No public export."""
from hashlib import sha256
from pathlib import Path

import numpy as np

from competition import market as available, profiles
from connection_replay import build_cases, verify
from destinations import standard
from landing import CLUBS, folder
from market_pressure import alternatives
from preference_replay import alignment
from trait_validation import History, locked

SOURCE = "connections-v1-40ee2c01b45f"


class Features:
    def __init__(self):
        self.history = {}
        self.market = {}

    def __call__(self,z,p,kind,day,buyers,design,opening,money,seasons,books,evidence):
        year = p.year
        signing = kind=="signing"
        cohort = "signing" if signing else "trade"
        if (year,cohort) not in self.history:
            prior = [r for r in evidence if r["market"]==cohort]
            self.history[year,cohort] = History(prior,year)
        z["traits"] = alignment(self.history[year,cohort],p.pid,p.traits,buyers,cohort,10)
        # Full and switched signing cases share the same 29 alternative rows.
        def away(values):
            a = np.asarray(values,dtype=float)
            return np.delete(a,CLUBS.index(p.origin),axis=0) if len(a)==30 else a

        for k in ("repeat","projected","updated","restored"):
            if k in opening:
                z["room_"+k] = away(opening[k])
        for k in ("budget","term","spending","multiyear","habits","guarantees"):
            if k in money:
                z["cost_"+k] = away(money[k])
        if signing:
            s = seasons[year]
            if year not in self.market:
                crowd,fill,_ = books[year]
                self.market[year] = profiles(s["people"]),{str(i):crowd.get(i,v) for i,v in fill.items()}
            people,prices = self.market[year]
            extra,_,_,_ = alternatives(p.pid,day,buyers,people,prices,available(s["events"],year,day),
                                        z["room_updated"],np.array(standard([s["budgets"][c] for c in buyers])))
            for k in ("recent","supply","filled","departures"):
                z["market_"+k] = extra[k]
        if design is None:
            if kind!="winter":
                raise ValueError("Unexpected missing design")
            design=np.zeros((29,15))
        for i,col in enumerate(away(design).T):
            z[f"original_{i}"]=col


def matrix(key,rows,events,source):
    years,ids,clubs,y,base,room,spend,home,_ = map(np.array,list(zip(*rows))[:-1])
    controls = source["tasks"][key]["controls"]
    verify(base,y,controls["baseline"]["control"])
    opening = base+.1*room
    verify(opening,y,controls["openings"]["control"])
    idx = np.arange(len(y))
    if key=="full/combined":
        sel = np.arange(30)[None,:]!=home[:,None]
        target = np.where(y==home,-1,y-(y>home))
    else:
        sel = np.ones_like(base,dtype=bool)
        target = y.copy()
    def away(x):
        return x[sel].reshape(len(y),29)
    names = sorted(rows[0][-1])
    if any(sorted(r[-1])!=names for r in rows):
        raise ValueError("Feature name mismatch")
    x = np.array([[r[-1][k] for k in names] for r in rows],dtype=float).transpose(0,2,1)
    if x.shape!=(len(rows),29,len(names)) or not np.isfinite(x).all():
        raise ValueError("Invalid matrix")
    # Player, event and club IDs stay outside the model design.
    assert np.all(away(clubs)[idx[target>=0],target[target>=0]]==clubs[idx[target>=0],y[target>=0]])
    return dict(years=years,ids=ids,clubs=clubs,y=y,base=base,opening=opening,spend=spend,
                home=home,target=target,offset=away(opening),x=x,names=np.array(names),
                events=np.array(events or list(range(len(rows)))))


def build():
    source = locked(folder,SOURCE)
    result = {}
    for key,rows,events,_,meta in build_cases(Features()):
        if meta["rosters"]!=source["rosters"]:
            raise ValueError("Roster inputs changed")
        data = matrix(key,rows,events,source)
        print(key,data["x"].shape,flush=True)
        result.update({key+"/"+k:v for k,v in data.items()})
    path=folder/"ranking-inputs.tmp"
    with path.open("wb") as stream:
        np.savez_compressed(stream,**result)
    digest = sha256(path.read_bytes()).hexdigest()[:12]
    dest = folder/f"ranking-inputs-{digest}.npz"
    path.replace(dest)
    print(dest.name)


def read(name):
    if Path(name).name!=name or not name.startswith("ranking-inputs-") or not name.endswith(".npz"):
        raise ValueError("Use the locked file name")
    path=folder/name
    if sha256(path.read_bytes()).hexdigest()[:12]!=path.stem.split("-")[-1]:
        raise ValueError("Input digest mismatch")
    with np.load(path,allow_pickle=False) as archive:
        for key in sorted({k.rsplit("/",1)[0] for k in archive.files}):
            yield key,{k.split("/")[-1]:archive[k] for k in archive.files if k.startswith(key+"/")}


if __name__=="__main__":
    build()
