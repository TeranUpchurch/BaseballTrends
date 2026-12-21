"""Anonymous release checks for the public, static Baseball Trends site."""
import hashlib
import json
import re
import subprocess

from pages import URL


def request(path, headers=False):
    args = ["curl", "--compressed", "--silent", "--show-error", "--max-time", "25",
            "--write-out", "\n%{http_code}"]
    if headers:
        args.append("--head")
    content, status = subprocess.check_output([*args, URL + path]).rsplit(b"\n", 1)
    return int(status), content


def checked_asset(path, category):
    extension = "js" if category[-1].isdigit() else "json"
    match = re.fullmatch(category + r"-([a-f0-9]{12})\." + extension, path)
    if not match:
        raise RuntimeError(f"Invalid {category} reference")
    status, data = request(path)
    if status != 200 or hashlib.sha256(data).hexdigest()[:12] != match[1]:
        raise RuntimeError(f"Missing or mismatched {path}")
    return data


def verify_data(chunks, date):
    first = checked_asset(chunks[0], "data-000")
    prefix = b"window.currentFit="
    if not first.startswith(prefix):
        raise RuntimeError("Missing snapshot metadata")
    meta, _ = json.JSONDecoder().raw_decode(first[len(prefix):].decode("utf8"))
    if meta["dates"][-1] != date:
        raise RuntimeError("Snapshot and refresh marker disagree")
    for index, name in enumerate(chunks[1:], 1):
        checked_asset(name, f"data-{index:03d}")
    assets = meta.get("peerAssets")
    if not isinstance(assets, dict) or set(assets) != {"Hitter", "Starter", "Reliever"}:
        raise RuntimeError("Incomplete role manifest")
    extras = meta.get("hitterFG", [])
    if (not isinstance(assets["Hitter"], list) or not isinstance(extras, list) or not all(isinstance(x, str) for x in extras)
            or len(set(extras)) != len(extras) or not set(extras).issubset(assets["Hitter"])):
        raise RuntimeError("Invalid hitter comparison files")
    seen = set()
    for role, names in assets.items():
        if not isinstance(names, list) or not names:
            raise RuntimeError(f"No comparison files for {role}")
        for name in names:
            if not isinstance(name, str) or name in seen:
                raise RuntimeError("Invalid or repeated comparison file")
            seen.add(name)
            if not json.loads(checked_asset(name, "data-peers")):
                raise RuntimeError(f"Empty comparison file for {role}")
    # Validate all manifest references and fetch a representative file.
    # Exhaustive raw/percentile equality runs on loopback before release.
    reports = [leader for leader in meta.get("marketLeaders", []) if len(leader) > 4]
    if reports:
        if any(len(row) != 5 or not isinstance(row[4], str) or not re.fullmatch(r"data-report-[a-f0-9]{12}\.json", row[4])
               for row in reports):
            raise RuntimeError("Invalid market report reference")
        index, org, score, _, path = reports[0]
        batch = json.loads(checked_asset(path, "data-report"))
        if not isinstance(batch, list) or not 1 <= len(batch) <= 6:
            raise RuntimeError("Invalid report batch")
        matches = [r for r in batch if r.get("index") == index]
        if (len(matches) != 1 or (matches[0]["org"], matches[0]["score"]) != (org, score)
                or not matches[0]["metrics"]):
            raise RuntimeError("Mismatched market report")
        print(f"Verified one detailed report and {len(reports)} report references")
    for key in ("clubFitAsset", "minorFitAsset"):
        clubs, rows = json.loads(checked_asset(meta[key], "data-clubfits"))
        if len(set(clubs)) != 30 or len(clubs) != 30 or not rows or any(len(row) != 31 for row in rows):
            raise RuntimeError("Incomplete public club index")
        print(f"Club index verified for {len(rows)} players across 30 clubs")
    print(f"Verified {len(chunks)} startup files and {len(seen)} comparison files across three roles")


def main():
    status, html = request("")
    if status != 200 or b"Baseball Trends" not in html or b"Content-Security-Policy" not in html:
        raise RuntimeError("Unexpected public index")
    status, headers = request("", headers=True)
    required = (b"frame-ancestors 'none'", b"x-content-type-options: nosniff",
                b"referrer-policy: no-referrer", b"permissions-policy:")
    if status != 200 or not all(value in headers.lower() for value in required):
        raise RuntimeError("Missing public security headers")
    chunks = re.findall(rb'src="(data-\d+-[a-f0-9]{12}\.js)"', html)
    if not chunks or b"current.js" in html:
        raise RuntimeError("Expected the chunked public export")
    status, marker = request("refresh.json")
    if status != 200:
        raise RuntimeError("Missing refresh marker")
    date = json.loads(marker)["asOf"]
    verify_data([name.decode("ascii") for name in chunks], date)
    for path in ("data/fit.sqlite3", ".git/config", "research/MAINTENANCE.md", ".env",
                 ".wrangler/cache/pages.json", "current.js"):
        status, _ = request(path, headers=True)
        if status not in (403, 404):
            raise RuntimeError(f"Unexpected status {status} for {path}")
    print(f"{URL} {date} · {len(chunks)} data files · headers and private path checks passed")


if __name__ == "__main__":
    main()
