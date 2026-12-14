"""Build and validate a season archive without importing biographies or raw API objects."""
from collections import defaultdict
import json
from pathlib import Path
import re

LEAGUES = {11: ("INT", "PCL"), 12: ("EAS", "TEX", "SOU"), 13: ("SAL", "MID", "NWL"),
           14: ("FSL", "CAR", "CAL"), 16: ("DSL", "ACL", "FCL")}
POSITIONS = {"P", "1B", "3B", "RF", "CF", "LF", "DH", "C", "SS", "2B"}
FIELDS = set("""fielding rangeFactorPer9Inn triplePlays assists passedBall rangeFactorPerGame errors
games throwingErrors innings doublePlays catcherERA putOuts chances age airOuts atBats atBatsPerHomeRun avg babip baseOnBalls catchersInterference
caughtStealing caughtStealingPercentage doubles gamesPlayed groundIntoDoublePlay groundOuts
groundOutsToAirouts hitByPitch hits homeRuns intentionalWalks leftOnBase numberOfPitches obp ops
plateAppearances rbi runs sacBunts sacFlies slg stolenBasePercentage stolenBases strikeOuts totalBases
triples balks battersFaced blownSaves completeGames earnedRuns era gamesFinished gamesPitched
gamesStarted hitBatsmen hitsPer9Inn holds homeRunsPer9 inheritedRunners inheritedRunnersScored
inningsPitched losses outs pickoffs pitchesPerInning runsScoredPer9 saveOpportunities saves shutouts
strikePercentage strikeoutWalkRatio strikeoutsPer9Inn strikes walksPer9Inn whip wildPitches
winPercentage wins""".split())


def build(folder, season):
    lines = defaultdict(list)
    for year in (season, season - 1):
        for sport, leagues in LEAGUES.items():
            for side in ("hitting", "pitching", "fielding"):
                path = folder / f"{year}-{sport}-{side}.json"
                data = json.loads(path.read_bytes())["stats"][0]
                rows = data["splits"]
                if len(rows) != data["totalSplits"] or {r["league"]["name"] for r in rows} != set(leagues):
                    raise ValueError(f"Incomplete league coverage in {path.name}")
                seen = set()
                for row in rows:
                    pid = row["player"]["id"]
                    kind = row["position"]["abbreviation"] if side == "fielding" else side
                    if (pid, kind) in seen or int(row["season"]) != year or row["sport"]["id"] != sport:
                        raise ValueError(f"Unexpected season line in {path.name}")
                    seen.add((pid, kind))
                    lines[str(pid)].append([year, sport, row["league"]["name"], kind, row["stat"]])
    validate(lines, season)
    return lines


def validate(lines, season):
    for pid, rows in lines.items():
        if not re.fullmatch("[0-9]{1,8}", pid):
            raise ValueError("Invalid player ID")
        for year, sport, league, side, stats in rows:
            if (year not in (season, season - 1) or league not in LEAGUES[sport]
                    or side not in POSITIONS | {"hitting", "pitching"} or set(stats) - FIELDS):
                raise ValueError("Unexpected minor league fields")
            for key, value in stats.items():
                if value is not None and (type(value) not in (str, float, int)
                                          or not re.fullmatch(r"[0-9.\-]{1,12}", str(value))):
                    raise ValueError(f"Review minor league value for {key}")


def attach(snapshot, root):
    season = snapshot["season"]
    path = root / "lab" / f"minors-{season}.json"
    if not path.exists():
        return
    lines = json.loads(path.read_bytes())
    validate(lines, season)
    archive = {}
    for player in snapshot["players"]:
        key = str(player["id"])
        if key not in lines or not player.get("discoverable"):
            continue
        archive[key] = lines[key]
        player["minorHistory"] = True
        if player["level"] == "Rookie":
            family = "hitting" if player["role"] == "Hitter" else "pitching"
            for year, sport, league, side, _ in lines[key]:
                if year == player.get("performanceYear") and sport == 16 and side == family:
                    player["rookieLeague"] = league
    snapshot["minorLines"] = archive


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1] / "data"
    archive = build(root / "backtest" / "history", 2026)
    print(len(archive), "players,", sum(map(len, archive.values())), "season lines")
    (root / "lab" / "minors-2026.json").write_text(json.dumps(archive, separators=(",", ":")))
