"""Front office cohorts, draft-grade differences and a dated roster-pressure snapshot."""
import html,json,re
from statistics import mean
from collections import defaultdict
from collect_lab import CACHE
from leadership import TENURES
from intel_seasons import read,folder
from intel_data import TRAITS,SLUGS,draft_records,next_data
from intel_study import targets

TOOLS=["Hit","Power","Run","Arm","Field","Fastball","Slider","Curveball","Changeup","Control","Overall"]
def grade_rows(y):
    src=html.unescape((CACHE/f"draft-{y}.html").read_text(encoding="utf8"))
    grades={}
    for part in src.split('RankedPlayerEntity","rank":')[1:]:
        pid=re.search(r'"player":\{"__ref":"Person:(\d+)"',part[:2000])
        line=re.search(r"Scouting grades?:\s*(.{1,430}?)</p>",part,re.I)
        if not pid or not line:continue
        txt=re.sub("<.*?>","",line[1])
        scores={k:int(v) for k,v in re.findall(r"\b("+"|".join(TOOLS)+r"):\s*(\d\d)\b",txt) if 20<=int(v)<=80}
        if "Overall" in scores:grades[int(pid[1])]=scores
    return [(pick,c,grades[pid]) for pick,c,pid,_,_ in draft_records(y) if pid in grades and pick<=300]

def front():
    out=defaultdict(list)
    draft=defaultdict(list)
    for y in range(2021,2027):
        s=read(y)
        g=grade_rows(y)
        print(y,len(g))
        for pick,c,tools in g:
            for name,value in tools.items():
                peers=[r[name] for n,org,r in g if abs(pick-n)<=30 and org!=c and name in r]
                if len(peers)>=4:
                    for mode in ("all","office"):
                        # July draft dates. Skip ambiguous mid-July handoffs.
                        if mode=="all" or TENURES[c][1]<=f"{y}-07-01":
                            draft[mode,c,name].append((value,mean(peers),.8**(2026-y)))
        if y==2026:continue
        pool=defaultdict(list)
        dates={}
        for stamp,_,pid,kind,club,src in s["events"]:
            if stamp>=f"{y}-11-01" and kind in ("Trade","Signed as Free Agent") and club in SLUGS:dates.setdefault(pid,stamp)
        for pid,(t,c,_) in targets(s).items():
            p=s["people"].get(pid)
            if not p or p["club"]==c:continue
            for key,val in s["traits"].get(pid,{}).items():
                if (TRAITS.index(key)>=7)==(p["role"]=="Hitter"):pool[t,p["role"],key].append((c,val,dates[pid]))
        for (t,role,key),group in pool.items():
            for c,v,stamp in group:
                peers=[z for org,z,_ in group if org!=c]
                if len(peers)<4 or stamp<TENURES[c][1]:continue
                for kind in (-1,int(t)):out[kind,c,key].append((v,mean(peers),.8**(2025-y)))
    def calc(rows):
        if not rows:return None
        n=sum(r[2] for r in rows)
        a,b=[sum(r[i]*r[2] for r in rows)/n for i in [0,1]]
        return [len(rows),round(a,2),round(b,2),round((a-b)*n/(n+8),2)]
    return dict(office={t:{c:[calc(out[t,c,k]) for k in TRAITS] for c in SLUGS} for t in (-1,0,1)},
                grades={mode:{c:[calc(draft[mode,c,k]) for k in TOOLS] for c in SLUGS} for mode in ("all","office")})

def pressure():
    data={}
    for c in SLUGS:
        roster=json.loads((CACHE/f"forty-{c}.json").read_bytes())["roster"]
        players={r["person"]["id"]:[1,None,None] for r in roster}
        for r in next_data(folder/f"depth-2026-{c}.html","depth-charts-all")["dataRoster"]:
            if not r.get("mlbamid"):continue
            pid=int(r["mlbamid"])
            flag=str(r.get("options") or "")
            slots=int(flag) if flag in ("0","1","2","3") else None
            first=2026 if flag=="R5" else 2000+int(flag[-2:]) if re.fullmatch(r"Dec'\d\d",flag) else None
            if pid in players:players[pid][1]=slots
            elif first:players[pid]=[0,None,first]
        data[c]=players
    return data
if __name__=="__main__":
    data=front()
    data["pressure"]=pressure()
    (CACHE/"operations.json").write_text(json.dumps(data,separators=(",",":")))
