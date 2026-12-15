"""Optional private MLB career and coaching staff cache for the preferences replay."""
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import time
import urllib.request

from landing import read, CLUBS, folder


def fetch(path):
    cache = folder / ("ties-" + hashlib.sha256(path.encode()).hexdigest() + ".json")
    if not cache.exists():
        for attempt in range(4):
            try:
                with urllib.request.urlopen("https://statsapi.mlb.com/api/v1/" + path, timeout=35) as r:
                    raw = r.read()
                json.loads(raw)
                cache.write_bytes(raw)
                break
            except (OSError, ValueError):
                if attempt == 3:
                    raise
                time.sleep(2**attempt)
    return json.loads(cache.read_bytes())


def build():
    ids = sorted({pid for y in range(2021, 2027) for pid in read(y)["people"]})
    groups = [",".join(map(str, ids[i:i+35])) for i in range(0, len(ids), 35)]
    paths = ["people?personIds="+g+"&hydrate=stats(group=[hitting,pitching],type=[yearByYear])"
             "&fields=people,id,birthStateProvince,birthCountry,stats,splits,season,team" for g in groups]
    jobs = [(y, c) for y in range(2019, 2027) for c in CLUBS]
    with ThreadPoolExecutor(5) as pool:
        people = {}
        for result in pool.map(fetch, paths):
            for p in result["people"]:
                teams = sorted({(int(s["season"]), s["team"]["id"]) for group in p.get("stats", [])
                                for s in group["splits"] if s.get("team", {}).get("id") in CLUBS})
                people[p["id"]] = [p.get("birthStateProvince") if p.get("birthCountry") == "USA" else None, teams]
        print("Career rows", len(people), len(ids), flush=True)
        staff = {}
        for (y, c), result in zip(jobs, pool.map(fetch, [f"teams/{c}/coaches?season={y}" for y, c in jobs])):
            staff[f"{y}-{c}"] = sorted({r["person"]["id"] for r in result["roster"] if r.get("person")})
    print("Club seasons with staff", sum(map(bool, staff.values())))
    (folder/"ties.json").write_text(json.dumps([people, staff]), encoding="ascii")


if __name__ == "__main__":
    build()
