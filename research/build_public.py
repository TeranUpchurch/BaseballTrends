"""Export only reviewed website assets and public baseball fields for hosting."""
import base64
import hashlib
import math
import json
import re
import argparse
import subprocess
from pathlib import Path

from discovery import HOST as PUBLIC_ORIGIN
ROOT=Path(__file__).resolve().parents[1]
SOURCE=ROOT/"preview"
SITE=ROOT/"sites/baseball-trends"
DIST=SITE/"dist"
ASSETS=("explorer.css","ballpark.css","explorer.js","model.js","transactions.js","sections.js","picker.js","metrics.js","wide.js","scouting.js","compare.js","directory.js","finder.js","predictions.js","dashboard.js","office.js","strategy.js","lab.js","daily.js","fans.js","experience.js","data.js","brand.svg","field.svg","refresh.json")
TOP_FIELDS=set("prospective exchange landing lab strategy office leadership accuracy orgs dates season coverage marketSource refresh marketCoverage extendedMetricsVersion eligibilityCoverage membershipEvents transactionCoverage internationalCoverage transactionBaseline".split())
PLAYER_FIELDS=set("minorHistory rookieLeague tenureMoves statcastSplits forecast previousMLB priorLine provisional injuryHistory projection acquisitions activeRoster bio cohortSize customRanks discoverable eligibility fallbackReason fg free id international internationalId internationalTeam level marketClass marketEvent marketSource marketStatus members name nativeName officialName officialId org performanceYear positions prospect ranks role rosterSource salary sample sourceLeague statSource stats statusChecked tracking values".split())
BIO_FIELDS=set("age ageSeason position height weight bats throws birthDate".split())
TRANSACTION_FIELDS=set("id playerId name date type fromOrg toOrg arrival majorLeague description source".split())
CSP="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'; upgrade-insecure-requests"


def encoded(value):
    return json.dumps(value,ensure_ascii=True,separators=(",",":"),allow_nan=False).replace("<","\\u003c")


def reviewed_player(player):
    if player.get("rookieLeague") not in (None, "ACL", "FCL", "DSL") or type(player.get("minorHistory", False)) is not bool:
        raise ValueError("Unexpected minor league metadata")
    unknown=set(player)-PLAYER_FIELDS
    if unknown:
        raise ValueError(f"Review new player fields before publishing: {sorted(unknown)}")
    out={k:v for k,v in player.items() if k in PLAYER_FIELDS}
    if set(out.get("bio",{}))-BIO_FIELDS:
        raise ValueError("Review new biography fields before publishing")
    if set(out.get("projection",{}))-{"year","war","years","aav"}:
        raise ValueError("Review new projection fields before publishing")
    prediction=out.get("forecast")
    if prediction:
        if set(prediction) not in ({"position","previous","price","teams"},{"position","previous","price","teams","winter","committee","risk"}) or len(prediction["teams"])!=29:
            raise ValueError("Review destination fields")
        if any(len(row)!=10 or any(type(n)!=int for n in row) for row in prediction["teams"]):
            raise ValueError("Unexpected club signal")
        if "winter" in prediction:
            if (type(prediction["risk"])!=int or not 0<=prediction["risk"]<=100000
                or any(len(prediction[k])!=29 or any(len(r)!=5 or any(type(v)!=int for v in r) for r in prediction[k])
                       for k in ("winter","committee"))):
                raise ValueError("Unexpected winter model fields")
    prior=out.get("priorLine",{})
    if set(prior)-{"year","level","org","stats"} or set(prior.get("stats",{}))-set("plateAppearances avg obp slg ops homeRuns baseOnBalls strikeOuts battersFaced inningsPitched era whip".split()):
        raise ValueError("Review historical season fields")
    return out


def validate_snapshot(s):
    from coverage_report import check_rosters
    check_rosters(s)
    if "prospective" in s:
        from prospective import validate as validate_record
        validate_record(s["prospective"])
    if "exchange" in s:
        from exchange_data import validate as check_exchange
        check_exchange(s["exchange"])
    if "landing" in s:
        from landing_data import validate as check_landing
        check_landing(s["landing"])
    if "lab" in s:
        from lab_data import validate as validate_lab
        validate_lab(s["lab"])
    if "strategy" in s:
        from strategy import validate
        validate(s["strategy"])
    if 'office' in s:
        from office import check
        check(s['office'])
    assert s["refresh"]["asOf"]==s["dates"][-1]
    assert s["transactionCoverage"]["asOf"]==s["dates"][-1]
    for year,trade,count,metrics in s.get("accuracy",[]):
        if not all(type(x)==int for x in (year,trade,count)) or len(metrics) not in (15,17):
            raise ValueError("Invalid accuracy series")
        if any(len(row)!=4 or any(type(x) not in (float,int) for x in row) for row in metrics):
            raise ValueError("Unexpected accuracy data")
    for p in s["players"]:
        assert not (p.get("free") and p.get("org")),p["name"]
        assert p["discoverable"]==bool(p["activeRoster"] or p["free"]),p["name"]
        if p.get("marketStatus") in {"retired","restricted","other_contract"}:
            assert not p["discoverable"],p["name"]
    for p in s["internationalPlayers"]:
        assert p["rosterSource"] and p["statusChecked"]==s["dates"][-1],p["name"]
        if p["free"]: assert p["marketSource"],p["name"]


def activity_build(output, config):
    """Keep the Worker and migration outside the static asset tree."""
    if config.get("d1") not in (None, "DB"):
        raise ValueError("Review existing database configuration")
    config.pop("static", None)
    config["d1"]="DB"
    output["index.html"]=output["index.html"].replace(
        b"<head>", b'<head><meta name="activity" content="daily">', 1)
    files={"client/"+name:raw for name,raw in output.items()}
    folder=ROOT/"research/activity"
    files["server/index.js"]=(folder/"worker.mjs").read_bytes()
    files[".openai/hosting.json"]=(json.dumps(config,indent=2)+"\n").encode()
    return files


def pack(rows):
    """Transpose repeated records without dropping nulls or changing key order."""
    if len(rows) >= 4 and all(type(r) is dict for r in rows):
        columns={}
        shapes={}
        layout=[]
        for row in rows:
            order=[]
            for key,value in row.items():
                index,values=columns.setdefault(key,(len(columns),[]))
                order.append(index)
                values.append(value)
            layout.append(shapes.setdefault(tuple(order),len(shapes)))
        return {"keys":list(columns),"shapes":list(shapes),"order":layout,"columns":[pack(v) for _,v in columns.values()]}
    if len(rows)>=4 and all(type(r) is list and len(r)==len(rows[0]) for r in rows):
        return {"length":len(rows),"arrays":[pack(col) for col in zip(*rows)]}
    if len(rows)>=4 and all(type(v) in (float,int) for v in rows):
        for scale in (1, 10, 100, 1000, 10000, 100000, 1000000):
            integers=[-0.0 if v==0 and math.copysign(1,v)<0 else round(v*scale) for v in rows]
            if all(abs(n)<2**53 and n/scale==v for n,v in zip(integers,rows)):
                return integers if scale==1 else {"scale":scale,"data":integers}
    return list(rows)


def compact_column(column):
    """Store exact scaled integers as little-endian offsets from the column minimum."""
    values = column.get("data") if isinstance(column, dict) else column
    if not isinstance(values, list) or len(values) < 64 or not all(
            type(v) is int and abs(v) < 2**53 for v in values):
        return column  # Includes signed zero, unscaled fractions and nulls.
    low = min(values)
    width = (max(values) - low).bit_length()
    # At most seven unconsumed bits precede each value in the JS accumulator.
    if not 1 <= width <= 32:
        return column
    raw = bytearray()
    bits = word = 0
    for value in values:
        word |= (value - low) << bits
        bits += width
        while bits >= 8:
            raw.append(word & 255)
            word >>= 8
            bits -= 8
    if bits:
        raw.append(word)
    return dict(low=low, width=width, count=len(values),
                scale=column["scale"] if isinstance(column, dict) else 1,
                offsets=base64.b64encode(raw).decode("ascii"))


# Compression hints only. The source rate always wins, including exceptions.
RATIOS = {
    "AVG": ("H","AB"), "BB%": ("BB","PA"), "K%": ("SO","PA"), "BB/K": ("BB","SO"),
    "GB/FB": ("GB","FB"), "IFFB%": ("IFFB","FB"), "HR/FB": ("HR","FB"),
    "IFH%": ("IFH","GB"), "BUH%": ("BUH","BU"), "Barrel%": ("Barrels","Events"),
    "HardHit%": ("HardHit","Events"), "TTO%": ("BB SO HR","PA"),
    "ISO": ("2B 3B 3B HR HR HR","AB"), "SLG": ("H 2B 3B 3B HR HR HR","AB"),
    "OBP": ("H BB HBP","AB BB HBP SF"),
    **{name+"%": (name,"GB FB LD") for name in ("GB","FB","LD")},
    **{name+"%": (name,group) for group in ("Pull Cent Oppo","Soft Med Hard") for name in group.split()},
}


def compact_rates(table, batch):
    fields = {name: i for i, name in enumerate(table["keys"])}
    shapes = list(map(set, table["shapes"]))
    for name, (top, bottom) in RATIOS.items():
        if name not in fields:
            continue
        parts = [top.split(), bottom.split()]
        inputs = set(parts[0] + parts[1])
        # Reading parallel vectors is safe only with identical missing rows.
        if not inputs <= fields.keys() or any(
                (fields[name] in shape) != (fields[key] in shape)
                for key in inputs for shape in shapes):
            continue
        rows = [p["fg"] for p in batch if name in p["fg"]]
        if len(rows) < 64:
            continue
        corrections = []
        for j, row in enumerate(rows):
            if any(type(row[k]) not in (int, float) or not 0 <= row[k] <= 1_000_000
                   or int(row[k]) != row[k] for k in inputs):
                break
            n, d = (sum(int(row[k]) for k in part) for part in parts)
            estimate = ((2_000_000*n+d)//(2*d))/1_000_000 if d else 0
            value = row[name]
            if type(value) not in (int, float):
                break
            if estimate != value or (value == 0 and math.copysign(1,value) < 0):
                corrections.append([j,value])
        else:
            if len(corrections)*10 < len(rows):
                table["columns"][fields[name]] = dict(
                    ratio=[[fields[k] for k in part] for part in parts], fixes=corrections)


def pack_hitter_fg(batch):
    block = pack(batch)
    if isinstance(block, dict):
        table = block["columns"][block["keys"].index("fg")]
        if isinstance(table, dict) and "columns" in table:
            table["columns"] = [compact_column(c) for c in table["columns"]]
            compact_rates(table, batch)
    return block


def split_metrics(output, rows):
    """Keep free agents complete. Move only reviewed peer fields into hash-bound packs."""
    paths = {}
    def write(role, batch, encoder=pack):
        raw = encoded(encoder(batch)).encode()
        if len(raw) > 4_800_000 and len(batch) > 1:
            mid = len(batch) // 2
            write(role, batch[:mid], encoder)
            write(role, batch[mid:], encoder)
            return
        path = f"data-peers-{hashlib.sha256(raw).hexdigest()[:12]}.json"
        output[path] = raw
        paths.setdefault(role, []).append(path)

    batches, extra = {}, []
    for i, row in enumerate(rows):
        if row.get("free"):
            continue
        if row.get("role") == "Hitter" and "fg" in row:
            extra.append(dict(index=i, fg=row.pop("fg")))
        fields = {k: row.pop(k) for k in ("fg", "tracking", "customRanks", "statcastSplits") if k in row}
        if fields:
            batches.setdefault(row["role"], []).append(dict(index=i, **fields))
    for role, batch in batches.items():
        write(role, batch)
    start = len(paths.get("Hitter", []))
    if extra:
        write("Hitter", extra, pack_hitter_fg)
    return paths, paths.get("Hitter", [])[start:]


def row_chunks(kind,rows):
    raw=encoded(pack(rows))
    if len(raw)>4_800_000 and len(rows)>1:
        mid=len(rows)//2
        yield from row_chunks(kind,rows[:mid])
        yield from row_chunks(kind,rows[mid:])
    else:
        yield f"window.currentFit.{kind}.push(...unpackRows({raw}));\n"


def shard_assets(output, name, records, count):
    shards = [{} for _ in range(count)]
    for key, rows in records.items():
        shards[int(key) % count][key] = rows
    paths = []
    for shard in shards:
        raw = encoded(shard).encode()
        path = f"data-{name}-{hashlib.sha256(raw).hexdigest()[:12]}.json"
        output[path] = raw
        paths.append(path)
    return paths


def opening_parts(batch, size):
    """Split only a large leading batch. Keep two adjacent taps per part."""
    if len(batch) < 4 or size < 100_000:
        return (batch,)
    cut = len(batch) // 2
    return batch[:cut], batch[cut:]


def valid_radar(rows, width):
    return isinstance(rows, list) and bool(rows) and all(
        row is None or (isinstance(row, list) and len(row) == width and all(
            v is None or type(v) is int and 0 <= v <= 1000 for v in row))
        for row in rows)


def market_index(snapshot, output=None, *, meta=None):
    """One snapshot, one scorer. Do not read any private forecast inputs."""
    payload = {k: snapshot[k] for k in ("orgs", "season")}
    payload["includeRadar"] = meta is not None
    if output is not None and "dates" in snapshot:
        payload["dates"] = snapshot["dates"]
    fields = ("id", "name", "acquisitions", "members", "free", "international", "discoverable", "role", "level", "performanceYear",
              "bio", "tracking", "values", "ranks", "stats", "fg", "customRanks")
    for kind in ("players", "internationalPlayers"):
        payload[kind] = [{k: p[k] for k in fields if k in p} for p in snapshot[kind]]
    raw = subprocess.check_output(["node", str(ROOT / "research/market_leaders.cjs")],
                                  input=encoded(payload).encode(), timeout=90)
    result = json.loads(raw)
    clubs = result["clubs"]
    if (any(type(c) is not int for c in clubs)
            or sorted(clubs) != sorted(map(int, snapshot["orgs"]))):
        raise ValueError("Invalid market club list")
    leaders, rows, seen = [], [], set()
    categories = {"overall", "arsenal", "motion", "execution", "approach", "impact", "running", "body", "fielding"}
    for index, club, scores, preview in result["rows"]:
        if (type(index) is not int or not 0 <= index < len(payload["players"]) or index in seen
                or type(club) is not int or club not in clubs
                or not isinstance(scores, list) or len(scores) != len(clubs)
                or any(v is not None and (type(v) not in (float, int) or not 0 <= v <= 100)
                       for v in scores) or scores[clubs.index(club)] is None):
            raise ValueError("Invalid market leader")
        subject = payload["players"][index]
        if not subject.get("free") or subject.get("international") or subject.get("discoverable") is False:
            raise ValueError("Invalid market leader eligibility")
        seen.add(index)
        leader = [index, club, scores[clubs.index(club)]]
        if preview:
            if (not isinstance(preview, list) or len(preview) != 2
                    or any(key not in categories or type(score) not in (float, int)
                           or not 0 <= score <= 100 or type(count) is not int or count < 3
                           for key, score, count in preview)
                    or preview[0][0] == preview[1][0] or preview[0][1] <= preview[1][1]):
                raise ValueError("Invalid market highlights")
            leader.append(preview)
        leaders.append(leader)
        rows.append([index, *scores])
    if output is not None:
        by_index = {row[0]: row for row in leaders}
        # Neighboring winners on the default board share one request.
        def role(report):
            return payload["players"][report["index"]]["role"]

        reports = sorted(result.get("reports", []), key=lambda r: (role(r), -r["score"]))
        start = 0
        while start < len(reports):
            # Five dense pitchers fit half a default page. Sparse hitters
            # share the smaller budget. Never mix different comparison pools.
            current = role(reports[start])
            limit, budget = (6, 165_000) if current == "Hitter" else (5, 280_000)
            batch = [r for r in reports[start:start+limit] if role(r) == current]
            raw = encoded(batch).encode()
            while len(batch) > 1 and len(raw) > budget:
                batch.pop()
                raw = encoded(batch).encode()
            first = start == 0 or role(reports[start-1]) != current
            start += len(batch)
            parts = opening_parts(batch, len(raw)) if first else (batch,)
            for part in parts:
                content = raw if part is batch else encoded(part).encode()
                path = f"data-report-{hashlib.sha256(content).hexdigest()[:12]}.json"
                for report in part:
                    leader = by_index[report["index"]]
                    if (leader[1:3] != [report["org"], report["score"]] or len(leader) > 4
                            or set(report) != {"index","org","score","count","ids","metrics","differences","recent","scores"}):
                        raise ValueError("Invalid market report")
                    if len(leader) == 3:
                        leader.append(None)
                    leader.append(path)
                output[path] = content
    radar = result.get("radar")
    if meta is not None and output is not None:
        if not valid_radar(radar, len(clubs)):
            raise ValueError("Invalid radar scores")
        if len(radar) != len(payload["players"]) + len(payload["internationalPlayers"]):
            raise ValueError("Incomplete radar roster")
        raw = encoded([clubs, radar]).encode()
        path = f"data-radar-{hashlib.sha256(raw).hexdigest()[:12]}.json"
        output[path] = raw
        meta["radarAsset"] = path
    return leaders, [clubs, rows]


def render(snapshot, *, cloudflare=False):
    validate_snapshot(snapshot)
    if set(snapshot)-TOP_FIELDS-{"forecastHistory","minorLines","players","internationalPlayers","transactions"}:
        raise ValueError("Review new snapshot fields")
    output={name:(SOURCE/name).read_bytes() for name in ASSETS if name!="refresh.json"}
    meta={k:v for k,v in snapshot.items() if k in TOP_FIELDS and k not in ("lab","landing","exchange")}
    if "minorLines" in snapshot:
        from minor_lines import validate
        lines = snapshot["minorLines"]
        validate(lines, snapshot["season"])
        if set(lines) != {str(p["id"]) for p in snapshot["players"] if p.get("minorHistory")}:
            raise ValueError("Inconsistent minor league index")
        meta["minorAssets"] = shard_assets(output, "minors", lines, 32)
    if "forecastHistory" in snapshot:
        from player_history import validate as validate_history
        history = snapshot["forecastHistory"]
        validate_history(history, {str(p["id"]) for p in snapshot["players"] if p.get("discoverable")})
        meta["historyAssets"] = shard_assets(output, "history", history, 64)
    # Keep the default board and the dashboard independent from forecast tables.
    models=cloudflare and all(k in snapshot for k in ("landing","exchange","strategy"))
    model_studies={name:table for name,table in snapshot.get("lab",{}).items()
                   if models and name in ("operations","destinations")}
    if models and any(p.get("free") for p in snapshot["players"]):
        leaders, matrix = market_index(snapshot, output, meta=meta)
        meta["marketLeaders"] = leaders
        clubs, scores = matrix
        for major, key in ((True, "clubFitAsset"), (False, "minorFitAsset")):
            rows = [row for row in scores if (snapshot["players"][row[0]].get("level") == "MLB") == major]
            if rows:
                raw = encoded([clubs, rows]).encode()
                path = f"data-clubfits-{hashlib.sha256(raw).hexdigest()[:12]}.json"
                output[path] = raw
                meta[key] = path
    if models:
        assets={}
        for key in ("landing","exchange","strategy","forecast"):
            value=(pack([[i,p["forecast"]] for i,p in enumerate(snapshot["players"]) if "forecast" in p])
                   if key=="forecast" else snapshot[key])
            if key=="strategy" and model_studies:
                value=dict(value,studies=model_studies)
            raw=encoded(value).encode()
            path=f"data-{key}-{hashlib.sha256(raw).hexdigest()[:12]}.json"
            output[path]=raw
            assets[key]=path
        meta.pop("strategy")
        meta["models"]=assets
        meta["forecastKeys"]={str(p["id"])+"/"+p["role"]:1 for p in snapshot["players"] if p.get("forecast")}
    meta.update(players=[],internationalPlayers=[],transactions=[])
    chunks=["window.currentFit="+encoded(meta)+";\n"]
    if not models and "exchange" in snapshot:
        chunks.append("window.currentFit.exchange="+encoded(snapshot["exchange"])+";\n")
    if not models and "landing" in snapshot:
        chunks.append("window.currentFit.landing="+encoded(snapshot["landing"])+";\n")
    if "lab" in snapshot:
        chunks.append("window.currentFit.lab={};\n")
        for name,table in snapshot["lab"].items():
            if name in model_studies:
                # Replay and club strategy buttons need only availability during startup.
                table={"deferred":True}
            elif cloudflare and name=="minorParks":
                # Load only the selected hitter's group, never the full minor league season.
                assets=[]
                for slot in range(8):
                    group={k:v for k,v in table["batters"].items() if int(k)%8==slot}
                    raw=encoded({"batters":group}).encode("utf8")
                    path=f"data-minorparks-{hashlib.sha256(raw).hexdigest()[:12]}.json"
                    output[path]=raw
                    assets.append(path)
                table={"assets":assets,"batters":dict.fromkeys(table["batters"],1)}
            elif cloudflare and name=="position" and "parks" in snapshot["lab"]:
                continue  # Field positioning is consumed only with the MLB spray chart.
            elif cloudflare and name in ("parks","transform","mechanics","deadline"):
                payload=table
                if name=="parks" and "position" in snapshot["lab"]:
                    payload=dict(table,position=snapshot["lab"]["position"])
                raw=encoded(payload).encode("utf8")
                path=f"data-{name}-{hashlib.sha256(raw).hexdigest()[:12]}.json"
                output[path]=raw
                stub={"asset":path}
                if name=="mechanics":
                    # The development shortcut needs the first available numeric metric.
                    stub["profiles"]={pid:{min(metrics,key=int):1} for pid,metrics in table["profiles"].items() if metrics}
                elif name!="deadline":
                    key="batters" if name=="parks" else "profiles"
                    stub[key]=dict.fromkeys(table[key],1)
                table=stub
            chunks.append("window.currentFit.lab."+name+"="+encoded(table)+";\n")
    for kind in ("players","internationalPlayers","transactions"):
        rows=snapshot[kind]
        if kind=="transactions":
            if any(set(row)-TRANSACTION_FIELDS for row in rows): raise ValueError("Review new transaction fields")
        else:
            rows=[reviewed_player(p) for p in rows]
            if models and kind=="players":
                for player in rows:player.pop("forecast",None)
                if meta.get("marketLeaders"):
                    # The team dashboard needs only WAR for roster depth and
                    # swap estimates. Reuse the reviewed public values verbatim.
                    wars = [[i, p["fg"]["WAR"]] for i, p in enumerate(rows)
                            if p.get("level") == "MLB" and not p.get("free")
                            and p.get("discoverable") is not False
                            and type((p.get("fg") or {}).get("WAR")) in (int, float)]
                    if wars:
                        raw = encoded(wars).encode()
                        path = f"data-depth-{hashlib.sha256(raw).hexdigest()[:12]}.json"
                        output[path] = raw
                        meta["depthAsset"] = path
                    assets, hitter_fg = split_metrics(output, rows)
                    if hitter_fg:
                        meta["hitterFG"] = hitter_fg
                    if assets:
                        meta["peerAssets"] = assets
                        chunks[0] = ("window.currentFit=" + encoded(meta) + ";\n"
                                     'if(typeof document!=="undefined")prefetchPeers(window.currentFit.peerAssets);\n')
        for start in range(0,len(rows),3000):
            chunks.extend(row_chunks(kind,rows[start:start+3000]))
    scripts=[]
    for i,chunk in enumerate(chunks):
        raw=chunk.encode("utf8")
        name=f"data-{i:03d}-{hashlib.sha256(raw).hexdigest()[:12]}.js"
        output[name]=raw
        scripts.append(f'<script src="{name}" defer></script>')
    html=(SOURCE/"index.html").read_text(encoding="utf8")
    html=html.replace('<script src="current.js"></script>',"".join(scripts))
    for name in ASSETS:
        if not name.endswith(".js") or name=="experience.js":continue
        html=html.replace(f'<script src="{name}">',f'<script src="{name}" defer>')
    html=html.replace('<meta charset="utf-8">','<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+CSP+'">')
    output["index.html"]=html.encode("utf8")
    output["404.html"]=b'<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Page not found | Baseball Trends</title><link rel="stylesheet" href="explorer.css"><main><h1>Back to the ballpark.</h1><p>This page is not available.</p><a href="/">Open Baseball Trends</a></main></html>'
    output["robots.txt"]=b"User-agent: *\nAllow: /\n"
    ancestors="'none'" if cloudflare else "'self' https://chatgpt.com https://*.chatgpt.com"
    index_path="/" if cloudflare else "/index.html"
    output["_headers"]=("/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()\n  Content-Security-Policy: "+CSP+"; frame-ancestors "+ancestors+"\n"+index_path+"\n  Cache-Control: no-cache\n/refresh.json\n  Cache-Control: no-store\n/data-*\n  Cache-Control: public, max-age=31536000, immutable\n").encode()
    return output


def scan(output):
    forbidden=re.compile(r"(?:[A-Za-z]:[\\/](?:Users|BaseballTrends|Moved Apps)|(?:127\.0\.0\.1|localhost):\d|-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{20,})|(?:api[_-]?key|access[_-]?token|password)\s*[:=]\s*['\"][^'\"]+)",re.I)
    for name,raw in output.items():
        if forbidden.search(raw.decode("utf8")): raise ValueError(f"Private-data scan failed: {name}")
        if len(raw)>5_000_000: raise ValueError(f"Oversized public asset: {name}")


def pages_export(snapshot):
    output=render(snapshot, cloudflare=True)
    output["index.html"]=output["index.html"].replace(
        b"<head>", f'<head><link rel="canonical" href="{PUBLIC_ORIGIN}/">'.encode(), 1)
    # A daily data change should reuse unchanged UI assets. A code release
    # should fetch matching scripts even while the previous version is cached.
    for name,content in output.items():
        if name.startswith("data-") or not name.endswith((".css",".js",".svg")):
            continue
        version=hashlib.sha256(content).hexdigest()[:12]
        output["index.html"]=output["index.html"].replace(
            f'="{name}"'.encode(),f'="{name}?v={version}"'.encode())
    output["refresh.json"]=encoded(snapshot["refresh"]).encode()
    output["404.html"]=output["404.html"].replace(b'href="explorer.css"',b'href="/explorer.css"')
    if snapshot.get("orgs"):
        from discovery import attach
        attach(snapshot, output)
    scan(output)
    return output


def main(enable_activity=False):
    hosting=SITE/".openai/hosting.json"
    config=json.loads(hosting.read_text(encoding="utf8")) if hosting.exists() else {}
    activity=enable_activity or config.get("d1")=="DB"
    if activity and not config.get("project_id"):
        raise ValueError("Enable activity only in an existing Sites checkout")
    snapshot=json.loads((SOURCE/"current.js").read_text(encoding="utf8").split("=",1)[1].strip().rstrip(";"))
    output=render(snapshot)
    output["refresh.json"]=(SOURCE/"refresh.json").read_bytes()
    if activity:
        output=activity_build(output,config)
        migration="0000_daily_activity.sql"
        schema=(ROOT/"research/activity"/migration).read_bytes()
        directory=SITE/"drizzle"
        sql=directory/migration
        if directory.is_symlink() or sql.is_symlink() or (sql.exists() and sql.read_bytes()!=schema):
            raise ValueError("Review existing migration before continuing")
    scan(output)
    # Only a previously generated allowlist may be replaced. Never recurse into
    # the workspace or copy a directory tree to the public web root.
    manifest=SITE/"public-files.json"
    previous=set(json.loads(manifest.read_text()) if manifest.exists() else [])
    DIST.mkdir(parents=True,exist_ok=True)
    if any(Path(name).is_absolute() or ".." in Path(name).parts or Path(name).drive
           for name in previous):
        raise ValueError("Invalid prior manifest path")
    allowed=previous|set(output)
    for path in DIST.rglob("*"):
        name=path.relative_to(DIST).as_posix()
        if path.is_symlink() or getattr(path,"is_junction",lambda:False)():
            raise ValueError("Unexpected link in public export")
        if activity and path.is_dir() and name in {"client","server",".openai"}:
            continue
        if not path.is_file() or name not in allowed:
            raise ValueError("Unexpected public asset; review before publishing: "+path.name)
    for name,raw in output.items():
        (DIST/name).parent.mkdir(exist_ok=True)
        (DIST/name).write_bytes(raw)
    for name in previous-set(output):
        target=DIST/name
        if not target.resolve().is_relative_to(DIST.resolve()):
            raise ValueError("Invalid prior manifest path")
        target.unlink(missing_ok=True)
    if activity:
        directory.mkdir(exist_ok=True)
        sql.write_bytes(schema)
        hosting.write_bytes(output[".openai/hosting.json"])
    manifest.write_text(json.dumps(sorted(output),indent=2),encoding="utf8")
    (SITE/".gitignore").write_text(".env\n.env.*\n*.sqlite*\n*.db\n*.pem\n*.key\nnode_modules/\n.openai/*.local*\n",encoding="utf8")
    print(json.dumps({"asOf":snapshot["dates"][-1],"files":len(output),"bytes":sum(map(len,output.values())),"public_directory":str(DIST),"private_data_scan":"passed","source_fields":"allowlisted"}))


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--enable-activity",action="store_true",help="Convert an existing static Sites checkout to the daily counter Worker")
    main(parser.parse_args().enable_activity)
