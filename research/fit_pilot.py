"""Rank 2025 MLB clubs by batting similarity using Retrosheet's season ZIP."""

import argparse
import csv
import io
import json
from bisect import bisect_left, bisect_right
from collections import Counter, defaultdict
from statistics import mean
from zipfile import ZipFile


NOTICE = ('The information used here was obtained free of charge from and is '
          'copyrighted by Retrosheet. Interested parties may contact Retrosheet '
          'at "www.retrosheet.org".')
FIELDS = ("b_pa", "b_ab", "b_w", "b_k", "b_d", "b_t", "b_hr")
MIN_PA = 100
TEAM_NAMES = {
    "ANA": "Angels", "ARI": "Diamondbacks", "ATL": "Braves", "ATH": "Athletics",
    "BAL": "Orioles", "BOS": "Red Sox", "CHA": "White Sox", "CHN": "Cubs",
    "CIN": "Reds", "CLE": "Guardians", "COL": "Rockies", "DET": "Tigers",
    "HOU": "Astros", "KCA": "Royals", "LAN": "Dodgers", "MIA": "Marlins",
    "MIL": "Brewers", "MIN": "Twins", "NYA": "Yankees", "NYN": "Mets",
    "OAK": "Athletics", "PHI": "Phillies", "PIT": "Pirates", "SDN": "Padres",
    "SEA": "Mariners", "SFN": "Giants", "SLN": "Cardinals", "TBA": "Rays",
    "TEX": "Rangers", "TOR": "Blue Jays", "WAS": "Nationals",
}


def rows(archive, table):
    with archive.open(f"2025{table}.csv") as raw:
        yield from csv.DictReader(io.TextIOWrapper(raw, encoding="utf-8-sig", newline=""))


def rates(counts):
    pa = counts["b_pa"]
    extra_bases = counts["b_d"] + 2 * counts["b_t"] + 3 * counts["b_hr"]
    return (counts["b_w"] / pa, counts["b_k"] / pa, extra_bases / counts["b_ab"])


def load(archive):
    names = {r["id"]: f'{r["first"]} {r["last"]}' for r in rows(archive, "allplayers")}
    totals = defaultdict(Counter)
    stints = defaultdict(Counter)
    clubs = defaultdict(Counter)
    for table in ("batting", "teamstats"):
        for row in rows(archive, table):
            if row["gametype"] != "regular" or row["stattype"] != "value":
                continue
            counts = {field: int(row[field]) for field in FIELDS}
            if table == "teamstats":
                clubs[row["team"]].update(counts)
            else:
                totals[row["id"]].update(counts)
                stints[row["team"], row["id"]].update(counts)
    by_team = defaultdict(Counter)
    for (team, _), counts in stints.items():
        by_team[team].update(counts)
    if len(clubs) != 30 or clubs != by_team:
        raise ValueError("Player counts and team totals do not reconcile for all 30 clubs.")
    return names, totals, stints


def rank(names, totals, stints, player, weights):
    reference = [rates(c) for c in totals.values() if c["b_pa"] >= MIN_PA and c["b_ab"]]
    distributions = [sorted(column) for column in zip(*reference)]

    def percentiles(counts):
        return [50 * (bisect_left(dist, value) + bisect_right(dist, value)) / len(dist)
                for dist, value in zip(distributions, rates(counts))]

    target = percentiles(totals[player])
    members = defaultdict(list)
    for (club, peer), counts in stints.items():
        if peer != player and counts["b_pa"] >= MIN_PA and counts["b_ab"]:
            members[club].append(percentiles(counts))
    ranked = []
    for club, profiles in members.items():
        average = [mean(column) for column in zip(*profiles)]
        gaps = [abs(a - b) for a, b in zip(target, average)]
        loss = sum(w * gap for w, gap in zip(weights, gaps)) / sum(weights)
        ranked.append({"team": TEAM_NAMES[club], "score": 100 - loss,
                       "contributors": len(profiles), "mean_percentiles": average,
                       "player_percentiles": target, "gaps_bb_k_iso": gaps})
    return sorted(ranked, key=lambda r: (-r["score"], r["team"]))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", help="Path to 2025csvs.zip from Retrosheet")
    parser.add_argument("--player", default="Steven Kwan", help="Full name or Retrosheet ID")
    parser.add_argument("--power-weight", type=int, choices=(1, 2, 3), default=1,
                        help="Weight for isolated power. Walk and strikeout rates each have weight 1.")
    parser.add_argument("--top", type=int, choices=range(1, 31), default=10, metavar="1-30")
    args = parser.parse_args()
    with ZipFile(args.archive) as archive:
        names, totals, stints = load(archive)
    matches = [pid for pid, name in names.items() if args.player.casefold() in (pid.casefold(), name.casefold())]
    if len(matches) != 1:
        parser.error(f"Provide a unique player name or ID. Matching IDs: {matches}")
    player = matches[0]
    if totals[player]["b_pa"] < MIN_PA or not totals[player]["b_ab"]:
        parser.error("The pilot requires at least 100 regular-season plate appearances and a recorded at-bat.")
    ranking = rank(names, totals, stints, player, (1, 1, args.power_weight))
    print(json.dumps({"source": NOTICE, "season": 2025, "player": names[player],
                      "pa": totals[player]["b_pa"], "rates_bb_k_iso": rates(totals[player]),
                      "power_weight": args.power_weight, "clubs_scored": len(ranking),
                      "ranking": ranking[:args.top]}, indent=2))


if __name__ == "__main__":
    main()
