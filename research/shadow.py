"""Private challenger forecasts. Nothing in this module enters the public snapshot."""
import argparse
from collections import defaultdict
from contextlib import closing
from datetime import datetime, timezone
import gzip
import hashlib
import json
import math
import sqlite3
import subprocess

from prospective import ROOT, SLUGS, audit, compress, database, measure, pacific_today

VERSION = "signings-v1"
STAGES = "two-stage-v1"
VACANCY = "vacancy-v1"
COMPETITION = "competition-v1"
PREFERENCES = "preferences-v1"
OPENINGS = "dated-openings-v1"


def normalize(weights):
    total = sum(weights.values())
    if not math.isfinite(total) or total <= 0 or any(v <= 0 for v in weights.values()):
        raise ValueError("Invalid shadow weights")
    return sorted([[c, v/total] for c, v in weights.items()], key=lambda r: (-r[1], r[0]))


def priced(features, price):
    tier = min(3, (price-10)/10) if price else 0
    for inputs in features:
        x = inputs[:25]
        x[4], x[5], x[7] = x[3]*tier, x[3]*int(bool(price)), x[6]*tier
        yield x


def challengers(row, params, features, price):
    clubs = params["clubs"]
    if row["origin"] not in clubs or len(features) != len(clubs):
        raise ValueError("Missing shadow input")
    scores = {}
    for club, x in zip(clubs, priced(features, price)):
        z = sum(v*w for v, w in zip(x, params["joint"], strict=True))
        scores[club] = math.exp(z + params["intercept"] * (club == row["origin"]))
    volume = dict(zip(clubs, params["residual"], strict=True))
    exposure = dict(zip(clubs, params["exposure"], strict=True))
    output = {}
    for name in ("combined", "combined+"):
        base = dict(row["models"][name])
        if set(base) != set(clubs):
            raise ValueError("Incomplete baseline")
        for label, v, e in (("volume", 1, 0), ("exposure", 0, .5), ("both", 1, .5)):
            output[name+"/"+label] = normalize({
                c: base[c] * math.exp(v*volume[c] - e*exposure[c]) for c in clubs})
    plain = dict(row["models"]["combined"])
    boosted = dict(row["models"]["combined+"])
    for fraction in (.25, .5):
        output[f"return-{fraction}/volume"] = normalize({
            c: plain[c]**(1-fraction) * boosted[c]**fraction * math.exp(volume[c]) for c in clubs})
    output["joint"] = normalize(scores)
    output["joint/volume"] = normalize({c: scores[c]*math.exp(volume[c]) for c in clubs})
    return output


def store_day(db, day, revision, digest, params_hash, records, version=VERSION):
    blob = compress(records)
    checksum = hashlib.sha256(blob).hexdigest()
    with db:
        return db.execute("""INSERT OR IGNORE INTO runs VALUES (?,?,?,?,?,?,?,?)""",
                          (day, version, datetime.now(timezone.utc).isoformat(), revision,
                           digest, params_hash, checksum, blob)).rowcount


def initialize(private):
    private.execute("""CREATE TABLE IF NOT EXISTS runs(
        day TEXT, version TEXT, captured TEXT, revision TEXT, baseline TEXT,
        params TEXT, checksum TEXT, payload BLOB, PRIMARY KEY(day,version))""")


def capture(public, private, root, snapshot, version=VERSION):
    day = snapshot["refresh"]["asOf"]
    season = snapshot["season"]
    if day != pacific_today().isoformat():
        raise ValueError("Cannot backfill a shadow forecast")
    initialize(private)
    if private.execute("SELECT 1 FROM runs WHERE day=? AND version=?", (day, version)).fetchone():
        return
    info = audit(public, day)
    context = public.execute("SELECT context FROM days WHERE day=?", (day,)).fetchone()[0]
    context = json.loads(gzip.decompress(context))
    if context["refresh"]["completedAt"] != snapshot["refresh"]["completedAt"]:
        raise ValueError("Current feed is not the frozen refresh")
    folder = root / "backtest/history"
    prefix = {VERSION: "shadow", STAGES: "two-stage", VACANCY: "vacancy", COMPETITION: "competition",
              PREFERENCES: "preferences", OPENINGS: "vacancy"}[version]
    raw = (folder / f"{prefix}-{season}.json").read_bytes()
    params = json.loads(raw)
    landing = (folder / f"landing-{season}.json").read_bytes()
    if (params["source"] != hashlib.sha256(landing).hexdigest() or params["season"] != season
            or params["clubs"] != sorted(SLUGS)):
        raise ValueError("Rebuild shadow parameters for this exact landing model")
    if version == OPENINGS:
        from dated_openings import forecasts
        controls = load_day(public, private, day, VACANCY)
        if controls is None:
            raise ValueError("Missing frozen rolling forecasts")
        records = forecasts(params, day, context, controls)
        for pid, payload in public.execute("SELECT player,payload FROM predictions WHERE day=?", (day,)):
            row = json.loads(gzip.decompress(payload))
            if not row["trade"] and (str(pid) not in records or params["roster"][str(pid)][0] != row["origin"]):
                raise ValueError("Dated projection origin mismatch")
        return finish_capture(private, day, version, info, raw, records)
    if version in (VACANCY, COMPETITION):
        from office import matching_stage
        from vacancies import transactions
        if version == COMPETITION:
            from competition import forecast
        else:
            from vacancies import forecast
        events = transactions(matching_stage(snapshot, root), season)
        controls = load_day(public, private, day, VACANCY if version == COMPETITION else STAGES)
        if controls is None:
            raise ValueError("Missing same-day return probabilities")
    if version == PREFERENCES:
        from preferences import forecast as adjust
        controls = load_day(public, private, day, COMPETITION)
        if controls is None:
            raise ValueError("Missing same-day market controls")
    profiles = json.loads(landing)[2]
    prices = {p["id"]: p["forecast"]["price"] for p in snapshot["players"] if p.get("forecast") and p["free"]}
    records = {}
    for pid, payload in public.execute("SELECT player,payload FROM predictions WHERE day=?", (day,)):
        row = json.loads(gzip.decompress(payload))
        if row["trade"]:
            continue
        origin, inputs = profiles[str(pid)]
        if origin != row["origin"]:
            raise ValueError("Inconsistent player origin")
        if version == PREFERENCES:
            records[str(pid)] = adjust(params, pid, prices[pid], origin, controls[str(pid)])
        elif version in (VACANCY, COMPETITION):
            records[str(pid)] = forecast(params, events, context, day, pid, prices[pid],
                                         list(priced(inputs, prices[pid])), origin, controls[str(pid)])
        elif version == STAGES:
            from two_stage import variants
            records[str(pid)] = variants(params, params["clubs"], origin, list(priced(inputs, prices[pid])),
                                         params["players"][str(pid)], row["models"]["combined"])
        else:
            records[str(pid)] = challengers(row, params, inputs, prices[pid])
    return finish_capture(private, day, version, info, raw, records)


def finish_capture(private, day, version, info, raw, records):
    if len(records) != info["free"] or day != pacific_today().isoformat():
        raise ValueError("Incomplete shadow day")
    revision = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
    store_day(private, day, revision, info["sha256"], hashlib.sha256(raw).hexdigest(), records, version)


def load_day(public, private, day, version=VERSION):
    record = private.execute("SELECT baseline,checksum,payload FROM runs WHERE day=? AND version=?",
                             (day, version)).fetchone()
    if not record:
        return None
    baseline, checksum, blob = record
    if (hashlib.sha256(blob).hexdigest() != checksum or
            public.execute("SELECT digest FROM days WHERE day=?", (day,)).fetchone() != (baseline,)):
        raise ValueError("Shadow forecast checksum or baseline mismatch")
    return json.loads(gzip.decompress(blob))


def metrics(ranking, club):
    return measure(ranking, club) + [-math.log(dict(ranking)[club])]


def evaluate(public, private, today):
    from prospective import eligible_moves

    totals = defaultdict(lambda: defaultdict(list))
    missing = 0
    last = None
    for day, saved, pid, trade, dest, source, row in eligible_moves(public, today):
        if trade:
            continue
        if last != saved:
            batch = load_day(public, private, saved)
            last = saved
        if batch is None:
            missing += 1
            continue
        predictions = {name: row["models"][name] for name in ("combined", "combined+")}
        predictions.update(batch[str(pid)])
        for name, ranking in predictions.items():
            scores = metrics(ranking, dest)
            for group in ("all", "returned" if dest == row["origin"] else "changed"):
                totals[group][name].append(scores)
    return totals, missing


def concentration(public, day, batch):
    from destinations import CODES

    labels = {v: k for k, v in CODES.items()}
    picks = defaultdict(lambda: defaultdict(float))
    shares = defaultdict(lambda: defaultdict(float))
    for pid, blob in public.execute("SELECT player,payload FROM predictions WHERE day=?", (day,)):
        if str(pid) not in batch:
            continue
        row = json.loads(gzip.decompress(blob))
        models = {k: row["models"][k] for k in ("combined", "combined+")}
        for model, ranking in {**models, **batch[str(pid)]}.items():
            tied = sum(p == ranking[0][1] for _, p in ranking)
            for club, p in ranking:
                shares[model][club] += p
                if p == ranking[0][1]:
                    picks[model][club] += 1/tied
    lines = ["## Latest concentration",
             "First picks split ties. Mean share averages the leading club's weight over all candidates.",
             "| Model | Most first picks | First picks | Share of picks | Mean share | Angels first picks |",
             "|---|---|---:|---:|---:|---:|"]
    for key, counts in picks.items():
        leader = max(counts, key=counts.get)
        n = len(batch)
        lines.append(f"| {key} | {labels[leader]} | {counts[leader]:.1f} | {counts[leader]/n:.1%} | "
                     f"{shares[key][leader]/n:.1%} | {counts[108]:.1f} |")
    return lines


def report(public, private, today):
    dates = private.execute("SELECT COUNT(*),MAX(day) FROM runs WHERE version=? AND day<=?",
                            (VERSION, today)).fetchone()
    if not dates[0]:
        raise ValueError("No shadow forecasts saved")
    batch = load_day(public, private, dates[1])
    totals, missing = evaluate(public, private, today)
    lines = [f"# Private signing comparison · {VERSION}",
             f"Through {today} · {dates[0]} snapshot{'s' if dates[0] != 1 else ''} · latest {dates[1]} · {len(batch)} free agents",
             f"Excluded {missing} eligible signings with no matching shadow day.",
             "Only prior-day or earlier forecasts count. All models use the same signings.",
             "Combined+ includes return advantage. Lower mean rank and log loss are better."]
    if batch:
        lines.extend(concentration(public, dates[1], batch))
    for group in ("all", "changed", "returned"):
        n = len(totals[group]["combined"])
        lines.append(f"## {group.title()} · {n} signing{'s' if n != 1 else ''}")
        if not n:
            lines.append("Waiting for eligible signings.")
            continue
        lines.append("| Model | First | Top 5 | Top 10 | Mean rank | Log loss |")
        lines.append("|---|---:|---:|---:|---:|---:|")
        for name, rows in totals[group].items():
            first, five, ten, rank, loss = [sum(col)/n for col in zip(*rows)]
            lines.append(f"| {name} | {first:.2%} | {five:.2%} | {ten:.2%} | {rank:.2f} | {loss:.4f} |")
    return "\n\n".join(lines).replace("|\n\n|", "|\n|") + "\n"


def version_report(public, private, today):
    """Keep model families and parameter revisions separate across months."""
    from prospective import eligible_moves

    runs = defaultdict(list)
    for stamp, version, params in private.execute(
            "SELECT day, version, params FROM runs WHERE day<=? ORDER BY day,version", (today,)):
        runs[stamp].append((version, params))
    groups = defaultdict(list)
    previous, batches = None, []
    for day, saved, pid, trade, club, _, _ in eligible_moves(public, today):
        if trade:
            continue
        if previous != saved:
            batches = [(v, h, load_day(public, private, saved, v)) for v, h in runs[saved]]
            previous = saved
        for version, params, batch in batches:
            for name, ranking in batch.get(str(pid), {}).items():
                groups[day[:7], version, params, name].append(metrics(ranking, club))
    lines = ["# Private model performance by move month", "",
             "Only the latest eligible forecast before the signing counts. Different runs may cover different moves.",
             "", "| Month | Release | Parameters | Model | N | Top 1 | Top 5 | Top 10 | Rank | Log loss |",
             "|---|---|---|---|---:|---:|---:|---:|---:|---:|"]
    for (month, version, params, name), rows in sorted(groups.items()):
        first, five, ten, rank, loss = [sum(col)/len(rows) for col in zip(*rows)]
        lines.append(f"| {month} | {version} | {params[:12]} | {name} | {len(rows)} | "
                     f"{first:.2%} | {five:.2%} | {ten:.2%} | {rank:.2f} | {loss:.4f} |")
    if not groups:
        lines.append("\nWaiting for the first eligible signing.")
    lines.append("\n## Frozen runs\n")
    for version, params, start, end, count in private.execute(
            "SELECT version,params,min(day),max(day),count(*) FROM runs WHERE day<=? "
            "GROUP BY version,params ORDER BY version,min(day)", (today,)):
        lines.append(f"- {version} · {params[:12]} · {start} through {end} · {count} days")
    return "\n".join(lines)+"\n"


def write_report(path, text):
    temp = path.with_suffix(".md.part")
    temp.write_text(text, encoding="utf8")
    temp.replace(path)


def run(root, snapshot=None):
    path = root / "shadow.sqlite3"
    today = pacific_today().isoformat()
    with closing(sqlite3.connect(database(root).as_uri()+"?mode=ro", uri=True)) as public:
        with closing(sqlite3.connect(path if snapshot else path.as_uri()+"?mode=ro", uri=True)) as private:
            if not snapshot:
                print(report(public, private, today))
                return
            capture(public, private, root, snapshot)
            write_report(root/"shadow-report.md", report(public, private, today))
            from two_stage import report as stage_report
            capture(public, private, root, snapshot, STAGES)
            write_report(root/"two-stage-report.md", stage_report(public, private, today, snapshot))
            capture(public, private, root, snapshot, VACANCY)
            write_report(root/"vacancy-report.md", stage_report(public, private, today, snapshot, VACANCY))
            capture(public, private, root, snapshot, COMPETITION)
            from competition import impacts
            summary = stage_report(public, private, today, snapshot, COMPETITION)
            batch = load_day(public, private, today, COMPETITION)
            write_report(root/"competition-report.md", summary + impacts(root, snapshot, batch))
            capture(public, private, root, snapshot, PREFERENCES)
            write_report(root/"preferences-report.md", stage_report(public, private, today, snapshot, PREFERENCES))
            try:
                capture(public, private, root, snapshot, OPENINGS)
                from dated_openings import demand_report
                from office import matching_stage
                from vacancies import transactions
                summary = stage_report(public, private, today, snapshot, OPENINGS)
                blob = public.execute("SELECT context FROM days WHERE day=?", (today,)).fetchone()[0]
                season = snapshot["season"]
                params = json.loads((root/f"backtest/history/vacancy-{season}.json").read_bytes())
                names = {str(p["id"]): p["name"].replace("|"," ") for p in snapshot["players"]
                         if p.get("free") and p.get("forecast")}
                brief = demand_report(json.loads(gzip.decompress(blob)), today, params,
                                      load_day(public, private, today, OPENINGS), names,
                                      transactions(matching_stage(snapshot, root), season))
                write_report(root/"openings-report.md", summary+brief)
            finally:
                write_report(root/"model-versions.md", version_report(public, private, today))
    print("Saved private signing research reports in data/")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--capture-today", action="store_true", help="Initialize or retry today's private run")
    if parser.parse_args().capture_today:
        from run_daily import checked_snapshot
        run(ROOT/"data", checked_snapshot())
    else:
        run(ROOT/"data")
