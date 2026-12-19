"""Publish the checked main release to the existing Cloudflare Pages project."""
import argparse
import json
import os
from pathlib import Path
import subprocess
import tempfile
import time

from build_public import ROOT, pages_export

PROJECT = "baseballtrends"
HOST = PROJECT + ".pages.dev"
URL = "https://" + HOST + "/"
# This is the production label assigned at project creation, not a Git branch.
PRODUCTION = "preview"
WRANGLER = ROOT / "data/publisher/node_modules/wrangler/bin/wrangler.js"


def run(*args, **kwargs):
    return subprocess.check_output(args, cwd=ROOT, text=True, **kwargs).strip()


def release_revision():
    if not __debug__:
        raise RuntimeError("Run with Python assertions enabled")
    if run("git", "branch", "--show-current") != "main" or run("git", "status", "--porcelain"):
        raise RuntimeError("Publish only from a clean main checkout")
    head = run("git", "rev-parse", "HEAD")
    remote = run("git", "ls-remote", "origin", "refs/heads/main").split()[0]
    if head != remote:
        raise RuntimeError("Fast-forward main before publishing")
    return head


def publisher_environment():
    env = dict(os.environ, WRANGLER_SEND_METRICS="false", WRANGLER_HIDE_BANNER="true")
    if not env.get("CLOUDFLARE_ACCOUNT_ID"):
        cache = ROOT / ".wrangler/cache/pages.json"
        config = json.loads(cache.read_text("utf8")) if cache.exists() else {}
        if config.get("project_name") != PROJECT or not config.get("account_id"):
            raise RuntimeError("Set CLOUDFLARE_ACCOUNT_ID for the existing Pages project")
        env["CLOUDFLARE_ACCOUNT_ID"] = config["account_id"]
    return env


def check_target(projects, deployments):
    if not any(p["Project Name"] == PROJECT and HOST in p["Project Domains"].split(", ")
               for p in projects):
        raise RuntimeError("Expected Cloudflare Pages hostname not found")
    production = next((d for d in deployments if d["Environment"] == "Production"), None)
    if not production or production["Branch"] != PRODUCTION:
        raise RuntimeError("Check the production branch in Cloudflare Pages before deploying")


def verify(files):
    # Use system curl so Windows uses the same trust store as the browser.
    # The origin can be current while ordinary requests still see the previous UI.
    indexes = sorted(name for name in files if name.startswith("data-clubfits-") and name.endswith(".json"))

    def fetch(path, revalidate=True):
        headers = ["--header", "Cache-Control: no-cache"] if revalidate else []
        return subprocess.check_output([
            "curl", "--fail", "--silent", "--show-error", "--max-time", "20",
            *headers, URL + path,
        ], cwd=ROOT)

    for attempt in range(6):
        try:
            if (fetch("refresh.json") == files["refresh.json"] and
                    fetch("") == files["index.html"] and
                    fetch("", False) == files["index.html"] and
                    all(fetch(name, False) == files[name] for name in indexes)):
                print("Verified ordinary and revalidated HTML, club indexes and refresh marker at", URL)
                return
        except subprocess.CalledProcessError:
            pass
        if attempt < 5:
            time.sleep(5)
    raise RuntimeError("Public version not verified. Inspect Cloudflare deployments before retrying.")


def publish():
    from run_daily import checked_snapshot
    head = release_revision()
    files = pages_export(checked_snapshot())
    if not WRANGLER.is_file():
        raise RuntimeError("Install the pinned Wrangler in data/publisher per docs/launch.md")
    env = publisher_environment()
    cli = ["node", str(WRANGLER), "pages"]
    projects = json.loads(run(*cli, "project", "list", "--json", env=env))
    deployments = json.loads(run(*cli, "deployment", "list", "--project-name", PROJECT, "--json", env=env))
    check_target(projects, deployments)
    # Use an empty, disposable upload root. Never publish the checkout or a previous export.
    with tempfile.TemporaryDirectory(dir=ROOT / "data", prefix="pages-") as folder:
        for name, raw in files.items():
            if Path(name).name != name:
                raise ValueError("Unexpected path in the static export")
            (Path(folder) / name).write_bytes(raw)
        subprocess.run([*cli, "deploy", folder, "--project-name", PROJECT,
                        "--branch", PRODUCTION, "--commit-hash", head, "--commit-message",
                        "Baseball Trends static release", "--commit-dirty=false"],
                       cwd=ROOT, check=True, env=env)
    verify(files)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=["publish"])
    parser.parse_args()
    publish()
