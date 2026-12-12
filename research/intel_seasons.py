"""Create private season fixtures, preserving player IDs and pre-move inputs only."""
import json
import destinations as d
from intel_data import payroll,pipeline,minors,tracking,depth,folder,draft_records,SLUGS

def build(y):
    if y==2026:
        people,budgets,wins=d.read_season(y,[])
        ordered=[]
    else:
        events,tracker=d.history(y)
        people,budgets,wins=d.read_season(y,tracker)
        ordered=sorted(d.timeline(events,y))
    draft=[]
    for pick,team,pid,pos,school in draft_records(y):
        if pick<=300:draft.append([pick,team,pid,int(pos in ("P","TWP")),int(school.startswith("HS")) if school else None])
    tracking_rows=tracking(y)
    minors_rows=minors(y)
    prospects=pipeline(y)
    pay=payroll(y)
    known={org for org in SLUGS if (folder/f"pay-{y}-{org}.html").exists()}
    if len(known)!=30 or len(prospects)<850 or len(draft)!=300 or len(pay)<700 or len(minors_rows)<5000:
        raise ValueError(f"Incomplete season cache for {y}")
    data=dict(year=y,people=people,budgets=budgets,wins=wins,events=ordered,draft=draft,
              traits=tracking_rows,prospects={pid:[*r,minors_rows.get(pid)] for pid,r in prospects.items()},
              pay={org:{pid:v for (club,pid),v in pay.items() if club==org} for org in known})
    if y==2026:data["depth"]=[[org,pid,*r] for (org,pid),r in depth().items()]
    print(y,len(people),len(prospects),len(pay),len(tracking_rows),len(draft),len(known),flush=True)
    (folder/f"season-{y}.json").write_text(json.dumps(data,separators=(",",":")))

def read(y):
    def keys(x):
        return {int(k) if k.isdecimal() else k:v for k,v in x.items()}
    return json.loads((folder/f"season-{y}.json").read_bytes(),object_hook=keys)

if __name__=="__main__":
    for y in range(2021,2027):build(y)
