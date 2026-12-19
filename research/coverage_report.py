"""Dated private roster coverage. Store counts only, never player or browser data."""
from collections import Counter, defaultdict
from datetime import date
import argparse
import json
from pathlib import Path
from statistics import median
from tempfile import NamedTemporaryFile

from refresh_daily import SLUGS

ROOT = Path(__file__).resolve().parents[1]
SCHEMA = 1
MEASURES = ("stats", "ranks", "fg", "minorHistory", "forecast", "salary")
TRACKING = {"Hitter": ("decisions", "quality", "zonecontact", "defense"),
            "Pitcher": ("fastball", "extensionAll", "arm", "shape_FF")}
LEVELS = ("MLB", "AAA", "AA", "High-A", "Single-A", "ACL", "FCL", "DSL",
          "Rookie", "Unrated", "NPB", "KBO")


def check_rosters(snapshot):
    days = snapshot["dates"]
    if (not days or days != sorted(set(days)) or any(date.fromisoformat(d).isoformat() != d for d in days)
            or days[-1] != snapshot["refresh"]["asOf"] or days[-1] != snapshot["transactionCoverage"]["asOf"]
            or snapshot["season"] != snapshot["refresh"]["performanceSeason"]):
        raise ValueError("Inconsistent season or roster dates")
    clubs = set(SLUGS)
    if set(map(int, snapshot["orgs"])) != clubs or len(snapshot["orgs"]) != 30:
        raise ValueError("Unexpected MLB organization set")
    if not snapshot["players"] or not any(p["discoverable"] for p in snapshot["players"]):
        raise ValueError("No discoverable player profiles")
    seen = set()
    for section in ("players", "internationalPlayers"):
        for p in snapshot[section]:
            identity = (p["id"], p["role"])
            if identity in seen:
                raise ValueError("Repeated player-role identity")
            seen.add(identity)
            if (len(p["members"]) != len(days) or p["members"][-1] != p["org"]
                    or any(c is not None and c not in clubs for c in p["members"])):
                raise ValueError("Inconsistent roster history")
            if (p["free"] and p["org"] is not None or
                    section == "players" and bool(p["activeRoster"]) != (p["org"] is not None)):
                raise ValueError("Conflicting availability")
            if section == "players" and p["discoverable"] != bool(p["activeRoster"] or p["free"]):
                raise ValueError("Conflicting directory status")
            if p["discoverable"] and p.get("marketStatus") in {"retired", "restricted", "other_contract"}:
                raise ValueError("Inactive profile shown")
    for t in snapshot["transactions"]:
        a, b = t["fromOrg"], t["toOrg"]
        if any(c is not None and c not in clubs for c in (a, b)):
            raise ValueError("Unknown transaction club")
        if t["type"] == "Trade" and a is not None and a == b:
            raise ValueError("Trade to same club")


def summarize(snapshot):
    check_rosters(snapshot)
    season = snapshot["season"]
    rows = defaultdict(Counter)
    for section in ("players", "internationalPlayers"):
        source = "directory" if section == "players" else "international"
        for p in snapshot[section]:
            if not p["discoverable"]:
                continue
            level = p.get("rookieLeague") or p["level"]
            role = p["role"]
            if level not in LEVELS or role not in ("Hitter", "Starter", "Reliever", "Unknown"):
                raise ValueError("Review new level or role before grouping")
            row = rows["/".join((source, level, role))]
            row["profiles"] += 1
            year = p.get("performanceYear")
            row["prior"] += int(bool(year and year < season))
            row["unknown_year"] += int(not year)
            for key in MEASURES:
                row[key] += int(bool(p.get(key)))
            tracking = p.get("tracking") or {}
            for key in TRACKING.get(role, TRACKING["Pitcher"] if role != "Unknown" else ()):
                row[key] += int(bool(tracking.get(key)))
    return dict(schema=SCHEMA, day=snapshot["dates"][-1], season=season,
                groups={k: dict(v) for k, v in sorted(rows.items())})


def alerts(current, history):
    """Look for major drops relative to comparable earlier snapshots."""
    prior = {d["day"]: d["groups"] for d in history if d["schema"] == SCHEMA
             and d["season"] == current["season"] and d["day"] < current["day"]}
    baseline = [prior[d] for d in sorted(prior)[-7:]]
    flags = []
    for group in sorted(set().union(*baseline)):
        past = [s[group] for s in baseline if group in s and s[group]["profiles"] >= 20]
        if len(past) < 3:
            continue
        row = current["groups"].get(group, {})
        n = row.get("profiles", 0)
        expected = median(r["profiles"] for r in past)
        if n < .8 * expected:
            flags.append(f"{group} profiles {expected:g} → {n}")
        if n < 20:
            continue
        for key, value in row.items():
            if key == "profiles":
                continue
            rate = median(r[key] / r["profiles"] for r in past)
            actual = value / n
            drop = actual - rate if key in ("prior", "unknown_year") else rate - actual
            if drop >= .1 - 1e-10:
                flags.append(f"{group} {key} {rate:.1%} → {actual:.1%}")
    return flags


def markdown(current, flags):
    lines = ["# Private profile coverage · " + current["day"], "",
             "Counts are player-role profiles. Prior indicates an earlier performance season.",
             "Each source cell shows observed / missing. A dash means the group is outside that measure.",
             "Missing includes ineligible players and unreported values. No zero performance is imputed.", "",
             "## Changes requiring review", ""]
    lines.extend(["- " + flag for flag in flags] or ["No flags or insufficient comparable history."])
    keys = MEASURES + TRACKING["Hitter"] + TRACKING["Pitcher"]
    lines.extend(["", "## Profile counts", "", "| Source / level / role | Profiles | Prior | Unknown year | "
                  + " | ".join(keys) + " |", "|---|" + "---:|" * (len(keys)+3)])
    for group, row in current["groups"].items():
        n = row["profiles"]
        cells = [f"{row[k]} / {n-row[k]}" if k in row else "—" for k in keys]
        lines.append(f"| {group} | {n} | {row['prior']} | {row['unknown_year']} | " + " | ".join(cells) + " |")
    return "\n".join(lines) + "\n"


def prior_reports(current, folder):
    history = []
    for path in sorted(folder.glob("????-??-??.json"), reverse=True):
        if path.stem >= current["day"]:
            continue
        previous = json.loads(path.read_bytes())
        if previous["season"] == current["season"] and previous["schema"] == SCHEMA:
            history.append(previous)
            if len(history) == 7:
                break
    return history


def diagnostic(root, day):
    """Read existing private coverage reports. A missing audit is never zero issues."""
    date.fromisoformat(day)
    folder = root / "coverage"
    result = {}
    try:
        report = json.loads((folder / f"{day}.json").read_bytes())
        if report["day"] != day or report["schema"] != SCHEMA or not report["groups"]:
            raise ValueError("Wrong report")
        prior = prior_reports(report, folder)
        flags = alerts(report, prior)
        def total(data, key):
            return sum(group[key] for group in data["groups"].values())
        count = total(report, "profiles")
        result["profiles"] = dict(
            status="review" if flags else "limited history" if len(prior) < 3 else "no flags",
            total=count, withStats=total(report, "stats"), fallback=total(report, "prior"),
            unknownYear=total(report, "unknown_year"), priorDays=len(prior),
            previousDay=prior[0]["day"] if prior else None,
            change=count-total(prior[0], "profiles") if prior else None, flags=flags)
    except (OSError, KeyError, TypeError, ValueError, AttributeError):
        result["profiles"] = {"status": "unavailable"}
    try:
        data = json.loads((root / "affiliate-audits" / f"{day}-affiliates.json").read_bytes())
        if data["day"] != day or not data["teams"]:
            raise ValueError("Wrong affiliate report")
        empty = sum(t["season_ids"] == 0 for t in data["teams"].values())
        absent = data["status"].get("absent", 0)
        multiple = data["multiple_parents"]
        conflicts = data.get("conflicting_current")
        state = "review" if absent or conflicts or empty else "limited audit" if conflicts is None else "no flags"
        result["affiliates"] = dict(
            status=state, teams=len(data["teams"]), empty=empty, absent=absent,
            onMultipleSourceRosters=multiple, assignedOne=data.get("multiple_resolved_one"),
            conflictingCurrent=conflicts)
    except (OSError, KeyError, TypeError, ValueError, AttributeError):
        result["affiliates"] = {"status": "unavailable"}
    return result


def record(snapshot, root):
    current = summarize(snapshot)
    folder = root / "coverage"
    folder.mkdir(exist_ok=True)
    history = prior_reports(current, folder)
    flags = alerts(current, history)
    for ext, text in [("json", json.dumps(current, sort_keys=True)), ("md", markdown(current, flags))]:
        with NamedTemporaryFile("w", dir=folder, encoding="utf8", delete=False) as f:
            f.write(text)
        Path(f.name).replace(folder / (current["day"] + "." + ext))
    return len(flags)


if __name__ == "__main__":
    from minor_lines import attach
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=ROOT / "preview/current.js")
    parser.add_argument("--data", type=Path, default=ROOT / "data")
    args = parser.parse_args()
    data = json.loads(args.source.read_text(encoding="utf8").split("=", 1)[1].strip().rstrip(";"))
    attach(data, args.source.resolve().parents[1] / "data")
    print("Coverage flags", record(data, args.data))
