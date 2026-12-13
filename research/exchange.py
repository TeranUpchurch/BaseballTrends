"""Offline, November 1 bilateral trade and defense study. No post-trade package inputs."""
from collections import defaultdict
from statistics import mean
import json
import numpy as np
from intel_seasons import read,folder
from intel_study import targets,evidence
from winter_lab import logistic,ranks
from landing import design, CLUBS
import destinations as d

POSITIONS="C 1B 2B 3B SS LF CF RF".split()
COMPONENTS="range_runs arm_runs dp_runs framing_runs throwing_runs blocking_runs fielding_runs_prevented_on_rec1b abs_runs".split()


def fielders(year):
    path=folder/f"frv-{year}.html"
    if not path.exists():
        from urllib.request import Request,urlopen
        url=f"https://baseballsavant.mlb.com/leaderboard/fielding-run-value?year={year}&min=0"
        with urlopen(Request(url,headers={"User-Agent":"Mozilla/5.0"}),timeout=40) as response:
            path.write_bytes(response.read())
    rows=json.JSONDecoder().raw_decode(path.read_text(encoding="utf8").split("const data = ")[1])[0]
    table={}
    for r in rows:
        outs=r["outs_total"]
        if not outs or r["total_runs"] is None:continue
        # max_pos can be a brief appearance at the highest numbered position.
        primary=max(range(2,10),key=lambda i:r.get(f"outs_{i}") or 0)
        if not r.get(f"outs_{primary}"):continue
        # Per 1,200 innings with 600 prior innings of league-average performance.
        rate=r["total_runs"]*3600/(outs+1800)
        table[r["id"]]=[primary,outs,r["total_runs"],rate,*[r.get(k) for k in COMPONENTS]]
    if len(table)<400:raise ValueError("Incomplete FRV data")
    for i in range(2,12):
        pools=defaultdict(list)
        for row in table.values():
            if row[i] is not None:pools[row[0]].append(row[i])
        for row in table.values():
            v=row[i]
            group=pools[row[0]]
            row.append(None if v is None or len(group)<5 else round(100*mean((x<v)+.5*(x==v) for x in group),2))
    return {pid:[round(x,3) if x is not None else None for x in row] for pid,row in table.items()}


def bucket(pos):
    if pos in ("LF","CF","RF","OF"):return "OF"
    if pos in ("RHP","LHP","P"):return "Starter"
    return pos


def history(seasons,frv,y):
    # Pool earlier winters only, comparing movers at the same primary position.
    data=defaultdict(list)
    groups=defaultdict(list)
    for yr in range(2021,y):
        for pid,(_,club,_) in targets(seasons[yr]).items():
            person=seasons[yr]["people"].get(pid)
            row=frv[yr].get(pid)
            if not person or person["club"]==club or not row or row[1]<600:continue
            groups[row[0]].append((club,row[13]))
    for pos,group in groups.items():
        for club,value in group:
            other=[v for c,v in group if c!=club]
            if len(other)<3:continue
            for key in [0,pos]:data[club,key].append((value,value-mean(other)))
    return {c:[[len(points),round(mean(v for v,_ in points),1),round(sum(v for _,v in points)/(len(points)+6),2)]
               if (points:=data[c,k]) else [0,0,0] for k in [0,*range(2,10)]] for c in CLUBS}


def context(s,defense):
    # Prior-year depth and prospects. No actual returns, trade destinations or next-season results.
    usage=defaultdict(float)
    glove=defaultdict(float)
    farm=defaultdict(float)
    spare=defaultdict(float)
    for pid,p in s["people"].items():
        c=p["club"]
        usage[c,p["pos"]]+=p["n"]
        if pid in defense:
            r=defense[pid]
            glove[c,r[0]]+=r[3]
    needs={}
    for pos in set(p["pos"] for p in s["people"].values()):
        for c,v in zip(CLUBS,d.standard([-usage[c,pos] for c in CLUBS])):needs[c,pos]=v
    for _,(club,rank,pos,level) in s["prospects"].items():
        farm[club,bucket(pos)]+=(1.25 if level in (11,12) else .7)/(rank**.55)
    for p in s["people"].values():
        c,pos=p["club"],p["pos"]
        spare[c,pos]+=max(0,-needs[c,pos])*min(1,p["n"]/450)
    return needs,farm,spare,glove


def features(s,pid,base,state,defense,prior):
    p=s["people"][pid]
    src=p["club"]
    pay=s["pay"][src].get(pid,{})
    fixed=pay.get("fixed",[])
    sal=fixed[0] if fixed else pay.get("annual")
    days=pay.get("service")
    # Service in these fixtures is opening service. Approximate one season of additional time.
    control=max(len(fixed),max(0,5-days//172) if days is not None else 0) if fixed or days is not None else None
    cost=min(3,sal/10) if sal is not None else 0
    short=(3-min(6,control))/3 if control is not None else 0
    quality=np.clip((p["quality"]-(.72 if p["role"]=="Hitter" else -4.3))/(.14 if p["role"]=="Hitter" else 1.8),-2,2)
    needs,farm,spare,glove=state
    holes=[(k,v) for (c,k),v in needs.items() if c==src and v>0]
    farm_fit=[sum(v*farm[c,k] for k,v in holes) for c in CLUBS]
    mlb_fit=[sum(v*spare[c,k] for k,v in holes) for c in CLUBS]
    market=d.standard([s["wins"][c] for c in CLUBS])
    seller=-market[CLUBS.index(src)]
    row=defense.get(pid)
    farm_fit,mlb_fit=map(d.standard,(farm_fit,mlb_fit))
    out=[]
    for i,(c,x) in enumerate(zip(CLUBS,base)):
        buyer=market[i]
        need=x[1]
        pref=[0]*4
        if row:
            pos=row[0]
            value=row[3]/5
            deficit=-(glove[c,pos]-(row[3] if c==src else 0))/5
            pref=[value*prior[c][0][2]/5 if prior[c][0][0]>=3 else 0,
                  value*prior[c][pos-1][2]/5 if prior[c][pos-1][0]>=3 else 0,value*deficit,deficit]
        out.append([need,buyer,buyer*seller,buyer*short,buyer*quality,x[3]*cost,x[20]*cost,
                    need*short,need*quality,farm_fit[i],mlb_fit[i],
                    farm_fit[i]*seller,mlb_fit[i]*seller,x[8],x[11],*pref])
    return np.clip(out,-4,4),[control,sal,s["wins"][src]]


def evaluate(samples,trade):
    years,x,y=map(np.array,zip(*samples))
    base=list(range(25))
    groups={"need":[0],"buyers":[0,1,2,4],"control":[0,3,5,6,7],"assets":[0,9,10,11,12],
            "partner":[0,1,2,3,5,7,9,10],"market":list(range(9)),
            "blend":list(range(15)),"glove":list(range(19)),"needDefense":[0,15,16,17,18],
            "returnOnly":[0,9,10],"needControl":[0,3,7],"budget":[0,3,5,7],"payroom":[0,3,6,7],
            "farm":[0,3,7,9],"excess":[0,3,7,10],"balance":[0,2,3,7],"timing":[0,1,3,7],
            "controlDefense":[0,3,7,15,16,17,18],"payDefense":[0,3,6,7,15,16,17,18]} if trade else {"base":base,"defense":base+[25,26,27,28]}
    results=[]
    for name,cols in groups.items():
        for reg in ([.1,.5,2,8] if trade else [.5]):
            scores=[]
            for yr in range(2022,2026):
                a,b=years<yr,years==yr
                mat=x[:,:,cols]
                w=logistic(mat[a],y[a],reg)
                scores.extend(ranks(mat[b]@w,y[b]))
            scores=np.array(scores)
            early=years[years>2021]<2025
            summary=[np.round(scores[m].mean(0),6).tolist() for m in [early,~early,years[years>2021]>0]]
            results.append((summary[0][4],name,reg,cols,summary))
    results.sort(key=lambda r:r[0])
    leaders=[next(r for r in results if r[1]==name) for name in groups]
    for _,name,reg,cols,summary in leaders:
        print(name,reg,*[np.round(np.array(row)[[1,3,4]],4) for row in summary],flush=True)
    # Shortlists are the product goal. Retain each family's log-loss penalty,
    # then choose the highest early top-five recall among those families.
    # Keep the defensive challengers separate from the non-fielding baseline.
    nonfield=[r for r in leaders if max(r[3])<15]
    _,name,reg,cols,_=max(nonfield,key=lambda r:r[4][0][1]) if trade else results[0]
    print("selected",name,reg)
    w=np.zeros(x.shape[2])
    w[cols]=logistic(x[:,:,cols],y,reg)
    broad=np.zeros_like(w)
    if trade:
        _,_,pen,indices,_=leaders[6]
        broad[indices]=logistic(x[:,:,indices],y,pen)
    glove=np.zeros_like(w)
    _,_,pen,indices,_=leaders[-1]
    glove[indices]=logistic(x[:,:,indices],y,pen)
    return w,[r[4] for r in leaders],list(groups).index(name),broad,glove


def build():
    seasons={y:read(y) for y in range(2021,2027)}
    frv={y:fielders(y) for y in seasons}
    print({y:len(t) for y,t in frv.items()})
    samples=[[],[]]
    profiles={}
    for y,s in seasons.items():
        prior=history(seasons,frv,y)
        ctx=context(s,frv[y])
        ev=evidence(seasons,y)
        if y==2026:
            _,_,current=json.loads((folder/"landing-2026.json").read_bytes())
            for pid,p in s["people"].items():
                x,info=features(s,pid,current[str(pid)][1],ctx,frv[y],prior)
                profiles[pid]=x,info
            break
        for pid,(trade,c,_) in targets(s).items():
            if pid not in s["people"]:continue
            src=s["people"][pid]["club"]
            if trade and src==c:continue
            base,_=design(s,pid,trade,ev)
            x,_=features(s,pid,base,ctx,frv[y],prior)
            clubs=CLUBS
            if trade:
                x=np.delete(x,CLUBS.index(src),axis=0)
                clubs=[k for k in CLUBS if k!=src]
            else:x=np.column_stack((base,x[:,15:]))
            samples[trade].append((y,x,clubs.index(c)))
    print("Trades")
    w,tables,winner,broad,glove=evaluate(samples[1],True)
    print("Signings")
    _,signs,_,_,fa=evaluate(samples[0],False)
    print("weights",w)
    result={}
    for pid,(x,info) in profiles.items():
        # Source is only a benchmark in the interface. Never count a self-trade.
        i=CLUBS.index(s["people"][pid]["club"])
        z=x*w
        z[i]=0
        parts=[[0,7,8],[1,2,4],[3,5,6],[9,10,11,12],[13,14],list(range(15,19))]
        full=x*broad
        full[i]=0
        defensive=x*glove
        defensive[i]=0
        effects=np.column_stack([scores[:,k].sum(1) for scores in (z,full,defensive) for k in parts]+[x[:,15:]@fa[25:]])
        result[pid]=[info,np.rint(effects*10000).astype(int).tolist()]
    output=[{y:frv[y] for y in [2025,2026]},prior,result,tables,winner,signs,fa[:25].tolist()]
    (folder/"exchange-2026.json").write_text(json.dumps(output,separators=(",",":"),allow_nan=False))


if __name__=="__main__":build()
