"""Allow only the reviewed 2026 research tables and validated player labels through the exporter."""
import json
import math
import re

TABLES = ("development", "parks", "operations", "deadline")


def validate(data):
    def require(ok):
        if not ok:
            raise ValueError("Unexpected research table format")

    def fields(d, names):
        require(isinstance(d, dict) and set(d) == set(names))

    def rows(d):
        require(isinstance(d, dict))
        for key, row in d.items():
            require(bool(re.fullmatch("[0-9]{1,8}", key)))
            yield row

    def vector(a, n, nullable=False):
        require(isinstance(a, list) and len(a) == n)
        for x in a:
            require((nullable and x is None) or (type(x) in (int, float) and math.isfinite(x)))

    expected=(*TABLES,"position","mechanics") if "position" in data else TABLES
    if "minorParks" in data:
        expected=(*expected,"minorParks")
        fields(data["minorParks"], ("batters",))
        for aaa, delta, balls in rows(data["minorParks"]["batters"]):
            require(type(aaa) is int and 0<=aaa<=len(balls) and 30<=len(balls)<=1000)
            require(len(delta)==30)
            for parts in delta:
                vector(parts,30)
                require(all(type(v) is int for v in parts))
            for ball in balls:
                vector(ball,5)
                d,r,v,a,b=ball
                require(all(type(x) is int for x in ball) and abs(d)<=45 and 0<r<=600
                        and 0<v<150 and abs(a)<=90 and 0<=b<=4)
    if "destinations" in data:
        expected=(*expected,"destinations")
        replay=data["destinations"]
        archive="archive" in replay
        for label in rows(replay["names"]):
            require(isinstance(label,str) and 1<=len(label)<=65 and all(c.isalpha() or c in " .-'’" for c in label))
        fields(replay,["names","summer","winter","dates"]+(["archive"] if archive else []))
        for day in rows(replay["dates"]):
            require(len(day)==30)
            for rate in day:vector(rate,4 if archive else 3)
        for name in ("summer","winter","archive"):
            if name not in replay:continue
            market=replay[name]
            fields(market,["winner","rows","scores"])
            n=(4 if len(market["scores"])==4 else 19) if name=="winter" else 14
            require(type(market["winner"]) is int and 0<=market["winner"]<n and len(market["scores"])==n)
            for method in market["scores"]:
                require(len(method)==(7 if name=="winter" else 8))
                for series in method:vector(series,6)
            for move in market["rows"]:vector(move,10)
    fields(data, (*expected,"transform") if "transform" in data else expected)
    g, p, o, t = (data[k] for k in TABLES)
    fields(g, ("groups", "profiles"))
    for key, row in g["groups"].items():
        require(bool(re.fullmatch("[01]-[0-3]-[0-6]-[0-3]-[01]-[0-9]{3}", key)))
        vector(row, 4)
    for row in rows(g["profiles"]):
        vector(row, 9, True)
    fields(p, ("layout", "batters"))
    require(len(p["layout"]) == 30)
    for row in rows(p["layout"]):
        vector(row, 12)
    for hr, delta, balls in rows(p["batters"]):
        if hr is not None:
            vector(hr, 30)
        require(len(delta) == 30)
        for parts in delta:
            vector(parts, 30)
        for ball in balls:
            vector(ball, 5)
    if "position" in data:
        z = data["position"]
        fields(z, ("starts", "signals", "sides"))
        require(len(z["starts"]) == 2)
        for side in z["starts"]:
            require(len(side) == 31)
            for club in side:
                require(len(club) == 7)
                for point in club:
                    vector(point, 2)
        for value in rows(z["signals"]):
            vector(value, 60)
        fields(z["sides"], p["batters"])
        for pid, hands in z["sides"].items():
            require(len(hands) in (1,len(p["batters"][pid][2])))
            vector(hands,len(hands))
            require(all(x in (0,1) for x in hands))
        m = data["mechanics"]
        fields(m, ("groups", "profiles", "examples"))
        fields(m["examples"], m["groups"])
        for key, record in m["groups"].items():
            require(bool(re.fullmatch(r"(?:[0-9]|[12][0-9]|3[0-2])-[0-9]{3}",key)))
            require(len(m["examples"][key]) == record[0])
            for example in m["examples"][key]:
                vector(example,5)
            vector(record,16,True)
            vector(record[:6],6)
            require(record[0]>=3 and sum(record[6::2])==record[0])
        for profile in rows(m["profiles"]):
            for v in rows(profile):
                vector([v],1)
    if "transform" in data:
        tr=data["transform"]
        fields(tr, ("quality","profiles"))
        fields(tr["quality"], map(str,range(26)))
        for q in rows(tr["quality"]):
            vector(q,7)
            require(q[0]>=20 and q[1]>0 and 0<=q[6]<=q[5]<=q[0])
        for profile in rows(tr["profiles"]):
            require("25" in profile and profile.keys()<=tr["quality"].keys())
            for values in rows(profile):
                vector(values,62)
                require(all(type(v) is int and v>=0 for v in values[32:]))
            if "20" in profile:
                for j in range(1,32):
                    require(abs(sum(profile[str(k)][j] for k in range(20,25))-100)<.01)
    fields(t, ("teams", "players", "weights"))
    fields(t["teams"], p["layout"])
    vector(t["weights"], 11)
    for row in rows(t["teams"]):
        vector(row, 3)
    for row in rows(t["players"]):
        vector(row, 13)
    fields(o, ("office", "grades", "pressure"))
    fields(o["office"], ("-1", "0", "1"))
    fields(o["grades"], ("all", "office"))
    for name, count in (("office", 14), ("grades", 11)):
        for table in o[name].values():
            for group in rows(table):
                require(len(group) == count)
                for row in group:
                    if row is not None:
                        vector(row, 4)
    for club in rows(o["pressure"]):
        for row in rows(club):
            vector(row, 3, True)


def attach(snapshot, root):
    folder = root / "lab"
    if snapshot["season"] != 2026 or not (folder / "development.json").exists():
        return
    data = {k: json.loads((folder / (k + ".json")).read_text(encoding="utf8")) for k in TABLES}
    if (folder / "position.json").exists():
        for name in ("position","mechanics"):
            data[name] = json.loads((folder / (name + ".json")).read_bytes())
    if (folder/"transform.json").exists():
        data["transform"]=json.loads((folder/"transform.json").read_bytes())
    if (folder/"regimes.json").exists():
        data["operations"]=json.loads((folder/"regimes.json").read_bytes())
    if (folder/"destinations.json").exists():
        data["destinations"]=json.loads((folder/"destinations.json").read_bytes())
    if (folder/"minor-spray.json").exists():
        data["minorParks"]={"batters":json.loads((folder/"minor-spray.json").read_bytes())}
    validate(data)
    snapshot["lab"] = data
