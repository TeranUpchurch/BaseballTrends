"""Anonymous release checks for the public, static Baseball Trends site."""
import hashlib
import json
import re
import subprocess

from pages import URL


def request(path, headers=False):
    args = ["curl", "--silent", "--show-error", "--max-time", "25",
            "--write-out", "\n%{http_code}"]
    if headers:
        args.append("--head")
    content, status = subprocess.check_output([*args, URL + path]).rsplit(b"\n", 1)
    return int(status), content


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
    status, first = request(chunks[0].decode("ascii"))
    if status != 200 or not first.startswith(b"window.currentFit=") or date.encode() not in first:
        raise RuntimeError("Missing or mismatched first data file")
    for key in (b'"clubFitAsset"', b'"minorFitAsset"'):
        if key not in first:
            continue
        asset = re.search(key + rb'\s*:\s*"(data-clubfits-([a-f0-9]{12})\.json)"', first)
        if not asset:
            raise RuntimeError("Invalid club index reference")
        status, data = request(asset[1].decode("ascii"))
        if status != 200 or hashlib.sha256(data).hexdigest()[:12].encode() != asset[2]:
            raise RuntimeError("Missing or mismatched club index")
        clubs, rows = json.loads(data)
        if len(set(clubs)) != 30 or len(clubs) != 30 or not rows or any(len(row) != 31 for row in rows):
            raise RuntimeError("Incomplete public club index")
        print(f"Club index verified for {len(rows)} players across 30 clubs")
    for path in ("data/fit.sqlite3", ".git/config", "research/MAINTENANCE.md", ".env",
                 ".wrangler/cache/pages.json", "current.js"):
        status, _ = request(path, headers=True)
        if status not in (403, 404):
            raise RuntimeError(f"Unexpected status {status} for {path}")
    print(f"{URL} {date} · {len(chunks)} data files · headers and private path checks passed")


if __name__ == "__main__":
    main()
