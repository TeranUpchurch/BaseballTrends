"""Allow only the reviewed 2026 numeric research tables through the exporter."""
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

    fields(data, TABLES)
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
    validate(data)
    snapshot["lab"] = data
