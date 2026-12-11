"""Publish public baseball data separately from the reviewed UI on main."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path
import subprocess

from build_public import ROOT, encoded, pages_export

REPO="TeranUpchurch/BaseballTrends"
TAG="public-data"
BUNDLE=ROOT/"data/profiles.json.gz"
WEB=ROOT/"data/pages"


def checked_output(*args):
    return subprocess.check_output(args,cwd=ROOT,text=True).strip()


def package(snapshot):
    # Run the same allowlist and privacy checks here and again on the runner.
    pages_export(snapshot)
    raw=encoded(snapshot).encode()
    packed=gzip.compress(raw,compresslevel=6,mtime=0)
    BUNDLE.parent.mkdir(exist_ok=True)
    BUNDLE.write_bytes(packed)
    return hashlib.sha256(packed).hexdigest()


def build(digest):
    if hashlib.sha256(BUNDLE.read_bytes()).hexdigest()!=digest:
        raise ValueError("Release asset does not match the requested digest")
    with gzip.open(BUNDLE) as stream:
        raw=stream.read(64_000_001)
    if len(raw)>64_000_000:
        raise ValueError("Oversized release data")
    snapshot=json.loads(raw)
    files=pages_export(snapshot)
    WEB.mkdir(exist_ok=False)
    for name,content in files.items():
        (WEB/name).write_bytes(content)
    print("Built",len(files),"public files for",snapshot["refresh"]["asOf"])


def publish():
    from run_daily import checked_snapshot
    if not __debug__:
        raise RuntimeError("Run with Python assertions enabled")
    if checked_output("git","branch","--show-current")!="main" or checked_output("git","status","--porcelain"):
        raise RuntimeError("Publish only from a clean main checkout")
    head=checked_output("git","rev-parse","HEAD")
    remote=checked_output("git","ls-remote","origin","refs/heads/main").split()[0]
    if head!=remote:
        raise RuntimeError("Fast-forward main before publishing")
    digest=package(checked_snapshot())
    gh=["gh","--repo",REPO]
    tags=checked_output(*gh,"release","list","--json","tagName","--jq",".[].tagName").splitlines()
    if TAG not in tags:
        subprocess.run([*gh,"release","create",TAG,str(BUNDLE),"--target",head,"--prerelease",
                        "--latest=false","--title","Public baseball data",
                        "--notes","Rolling data for the public explorer. The site uses the current main branch."],check=True)
    else:
        subprocess.run([*gh,"release","upload",TAG,str(BUNDLE),"--clobber"],check=True)
    subprocess.run([*gh,"workflow","run","pages.yml","--ref","main","-f","digest="+digest],check=True)
    print("Deployment requested for",head)


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    sub=parser.add_subparsers(dest="command",required=True)
    sub.add_parser("publish")
    sub.add_parser("build").add_argument("digest")
    args=parser.parse_args()
    if args.command=="publish":
        publish()
    else:
        build(args.digest)
