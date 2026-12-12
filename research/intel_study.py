"""Private, chronological market studies. Season-end measurements always precede moves."""
from collections import defaultdict
from statistics import mean
import math,json
import numpy as np
from intel_seasons import read,folder
from intel_data import SLUGS,PITCH
import destinations as d
from winter import signals,MARKET,player_signals
from winter_lab import logistic,ranks

def targets(s):
    out={}
    for date,_,pid,kind,club,source in s["events"]:
        if date<f'{s["year"]}-11-01' or date>f'{s["year"]+1}-02-28':continue
        if kind not in ("Trade","Signed as Free Agent") or club not in SLUGS:continue
        out.setdefault(pid,(kind=="Trade",club,source))
    return out

def incoming(s):
    # Compare acquired players against other actual movers, within market, season and role.
    bins=defaultdict(list)
    for pid,(trade,club,_) in targets(s).items():
        p=s["people"].get(pid)
        if not p or p["club"]==club:continue
        for metric,v in s["traits"].get(pid,{}).items():
            if (metric in PITCH)==(p["role"]=="Hitter"):continue
            bins[trade,p["role"],metric].append((club,v))
    for (trade,role,k),group in bins.items():
        if len(group)<5:continue
        for c,v in group:
            others=[n for o,n in group if o!=c]
            if len(others)>=4:yield c,k,v,mean(others),int(trade)

def draft(s):
    groups=defaultdict(list)
    for pick,team,pid,pit,hs in s["draft"]:
        groups[(pick-1)//30].append((team,pit,hs))
    for rows in groups.values():
        for team,pit,hs in rows:
            for i,k in [(1,"pitch"),(2,"school")]:
                vals=[r[i] for r in rows if r[0]!=team and r[i]!=None]
                v=pit if i==1 else hs
                if v is not None and vals:yield team,k,v*100,mean(vals)*100,2

def evidence(seasons,year,years=5,mode=-1):
    out=defaultdict(list)
    for y,s in seasons.items():
        if year-years<=y<year:
            for c,k,v,avg,t in incoming(s):
                if mode in (-1,t):out[c,k].append((v,avg,.8**(year-1-y)))
        if year-years<y<=year:
            for c,k,v,avg,_ in draft(s):out[c,k].append((v,avg,.8**(year-y)))
    result={}
    for k,rows in out.items():
        total=sum(w for _,_,w in rows)
        a,b=[sum(r[i]*r[2] for r in rows)/total for i in [0,1]]
        result[k]=[len(rows),round(a,2),round(b,2),round((a-b)*total/(total+8),3)]
    return result

def tendency(e,c,traits,role):
    # Directional, regressing low-count team preferences toward neutral.
    pairs=[(e[c,k][3],v-50) for k,v in traits.items() if (c,k) in e and e[c,k][0]>=3 and (k in PITCH)==(role!="Hitter")]
    return sum(a*b for a,b in pairs)/(100*max(1,len(pairs)))

def risk_vector(p,r):
    service=r["service"]/172
    fixed=r["fixed"]
    return player_signals(p)+[min(service/6,2),int(service>=5),int(service>=2 and service<5),
        math.log1p(r["annual"])/3,int(bool(fixed)),min(len(fixed)/3,2),min(sum(fixed)/80,3),int(service>=5 and not fixed),int(2<=service<5 and not fixed)]

def prospect_vector(rank,pos,level):
    return [1,(rank-15)/15,int(rank<=5),int("HP" in pos or pos=="P"),
            int(level==11),int(level==12),int(level in (13,14)),int(level is None)]

def prospect_features(s,pid,prior):
    org,rank,pos,level=s["prospects"][pid]
    old=prior["prospects"].get(pid) if prior else None
    pitch="HP" in pos or pos=="P"
    teammates=[r for i,r in s["prospects"].items() if i!=pid and r[0]==org and
               ("HP" in r[2] or r[2]=="P")==pitch]
    crowd=sum(r[3] in (11,12) for r in teammates)
    return prospect_vector(rank,pos,level)+[int(bool(old)),(old[1]-rank)/30 if old else 0,
        int(level==11 and rank>10),int(rank>20),int(rank<=10 and level in (11,12)),
        (crowd-6)/8,int(pitch and level in (11,12))]

def inputs(s,signals_by_club,prior=None,export=None):
    y=s["year"]
    season=(s["people"],s["budgets"],s["wins"])
    moves=targets(s)
    state=d.context(season,s["events"],f"{y}-11-01",y)
    depth=defaultdict(float)
    returning=defaultdict(float)
    positions=state[0]
    for (club,pos),members in positions.items():
        for pid,p in members:
            q=player_signals(p)[4]
            volume=min(740,p["n"]*(.80+.10*q)+50)
            depth[club,pos]+=volume
            pay=s["pay"].get(club,{}).get(pid,{})
            service=pay.get("service")
            # Scenario weights, using only the opening service clock and original guarantees.
            fraction=1 if pay.get("fixed") else .7 if service is None else .25 if service>=860 else .9
            returning[club,pos]+=volume*fraction
    fixed={c:sum(v["fixed"][0] for v in a.values() if v["fixed"]) for c,a in s["pay"].items()}
    results=[[],[],[],[]]
    for pid in (moves if export is None else s["people"]):
        trade,dest,_=moves.get(pid,(False,None,None))
        p=s["people"].get(pid)
        if not p or p["club"]==dest:continue
        clubs,x,_=d.features(season,state,pid)
        feat=signals(x,p,trade)
        extra=[[],[],[],[],[]]
        for c in clubs:
            budget=s["budgets"][c]
            extra[0].append(-depth[c,p["pos"]])
            extra[1].append(budget-fixed[c] if c in fixed else None)
            extra[2].append(tendency(signals_by_club,c,s["traits"].get(pid,{}),p["role"]))
            extra[3].append(signals_by_club.get((c,"pitch"),[0,0,0,0])[3]*(1 if p["role"]!="Hitter" else -1))
            extra[4].append(-returning[c,p["pos"]])
        for col in extra:
            valid=[z for z in col if z!=None]
            neutral=mean(valid) if valid else 0
            values=d.standard([neutral if z is None else z for z in col])
            for r,v in zip(feat,values):r.append(v)
        if export is not None:
            export[pid]=[[org,*[round(r[i],7) for i in (1,3,6,8,9,12,13,14,15,21,22,24)]] for org,r in zip(clubs,feat)]
        else:
            results[int(trade)].append([feat,clubs.index(dest)])
    for group in positions.values():
        for pid,p in group:
            r=s["pay"].get(p["club"],{}).get(pid)
            if not r or r["service"] is None or r["annual"] is None:continue
            event=moves.get(pid)
            results[2].append([risk_vector(p,r),int(bool(event and event[0] and event[2]==p["club"]))])
    for pid,(org,rank,pos,level) in s["prospects"].items():
        event=moves.get(pid)
        results[3].append([prospect_features(s,pid,prior),int(bool(event and event[0] and event[2]==org))])
    return results

def summarize(arr):
    return [round(float(v),4) for v in arr.mean(0)]

def evaluate(data):
    final={}
    for i,name in enumerate(["FA","trades","MLB","prospects"]):
        if i<2:
            base=MARKET if i==0 else [1]
            variants={"baseline":base,"depth":base+[20],"room":base+[21],"style":base+[22],
                      "draft":base+[23],"overlay":base+[22],"everything":base+[20,21,22,23],
                      "retained":base+[24],"capacity":base+[21,24],"scouting":base+[21,22,24],
                      "budgetStyle":base+[21,22]}
        elif i==2:
            variants={"baseline":list(range(11)),"service":list(range(14)),"salary":list(range(11))+[14],
                      "term":list(range(11))+[15,16,17],"all":list(range(18)),"eligibility":list(range(20))}
        else:
            variants={"constant":[0],"rank":[0,1,2],"role":[0,3],"level":[0,4,5,6,7],"all":list(range(8)),"prior":[*range(10)],"crowding":[*range(8),13],"deep":list(range(15))}
        print(name,[(y,len(rows[i]),sum(r[1] for r in rows[i]) if i>=2 else "") for y,rows in data.items()],flush=True)
        for k,idx in variants.items():
            scores=[]
            for y in range(2022,2027):
                start=2021
                train=[row for yr,r in data.items() if start<=yr<y for t in ([0,1] if i==1 else [i]) for row in r[t]]
                X,Y=map(np.array,zip(*train))
                w=logistic(X[...,idx],Y,.05 if i>=2 else .1 if i==1 else .5)
                if k=="overlay":
                    w[:-1]=logistic(X[...,idx[:-1]],Y,.1 if i==1 else .5)
                if y==2026:
                    final[name,k]=(idx,w.tolist())
                    break
                a,b=map(np.array,zip(*data[y][i]))
                z=a[...,idx]@w
                if i<2:
                    fold=ranks(z,b)
                    scores.extend(fold)
                    if k in ("baseline","budgetStyle","scouting"):print("  ",y,k,summarize(fold))
                else:
                    pr=1/(1+np.exp(-z))
                    positives=0
                    for val in z[b>0]:
                        positives+=np.clip((100-sum(z>val+1e-9))/sum(abs(z-val)<1e-9),0,1)
                    auc=np.mean([(np.mean(val>z[b==0])+.5*np.mean(val==z[b==0])) for val in z[b>0]])
                    scores.append([auc,np.mean(np.logaddexp(0,z)-b*z),positives,b.sum()])
            print(k,summarize(np.array(scores)),[round(float(v[2]),2) for v in scores] if i>=2 else "")
    return final

if __name__=="__main__":
    seasons={y:read(y) for y in range(2021,2027)}
    samples={y:inputs(s,evidence(seasons,y),seasons.get(y-1)) for y,s in seasons.items() if y<=2025}
    final=evaluate(samples)
    e=evidence(seasons,2026)
    for club in (110,111):
        print(club,[(k,e.get((club,k))) for k in PITCH])
    (folder/"coefficients.json").write_text(json.dumps({a+"-"+b:v for (a,b),v in final.items()}))
