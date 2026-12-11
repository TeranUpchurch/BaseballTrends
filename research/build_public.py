"""Export only reviewed website assets and public baseball fields for hosting."""
import hashlib
import json
import re
import shutil
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
SOURCE=ROOT/"preview"
SITE=ROOT/"sites/baseball-trends"
DIST=SITE/"dist"
ASSETS=("explorer.css","explorer.js","model.js","transactions.js","experience.js","brand.svg","field.svg","refresh.json")
TOP_FIELDS=set("orgs dates season coverage marketSource refresh marketCoverage extendedMetricsVersion eligibilityCoverage membershipEvents transactionCoverage internationalCoverage transactionBaseline".split())
PLAYER_FIELDS=set("acquisitions activeRoster bio cohortSize customRanks discoverable eligibility fallbackReason fg free id international internationalId internationalTeam level marketClass marketEvent marketSource marketStatus members name nativeName officialId org performanceYear positions prospect ranks role rosterSource salary sample sourceLeague statSource stats statusChecked tracking values".split())
BIO_FIELDS=set("age ageSeason position height weight bats throws birthDate".split())
TRANSACTION_FIELDS=set("id playerId name date type fromOrg toOrg arrival majorLeague description source".split())
CSP="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'; upgrade-insecure-requests"


def encoded(value):
    return json.dumps(value,ensure_ascii=True,separators=(",",":"),allow_nan=False).replace("<","\\u003c")


def reviewed_player(player):
    unknown=set(player)-PLAYER_FIELDS
    if unknown:
        raise ValueError(f"Review new player fields before publishing: {sorted(unknown)}")
    out={k:v for k,v in player.items() if k in PLAYER_FIELDS}
    if set(out.get("bio",{}))-BIO_FIELDS:
        raise ValueError("Review new biography fields before publishing")
    return out


def validate_snapshot(s):
    assert s["refresh"]["asOf"]==s["dates"][-1]
    assert s["transactionCoverage"]["asOf"]==s["dates"][-1]
    for p in s["players"]:
        assert not (p.get("free") and p.get("org")),p["name"]
        assert p["discoverable"]==bool(p["activeRoster"] or p["free"]),p["name"]
        if p.get("marketStatus") in {"retired","restricted","other_contract"}:
            assert not p["discoverable"],p["name"]
    for p in s["internationalPlayers"]:
        assert p["rosterSource"] and p["statusChecked"]==s["dates"][-1],p["name"]
        if p["free"]: assert p["marketSource"],p["name"]


def main():
    snapshot=json.loads((SOURCE/"current.js").read_text(encoding="utf8").split("=",1)[1].strip().rstrip(";"))
    validate_snapshot(snapshot)
    assert not set(snapshot)-TOP_FIELDS-{"players","internationalPlayers","transactions"},"Review new snapshot fields"
    output={name:(SOURCE/name).read_bytes() for name in ASSETS}
    meta={k:v for k,v in snapshot.items() if k in TOP_FIELDS}
    meta.update(players=[],internationalPlayers=[],transactions=[])
    chunks=["window.currentFit="+encoded(meta)+";\n"]
    for kind,fields in (("players",PLAYER_FIELDS),("internationalPlayers",PLAYER_FIELDS),("transactions",TRANSACTION_FIELDS)):
        source=snapshot[kind]
        for start in range(0,len(source),500):
            rows=source[start:start+500]
            if kind!="transactions": rows=[reviewed_player(p) for p in rows]
            else:
                if any(set(row)-fields for row in rows): raise ValueError("Review new transaction fields")
            chunks.append("window.currentFit."+kind+".push(..."+encoded(rows)+");\n")
    scripts=[]
    for i,chunk in enumerate(chunks):
        raw=chunk.encode("utf8")
        name=f"data-{i:03d}-{hashlib.sha256(raw).hexdigest()[:12]}.js"
        output[name]=raw
        scripts.append(f'<script src="{name}" defer></script>')
    html=(SOURCE/"index.html").read_text(encoding="utf8")
    html=html.replace('<script src="current.js"></script>',"".join(scripts))
    for name in ("model.js","transactions.js","explorer.js"):
        html=html.replace(f'<script src="{name}">',f'<script src="{name}" defer>')
    html=html.replace('<meta charset="utf-8">','<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+CSP+'">')
    output["index.html"]=html.encode("utf8")
    output["404.html"]=b'<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Page not found | Baseball Trends</title><link rel="stylesheet" href="explorer.css"><main><h1>Back to the ballpark.</h1><p>This page is not available.</p><a href="/">Open Baseball Trends</a></main></html>'
    output["robots.txt"]=b"User-agent: *\nAllow: /\n"
    output["_headers"]=("/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()\n  Content-Security-Policy: "+CSP+"; frame-ancestors 'self' https://chatgpt.com https://*.chatgpt.com\n/index.html\n  Cache-Control: no-cache\n/refresh.json\n  Cache-Control: no-store\n/data-*\n  Cache-Control: public, max-age=31536000, immutable\n").encode()
    forbidden=re.compile(r"(?:[A-Za-z]:[\\/](?:Users|BaseballTrends|Moved Apps)|(?:127\.0\.0\.1|localhost):\d|-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{20,})|(?:api[_-]?key|access[_-]?token|password)\s*[:=]\s*['\"][^'\"]+)",re.I)
    for name,raw in output.items():
        if forbidden.search(raw.decode("utf8")): raise ValueError(f"Private-data scan failed: {name}")
        if len(raw)>5_000_000: raise ValueError(f"Oversized public asset: {name}")
    # Only a previously generated allowlist may be replaced. Never recurse into
    # the workspace or copy a directory tree to the public web root.
    manifest=SITE/"public-files.json"
    previous=set(json.loads(manifest.read_text()) if manifest.exists() else [])
    DIST.mkdir(parents=True,exist_ok=True)
    for path in DIST.iterdir():
        if path.is_symlink() or not path.is_file() or path.name not in previous|set(output):
            raise ValueError("Unexpected public asset; review before publishing: "+path.name)
    for name,raw in output.items():
        (DIST/name).write_bytes(raw)
    for name in previous-set(output):
        target=DIST/name
        if target.resolve().parent!=DIST.resolve(): raise ValueError("Invalid prior manifest path")
        target.unlink(missing_ok=True)
    manifest.write_text(json.dumps(sorted(output),indent=2),encoding="utf8")
    (SITE/".gitignore").write_text(".env\n.env.*\n*.sqlite*\n*.db\n*.pem\n*.key\nnode_modules/\n.openai/*.local*\n",encoding="utf8")
    print(json.dumps({"asOf":snapshot["dates"][-1],"files":len(output),"bytes":sum(map(len,output.values())),"public_directory":str(DIST),"private_data_scan":"passed","source_fields":"allowlisted"}))


if __name__=="__main__": main()
