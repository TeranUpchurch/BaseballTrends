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
import time
from email.utils import parsedate_to_datetime
from urllib.error import HTTPError

from fetch_current import fetch
from refresh_daily import SLUGS, next_data, pacific_today

ROOT = Path(__file__).resolve().parents[1]
METHODS = ("combined", "control", "package", "glove", "winter", "scout", "signals", "committee", "base")
MARKETS = ([m for m in METHODS if m not in ("control", "package")], list(METHODS))
WINDOWS = (0, 30, 90)


# Increment the affected model when features, fitting or calibration change.
# Seasons distinguish scheduled refits. A return-bonus revision affects only '+'.
RELEASES = {
    "combined": 1, "control": 1, "package": 1, "glove": 1, "winter": 1,
    "scout": 1, "signals": 1, "committee": 1, "base": 1,
}
BONUS_RELEASE = 1


def model_versions(season):
    return [[int(season)*10000 + RELEASES[k]*100 + (BONUS_RELEASE if market == 1 else 0)
             for k in MARKETS[market == 2]] for market in range(3)]


def version_history(db, today, samples):
    # Zero means the original archive did not record an explicit version.
    legacy = [[0]*len(MARKETS[i == 2]) for i in range(3)]
    epochs, index = [], {}
    for day, blob in db.execute("SELECT day,context FROM days WHERE day<=? ORDER BY day", (today,)):
        versions = json.loads(gzip.decompress(blob)).get("modelVersions", legacy)
        if not epochs or epochs[-1][1] != versions:
            epochs.append([day, versions])
        index[day] = len(epochs)-1
    groups = {}
    for day, saved, trade, scores in samples:
        for market in ([2] if trade else [0, 1]):
            key = (market, index[saved], day[:7])
            groups.setdefault(key, []).append(scores)
    records = []
    for (market, epoch, month), rows in sorted(groups.items()):
        means = []
        for model in MARKETS[market == 2]:
            key = model + ("+" if market == 1 else "")
            cols = zip(*(r[key][:4] for r in rows))
            means.append([round(sum(col)/len(rows), 6) for col in cols])
        records.append([market, epoch, month, len(rows), means])
    return [epochs, records]


def validate_versions(history, start, end, markets):
    epochs, records = history
    if not epochs or epochs[0][0] != start:
        raise ValueError("Missing version coverage")
    prev = ""
    for stamp, versions in epochs:
        if not prev < stamp <= end or date.fromisoformat(stamp).isoformat() != stamp or len(versions) != 3:
            raise ValueError("Invalid version dates")
        prev = stamp
        for i, items in enumerate(versions):
            if len(items) != len(MARKETS[i == 2]) or any(type(v) is not int or
                    (v != 0 and not 20000000 <= v < 22000000) for v in items):
                raise ValueError("Invalid model version")
    totals = [0]*3
    seen = set()
    for market, epoch, month, n, means in records:
        if (type(market) is not int or market not in range(3) or type(epoch) is not int or
                not 0 <= epoch < len(epochs) or type(n) is not int or n <= 0 or
                not epochs[epoch][0][:7] <= month <= end[:7] or
                date.fromisoformat(month+"-01").isoformat()[:7] != month or
                (market, epoch, month) in seen or len(means) != len(MARKETS[market == 2])):
            raise ValueError("Invalid version cohort")
        seen.add((market, epoch, month))
        totals[market] += n
        for row in means:
            if len(row) != 4 or any(type(v) not in (int, float) or
                    not (0 <= v <= 1 if j < 3 else 1 <= v <= 30) for j, v in enumerate(row)):
                raise ValueError("Invalid version scores")
    if totals != [m[0][0] for m in markets]:
        raise ValueError("Version samples disagree with scored archive")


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


def throttle_until(header, now):
    """Retry-After may be seconds or an HTTP date. Back off at least two minutes."""
    value = (header or "").strip()
    try:
        when = now + int(value) if value.isdecimal() else parsedate_to_datetime(value).timestamp()
        return max(now + 120, when)
    except (TypeError, ValueError, OverflowError, OSError):
        return now + 120


def download_depth(folder):
    """Pace this source as one queue. Preserve completed files and cooldown across retries."""
    marker = folder / ".depth-retry-after"
    remaining = [(f"depth-{club}.html", "https://www.fangraphs.com/roster-resource/depth-charts/" + slug)
                 for club, slug in SLUGS.items() if not (folder / f"depth-{club}.html").is_file()]
    for index, job in enumerate(remaining):
        if index:
            time.sleep(2)
        if marker.is_file():
            delay = math.ceil(float(marker.read_text(encoding="ascii")) - time.time())
            if delay > 300:
                raise RuntimeError(f"Depth charts paused by source. Retry in {delay} seconds.")
            if delay > 0:
                time.sleep(delay)
        try:
            error = fetch(folder, job, propagate_throttle=True)
        except HTTPError as exc:
            if exc.code != 429:
                raise
            exc.close()
            now = time.time()
            until = throttle_until(exc.headers.get("Retry-After") if exc.headers else None, now)
            temp = marker.with_suffix(".part")
            temp.write_text(str(until), encoding="ascii")
            temp.replace(marker)
            raise RuntimeError(f"{job[0]}: HTTP 429. Pause depth charts for {math.ceil(until-now)} seconds.") from exc
        if error:
            raise RuntimeError(error)


def inputs(snapshot, stage, folder):
    download_depth(folder)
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
        context["modelVersions"] = model_versions(snapshot["season"])
        # Supplemental offer research cannot block daily publication.
        try:
            from offer_archive import board, validate as validate_board
            proposal_data = board(snapshot)
            validate_board(proposal_data)
            encode(proposal_data)
            context["offerBoard"] = proposal_data
        except Exception as exc:
            print(f"WARNING: no offer board for this capture ({type(exc).__name__})")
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


def latest_consensus(db, day):
    """A tied first place abstains. A majority must beat half of all models."""
    from collections import Counter

    votes = [Counter(), Counter(), Counter()]
    clear = [Counter(), Counter(), Counter()]
    for (payload,) in db.execute("SELECT payload FROM predictions WHERE day=?", (day,)):
        row = json.loads(gzip.decompress(payload))
        for index in ([2] if row["trade"] else [0, 1]):
            picks, leads = Counter(), Counter()
            keys = MARKETS[row["trade"]]
            for key in keys:
                ranking = row["models"][key + ("+" if index == 1 else "")]
                if ranking[0][1] > ranking[1][1]:
                    picks[ranking[0][0]] += 1
                    if ranking[0][1] - ranking[1][1] >= .005 - 1e-12:
                        leads[ranking[0][0]] += 1
            for club, count in picks.items():
                if count * 2 > len(keys):
                    votes[index][club] += 1
                    if leads[club] * 2 > len(keys):
                        clear[index][club] += 1
    return [[[club, n, clear[i][club]] for club, n in sorted(tally.items(), key=lambda item: (-item[1], item[0]))]
            for i, tally in enumerate(votes)]


def diagnostic(samples, baseline):
    """Paired top-one credit by deal and reliability of the leading choice."""
    from collections import defaultdict

    groups = defaultdict(list)
    bins = [[], [], [], []]
    for (deal, scores), (_, reference) in zip(samples, baseline):
        groups[deal].append(scores[0] - reference[0])
        top = scores[4]
        bins[sum(top >= edge for edge in (.05, .1, .2))].append((top, scores[0]))
    n = len(samples)
    gap = sum(map(sum, groups.values())) / n if n else 0
    # Cluster-robust SE of the paired mean. Avoid intervals on sparse results.
    radius = None
    g = len(groups)
    if g >= 30 and sum(any(x != 0 for x in rows) for rows in groups.values()) >= 10:
        residual = sum((sum(rows) - len(rows)*gap)**2 for rows in groups.values())
        radius = round(1.96 * math.sqrt(residual*g/(g-1)) / n, 6)
    return [g, round(gap, 6), radius,
            [[len(rows), *[round(sum(col)/len(rows), 6) for col in zip(*rows)]] for rows in bins]]


def eligible_moves(db, today):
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
        yield day, saved, pid, trade, club, source, row


def report(db, today):
    days = db.execute("SELECT day, free, trades FROM days WHERE day<=? ORDER BY day", (today,)).fetchall()
    if not days:
        return None
    results = [[], []]
    samples_by_day = []
    for day, saved, pid, trade, club, source, row in eligible_moves(db, today):
        deal = (day, min(source, club), max(source, club)) if trade else (day, pid)
        scores = {k: measure(r, club) + [r[0][1]] for k, r in row["models"].items()}
        results[trade].append((date.fromisoformat(day), deal, scores))
        samples_by_day.append((day, saved, trade, scores))
    today_date = date.fromisoformat(today)
    def summary(trade, boost, window):
        subset = [(deal, scores) for day, deal, scores in results[trade]
                  if not window or (today_date-day).days < window]
        values, diagnostics = [], []
        baseline = [(deal, s["control" if trade else "combined"]) for deal, s in subset]
        for key in MARKETS[trade]:
            rows = [(deal, s[key + ("+" if boost else "")]) for deal, s in subset]
            samples = [scores[:4] for _, scores in rows]
            values.append([round(sum(col)/len(samples), 6) for col in zip(*samples)])
            diagnostics.append(diagnostic(rows, baseline))
        return [len(subset), values, diagnostics]
    return [days[0][0], days[-1][0], len(days), *days[-1][1:],
            [[summary(t, b, w) for w in WINDOWS] for t, b in ((0,0),(0,1),(1,0))],
            latest_consensus(db, days[-1][0]), version_history(db, today, samples_by_day)]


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
            if "players" in snapshot:
                from player_history import history
                ids = {str(p["id"]) for p in snapshot["players"] if p.get("discoverable")}
                snapshot["forecastHistory"] = history(db, snapshot["refresh"]["asOf"], root/"forecast-history", ids)


def validate(data):
    start, end, count, free, trades, markets, consensus, *extra = data
    if extra:
        history, = extra
        validate_versions(history, start, end, markets)
    if (date.fromisoformat(start) > date.fromisoformat(end) or len(markets) != 3
            or any(type(n) is not int or n < 0 for n in (count, free, trades))):
        raise ValueError("Invalid archive coverage")
    def number(v, lower, upper):
        return type(v) in (int, float) and lower <= v <= upper

    if len(consensus) != 3:
        raise ValueError("Invalid consensus markets")
    for tally, limit in zip(consensus, (free, free, trades)):
        if (any(type(c) is not int or c not in SLUGS or type(n) is not int or n < 1
                or type(k) is not int or not 0 <= k <= n for c, n, k in tally)
                or sum(n for _, n, _ in tally) > limit):
            raise ValueError("Invalid consensus counts")
    for i, periods in enumerate(markets):
        if len(periods) != len(WINDOWS):
            raise ValueError("Invalid archive periods")
        for n, table, diagnostics in periods:
            if type(n) is not int or n < 0 or len(table) != len(MARKETS[i == 2]):
                raise ValueError("Unexpected archive models")
            if len(diagnostics) != len(table):
                raise ValueError("Missing calibration results")
            for groups, gap, radius, bins in diagnostics:
                if (type(groups) is not int or not 0 <= groups <= n or not number(gap, -1, 1)
                        or (radius is not None and not number(radius, 0, 3)) or len(bins) != 4):
                    raise ValueError("Invalid paired results")
                for size, *rates in bins:
                    if (type(size) is not int or size < 0 or len(rates) != (2 if size else 0)
                            or any(not number(v, 0, 1) for v in rates)):
                        raise ValueError("Invalid calibration band")
                if sum(b[0] for b in bins) != n:
                    raise ValueError("Calibration sample mismatch")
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
