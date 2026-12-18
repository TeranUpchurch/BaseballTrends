"""Generate a small, script-free directory using only public profile fields."""
from collections import Counter, defaultdict
from html import escape
from pathlib import Path
from urllib.parse import quote

HOST = "https://baseballtrends.pages.dev"
# Stable pilot IDs. Keep both roles together on a single player page.
PILOT = {592450, 660271, 665742, 677951, 669373, 694973}


# Explicit zero keeps native link order in WebKit configurations that skip implicit links.
def link(url, label):
    return f'<a tabindex="0" href="{escape(url)}">{escape(label)}</a>'


def page(path, title, description, day, content):
    canonical = HOST + "/" + path
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="description" content="{escape(description)}">
<meta name="referrer" content="no-referrer">
<title>{escape(title)} | Baseball Trends</title>
<link rel="canonical" href="{canonical}">
<meta property="og:title" content="{escape(title)}">
<meta property="og:description" content="{escape(description)}">
<meta property="og:url" content="{canonical}">
<link rel="stylesheet" href="/directory.css"><link rel="icon" href="/brand.svg"></head>
<body><header><a tabindex="0" href="/#market"><img width="26" height="26" src="/brand.svg" alt="">Baseball Trends</a>
<a tabindex="0" href="/teams">Teams &amp; players</a></header>
<main><p class="eyebrow">Roster snapshot · <time datetime="{day}">{day}</time></p>
<h1>{escape(title)}</h1><p>{escape(description)}</p>{content}</main>
<footer>Independent baseball research · MLB and affiliated rosters ·
<a tabindex="0" href="/#player">Search all players</a></footer></body></html>""".encode()


def profile_link(p):
    key = quote(str(p["id"]) + "/" + p["role"], safe="")
    return "/#player/" + key


def player_profile(p):
    hitting = p["role"] == "Hitter"
    labels = ["Walk rate", "Strikeout rate", "Isolated power" if hitting else "Home run rate"]
    line = f'{p.get("performanceYear") or "Unknown season"} · {p["level"]} · {p["role"]}'
    if p.get("sample") is not None:
        line += f' · {p["sample"]} ' + ("PA" if hitting else "BF")
    cells = []
    for i, (label, value, rank) in enumerate(zip(labels, p["values"], p["ranks"], strict=True)):
        display = f"{value:.3f}" if hitting and i == 2 else f"{value:.1%}"
        cells.append(f'<li><span>{label}</span><strong>{display}</strong>'
                     f'<meter min="0" max="100" value="{rank:.2f}" aria-label="{label} percentile"></meter>'
                     f'<small>Percentile {rank:.1f}</small></li>')
    return (f'<section><h2>{escape(line)}</h2><ul>{"".join(cells)}</ul>' +
            link(profile_link(p), "Explore " + ("hitting" if hitting else "pitching") + " fits →") + "</section>")


def attach(snapshot, output):
    day = snapshot["dates"][-1]
    clubs = {int(k): v for k, v in snapshot["orgs"].items()}
    members, players = defaultdict(list), defaultdict(list)
    for p in snapshot["players"]:
        if not p["discoverable"]:
            continue
        if p["org"] in clubs:
            members[p["org"]].append(p)
        if (p["id"] in PILOT and len(p.get("ranks") or []) == 3 and len(p.get("values") or []) == 3
                and p["role"] in ("Hitter", "Starter", "Reliever")):
            players[p["id"]].append(p)

    paths = []
    def add(path, title, desc, content):
        output[path + ".html"] = page(path, title, desc, day, content)
        paths.append(path)

    directory = []
    for club, name in sorted(clubs.items(), key=lambda item: item[1]):
        path = f"team-{club}"
        directory.append(link("/" + path, name))
        counts = Counter(p["level"] for p in members[club])
        levels = ["MLB", "AAA", "AA", "High-A", "Single-A", "Rookie"]
        cells = "".join(f"<li>{level}<strong>{counts[level]}</strong></li>" for level in levels)
        nav = "".join(link(f"/#{mode}/{club}", label) for mode, label in
                      [("roster", "Explore roster →"), ("market", "Free-agent fits"), ("needs", "Team needs"),
                       ("home", "Daily dashboard"), ("strategy", "Acquisition history")])
        featured = []
        for role in ("Hitter", "Starter", "Reliever"):
            pool = [p for p in members[club] if p["level"] == "MLB" and p["role"] == role
                    and p.get("performanceYear") == snapshot["season"] and p.get("sample")]
            if not pool:
                continue
            p = max(pool, key=lambda r: (r["sample"], -r["id"]))
            amount = str(p["sample"]) + (" PA" if role == "Hitter" else " BF")
            featured.append(link(profile_link(p), f'{p["name"]} · {role} · {amount}'))
        lead = f'<section><h2>{snapshot["season"]} workload leaders by role</h2><nav>{"".join(featured)}</nav></section>' if featured else ""
        add(path, name + " roster and team fits",
            f"Explore {name} depth, recent acquisitions and free agents who match the organization.",
            f'<nav>{nav}</nav><section><h2>Profiles by performance level</h2><ul>{cells}</ul>'
            '<p>A two-way player can have two profiles. Unrated records are excluded.</p></section>' + lead)

    samples = []
    for pid, profiles in sorted(players.items(), key=lambda item: item[1][0]["name"]):
        p = profiles[0]
        name, club = p["name"], p["org"]
        team = clubs.get(club) or ("Free agent" if p["free"] else "Club unavailable")
        path = "player-" + str(pid)
        samples.append(link("/" + path, name))
        nav = link("/team-" + str(club), team) if club in clubs else link("/#market", "Free-agent market")
        add(path, name + " stats and team fits",
            f"{team} · Compare {name} with peers at the same level and role. Higher percentiles indicate more of a statistic.",
            f'<nav>{nav}</nav>' + "".join(map(player_profile, profiles)))
    add("teams", "MLB teams and players", "Choose a club to see its roster, needs and free-agent fits.",
        '<section><h2>Organizations</h2><nav>' + "".join(directory) + "</nav></section>" +
        ('<section><h2>Featured players</h2><nav>' + "".join(samples) + "</nav></section>" if samples else ""))
    output["directory.css"] = (Path(__file__).resolve().parents[1]/"preview/directory.css").read_bytes()
    urls = "".join(f"<url><loc>{HOST}/{path}</loc></url>" for path in ["", *paths])
    output["sitemap.xml"] = ('<?xml version="1.0" encoding="UTF-8"?>'
                             f'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{urls}</urlset>').encode()
    output["robots.txt"] += f"Sitemap: {HOST}/sitemap.xml\n".encode()
    output["index.html"] = output["index.html"].replace(
        b"<noscript>", b'<a id="startupDirectory" tabindex="0" href="/teams">Browse team summaries without the app</a><noscript>', 1)
    output["index.html"] = output["index.html"].replace(b"<footer>", b'<footer><a tabindex="0" href="/teams">Team directory</a>', 1)
