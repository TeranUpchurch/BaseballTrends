"""Private, immutable daily forecasts and point-in-time roster inputs."""
from contextlib import closing
from datetime import date, datetime, timezone
import gzip
import hashlib
import json
import math
from pathlib import Path
import sqlite3
import subprocess

from refresh_daily import SLUGS, download_all, next_data, pacific_today

ROOT = Path(__file__).resolve().parents[1]
METHODS = ("combined", "control", "package", "glove", "winter", "scout", "signals", "committee", "base")
MARKETS = ([m for m in METHODS if m not in ("control", "package")], list(METHODS))
WINDOWS = (0, 30, 90)


def encode(obj):
    return json.dumps(obj, separators=(",", ":"), allow_nan=False).encode()


def compress(obj):
    return gzip.compress(encode(obj), compresslevel=2, mtime=0)


def database(root):
    return root / "prospective.sqlite3"


def forecasts(snapshot):
    players = [{k: p[k] for k in ("id", "role", "free", "forecast")}
               for p in snapshot["players"] if p.get("forecast")]
    payload = {k: snapshot[k] for k in ("landing", "exchange", "strategy")}
    result = subprocess.run(["node", str(ROOT / "research/freeze.cjs")],
                            input=encode(dict(payload, players=players, methods=METHODS)),
                            stdout=subprocess.PIPE, check=True)
    rows = json.loads(result.stdout)
    if not rows or set(rows) != {str(p['id']) for p in players}:
        raise ValueError("Missing forecast")
    for row in rows.values():
        clubs = set(SLUGS)
        keys = set(MARKETS[row["trade"]])
        if row["trade"]:
            clubs.remove(row["origin"])
        else:
            keys |= {k + "+" for k in keys}
        if set(row["models"]) != keys:
            raise ValueError("Incomplete model set")
        for ranks in row["models"].values():
            ids, shares = zip(*ranks)
            if (len(ids) != len(clubs) or set(ids) != clubs or min(shares) < 0
                    or sorted(shares, reverse=True) != list(shares) or not math.isclose(sum(shares), 1)):
                raise ValueError("Invalid destination weights")
    return rows


def select(row, keys):
    return {k: row.get(k) for k in keys.split()}


def inputs(snapshot, stage, folder):
    download_all(folder, [(f"depth-{club}.html", "https://www.fangraphs.com/roster-resource/depth-charts/" + slug)
                          for club, slug in SLUGS.items()])
    clubs = {}
    season = snapshot["season"]
    for club in SLUGS:
        data = next_data(folder / f"depth-{club}.html", "depth-charts-all")
        depth = [select(r, "mlbamid type role position servicetime proj_PT proj_WAR loaddate")
                 for r in data["dataRoster"] if r.get("mlbamid") and r["type"].startswith("mlb-")]
        if len(depth) < 20:
            raise ValueError(f"Incomplete depth chart for {club}")
        payroll = {}
        contracts = []
        for year in (season, season + 1):
            src = next_data(stage / f"salary-{club}-{year}.html", "roster-resource/payroll")
            payroll[year] = next(r for r in src["dataOverall"] if r["Season"] == year)
            for rec in src["dataContract"]:
                info = select(rec["contractSummary"], "ContractId MLBAMID ContractDate servicetime ContractTotal")
                if not info["MLBAMID"]:
                    continue
                years = [select(r, "Season Type TypeAtSigning BaseSalary Salary AAV isEstimate OptionBuyout ArbSalaryProjection")
                         for r in rec["contractYears"] if r["Season"] >= year]
                if years:
                    contracts.append(dict(info, sourceSeason=year, years=years))
        if not contracts:
            raise ValueError(f"Missing contract data for {club}")
        clubs[club] = dict(depth=depth, payroll=payroll, contracts=contracts)
    return dict(clubs=clubs, terms=snapshot["office"]["terms"],
                roster=[[p["id"], p.get("org"), p["level"], p["role"], p.get("projection")]
                        for p in snapshot["players"] if p.get("discoverable")])


def moves(stage, today):
    seen = set()
    for path in stage.glob("transactions-*.json"):
        for event in json.loads(path.read_bytes())["transactions"]:
            kind = event["typeDesc"]
            if kind not in ("Signed as Free Agent", "Trade"):
                continue
            pid = (event.get("person") or {}).get("id")
            target = (event.get("toTeam") or {}).get("id")
            source = (event.get("fromTeam") or {}).get("id")
            # Be conservative about late reports and postdated effective dates.
            day = min(event["date"], event.get("effectiveDate") or event["date"])
            if pid and target in SLUGS and day <= today:
                seen.add((day, pid, int(kind == "Trade"), target, source or 0))
    return sorted(seen)


def save(db, day, timestamp, revision, context, rows, events):
    db.executescript("""
        CREATE TABLE IF NOT EXISTS days(
            day TEXT PRIMARY KEY, captured TEXT, revision TEXT, digest TEXT, context BLOB,
            free INTEGER, trades INTEGER);
        CREATE TABLE IF NOT EXISTS predictions(
            day TEXT, player INTEGER, payload BLOB, PRIMARY KEY(day,player));
        CREATE TABLE IF NOT EXISTS outcomes(
            day TEXT, player INTEGER, trade INTEGER, club INTEGER, source INTEGER,
            PRIMARY KEY(day,player,trade,club));
    """)
    blob = compress(context)
    digest = hashlib.sha256(blob)
    records = []
    for pid in sorted(rows):
        payload = compress(rows[pid])
        digest.update(encode(pid))
        digest.update(payload)
        records.append((day, int(pid), payload))
    trades = sum(r["trade"] for r in rows.values())
    with db:
        inserted = db.execute("INSERT OR IGNORE INTO days VALUES(?,?,?,?,?,?,?)",
                              (day, timestamp, revision, digest.hexdigest(), blob, len(rows)-trades, trades))
        if inserted.rowcount:
            db.executemany("INSERT INTO predictions VALUES(?,?,?)", records)
        start = db.execute("SELECT MIN(day) FROM days").fetchone()[0]
        db.executemany("INSERT OR IGNORE INTO outcomes VALUES(?,?,?,?,?)", (e for e in events if e[0] > start))
    return bool(inserted.rowcount)


def capture(snapshot, root, stage):
    day = snapshot["refresh"]["asOf"]
    with closing(sqlite3.connect(database(root))) as db:
        if db.execute("SELECT 1 FROM sqlite_master WHERE name='days'").fetchone():
            if db.execute("SELECT 1 FROM days WHERE day=?", (day,)).fetchone():
                audit(db, day)
                return
        context = inputs(snapshot, stage, stage)
        context["refresh"] = snapshot["refresh"]
        rows = forecasts(snapshot)
        revision = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
        events = moves(stage, day)
        if day != pacific_today().isoformat():
            raise ValueError("Cannot backdate or postdate a forecast")
        save(db, day, datetime.now(timezone.utc).isoformat(), revision, context, rows, events)
        audit(db, day)
        print("Archived", day, len(rows), "player forecasts and", len(context["clubs"]), "club snapshots")


def measure(ranking, club):
    weight = next(w for c, w in ranking if c == club)
    ahead = sum(w > weight for _, w in ranking)
    ties = sum(w == weight for _, w in ranking)
    return [min(1, max(0, k - ahead) / ties) for k in (1, 5, 10)] + [ahead + (ties+1)/2]


def report(db, today):
    days = db.execute("SELECT day, free, trades FROM days WHERE day<=? ORDER BY day", (today,)).fetchall()
    if not days:
        return None
    results = [[], []]
    # A missing player on the most recent prior day invalidates any older pick.
    query = """SELECT o.day,o.player,o.trade,o.club,o.source,p.payload,p.day
               FROM outcomes o LEFT JOIN predictions p ON p.player=o.player AND
               p.day=(SELECT MAX(day) FROM days WHERE day<o.day)
               WHERE o.day<=? ORDER BY o.day,o.player"""
    previous = {}
    for day, pid, trade, club, source, raw, saved in db.execute(query, (today,)):
        last = previous.get(pid)
        previous[pid] = day
        if not raw or (last and last > saved):
            continue
        row = json.loads(gzip.decompress(raw))
        if trade != row["trade"] or (trade and (club == row["origin"] or source != row["origin"])):
            continue
        results[trade].append((date.fromisoformat(day), {k: measure(r, club) for k, r in row["models"].items()}))
    def summary(trade, boost, window):
        subset = [scores for day, scores in results[trade]
                  if not window or (date.fromisoformat(today)-day).days < window]
        values = []
        for key in MARKETS[trade]:
            samples = [s[key + ("+" if boost else "")] for s in subset]
            values.append([round(sum(col)/len(samples), 6) for col in zip(*samples)] if samples else [])
        return [len(subset), values]
    return [days[0][0], days[-1][0], len(days), *days[-1][1:],
            [[summary(t, b, w) for w in WINDOWS] for t, b in ((0,0),(0,1),(1,0))]]


def attach(snapshot, root):
    path = database(root)
    if not path.exists():
        return
    with closing(sqlite3.connect(path)) as db:
        if not db.execute("SELECT 1 FROM sqlite_master WHERE name='days'").fetchone():
            return
        data = report(db, snapshot["refresh"]["asOf"])
        if data:
            snapshot["prospective"] = data


def validate(data):
    start, end, count, free, trades, markets = data
    if (date.fromisoformat(start) > date.fromisoformat(end) or len(markets) != 3
            or any(type(n) is not int or n < 0 for n in (count, free, trades))):
        raise ValueError("Invalid archive coverage")
    for i, periods in enumerate(markets):
        if len(periods) != len(WINDOWS):
            raise ValueError("Invalid archive periods")
        for n, table in periods:
            if type(n) is not int or n < 0 or len(table) != len(MARKETS[i == 2]):
                raise ValueError("Unexpected archive models")
            for row in table:
                if len(row) != (4 if n else 0) or any(type(v) not in (float, int) or
                        not 0 <= v <= (1 if j < 3 else 30) for j, v in enumerate(row)):
                    raise ValueError("Invalid archive scores")


def audit(db, day):
    revision, expected, blob, free, trades = db.execute(
        "SELECT revision,digest,context,free,trades FROM days WHERE day=?", (day,)).fetchone()
    digest = hashlib.sha256(blob)
    context = json.loads(gzip.decompress(blob))
    count = 0
    for pid, payload in db.execute(
            "SELECT player,payload FROM predictions WHERE day=? ORDER BY CAST(player AS TEXT)", (day,)):
        digest.update(encode(str(pid)))
        digest.update(payload)
        count += 1
    if count != free + trades or digest.hexdigest() != expected:
        raise ValueError(f"Archive integrity check failed for {day}")
    return dict(day=day, revision=revision, clubs=len(context["clubs"]),
                depth=sum(len(c["depth"]) for c in context["clubs"].values()),
                free=free, trades=trades, sha256=expected)


if __name__ == "__main__":
    path = database(ROOT / "data")
    with closing(sqlite3.connect(path.as_uri() + "?mode=ro", uri=True)) as connection:
        for (stamp,) in connection.execute("SELECT day FROM days ORDER BY day"):
            print(json.dumps(audit(connection, stamp)))
