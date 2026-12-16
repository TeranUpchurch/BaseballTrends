# Do roster openings predict the next move?

**Update the roster as the market changes.** Among 460 free agents who switched clubs, the rolling model picked 25 destinations correctly. Adding projected playing time at the start of winter dropped that to 22. Moving the workloads as earlier transactions became known raised it to 29. Eight picks improved and four went the other way. The paired 95% interval for the change spans −0.86 to +3.30 percentage points. Keep this private until we have more evidence.

## What changed on the same decisions?

Each row compares a [frozen benchmark](research-baseline.md) to the same scores plus 0.10 logit per standard deviation of available room among the eligible clubs. Ties share credit. Higher first and top five are better. Lower log loss rewards assigning more probability to the actual club.

| Task and benchmark | Players | Correct first | Top five | Log loss |
|---|---:|---:|---:|---:|
| Switches · rolling | 460 | 25 → 29 | 23.48% → 25.22% | 3.336 → 3.328 |
| Switches · Combined | 460 | 26 → 22 | 24.78% → 26.74% | 3.339 → 3.333 |
| All signings · Combined | 552 | 39 → 40 | 26.45% → 26.99% | 3.344 → 3.336 |
| Winter buyer · control and payroll | 337 | 13.07 → 18 | 23.88% → 21.96% | 3.373 → 3.376 |
| Deadline buyer · pressure | 449 | 22 → 21 | 22.72% → 23.61% | 3.332 → 3.339 |

These are overlapping comparisons. The two switch rows use the same people. No public ranking changed.

For rolling switches, repeating previous usage got 25 right, restricting projections to single-club samples of 100 or more got 27, and removing departures without filling arrivals got 21. Giving incoming players at least their prior usage and adding known arrivals outside the initial roster got 28 with 26.09% in the top five. Learning the weight on earlier folds got 30 but worsened log loss to 3.338. These alternatives are exploratory. For winter buyers, even repeating usage got 18 first choices. The richer projection has yet to demonstrate an advantage there.

## How much playing time was available?

Start with the October 31 or July 1 roster. Estimate each incumbent's future workload **with that club**. A departure counts as zero if the player never appears there in the evaluation window. This captures retention and opportunity together. An estimated gap may be filled internally or disappear after injury recovery.

| Mean absolute error | Repeat usage | Projected |
|---|---:|---:|
| Winter · 2,318 hitters, plate appearances | 84.0 | 81.2 |
| Winter · 2,913 pitchers, batters faced | 80.7 | 72.0 |
| Deadline · 2,924 hitters, plate appearances | 66.0 | 61.5 |
| Deadline · 3,699 pitchers, batters faced | 60.8 | 52.5 |

Summing errors within each club and role before taking absolute values reduced average error by 26% across 1,013 winter groups and 19% across 1,317 deadline groups. This diagnostic averages groups in their own counting units. It allows one incumbent to cover for another.

- Train winter and deadline separately starting in 2021. Predict winters 2022–25 and deadlines 2022–26 using only earlier years in each market. Verify outcomes against [MLB regular-season usage by team and date](https://statsapi.mlb.com/api/v1/stats?stats=byDateRange&group=hitting,pitching&sportIds=1&season=2024&startDate=2024-03-01&endDate=2024-06-30&playerPool=ALL&gameType=R&limit=30000&teamId=135) through June 30 of the next year or from July 2 through October 31 of the same year.
- Compare half of prior seasonal volume in winter or first-half usage in July against ridge regression. Inputs include recent volume, performance, prior experience, roster status and minor league activity. Use winter service and contract data when available. July excludes end-of-season financial data. Keep the largest minor league sample per player. Exclude inconsistent team or level records.
- Normalize by 300 PA, 325 starter BF, 125 reliever BF or 200 BF for an unclassified pitcher. Cap predictions at 1.5 units. Pool outfielders. Remove the player being scored. For signings, transfer projected usage on earlier trades, claims and signings and remove departures. Exclude signing-day events. For trades, freeze the entire board at the cutoff.

## Who might move?

All 5,231 winter and 6,623 deadline candidates remain in the comparison. Of 2,958 winter cases previously assigned a common fallback rate, 1,112 had small MLB samples, 512 played for multiple clubs, 274 had minor league lines, 107 had older usage, 935 had regular MLB samples and incomplete baseline inputs, and 18 had roster information only.

| Trade risk | Brier score ↓ | Trades found in annual top 100 lists, summed |
|---|---:|---:|
| Winter baseline | 0.061077 | 30 |
| Expanded inputs | 0.060923 | 41 |
| Plus prior workload congestion | 0.060921 | 44 |
| Only replace fallback estimates | 0.060896 | 40 |
| Deadline baseline | 0.062806 | 93 |
| Expanded inputs | 0.062484 | 87 |
| Plus prior workload congestion | 0.062497 | 89 |

The annual lists rank players by estimated chance of moving. The buyer test above only scores players who actually moved. Small gains in average probability accuracy can coincide with missing more trades near the top of the list.

Rebuilding [preference comparisons](acquisition-preferences.md) with small and multi-team samples and one more prior season raised the number of traded players with differentiating scores from 155 to 250 in winter and 220 to 317 at the deadline. Ten winter and 61 deadline players still lacked measurements. Others had measurements without enough evidence to distinguish clubs. Expanded traits alone got 24 deadline picks right versus 22 for pressure, but the joint model got 20. Winter traits alone tied the baseline. Keep the original comparisons for reference.

## Live evidence and reproducibility

[FanGraphs depth charts](https://library.fangraphs.com/depth-charts/) change throughout the year. The cached 2022 query carried a December 2026 load date. Historical experiments therefore reconstruct usage. The December 13–15 snapshots cover 780 players each across 30 clubs. They cannot establish past depth, option decisions or actual plans for prospects.

The private `dated-openings-v1` trial compares the same day's rolling probabilities with single-position incumbents and with multi-position workloads shared equally across listed roles. Normalize live projections by 600 PA, 155 starter innings or 60 relief innings. Keep the return probability fixed. Reject duplicate players, unknown roles, invalid volume, missing clubs and charts dated in the future or over seven days old. The [daily archive](prospective.md) preserves the first capture, with no historical backfill. Review `data/openings-report.md` and `data/model-versions.md` as outcomes resolve.

With the private C1 and B2 caches and NumPy available, run from the repository root.

```sh
python -B research/collect_playing_time.py
python -B research/opening_replay.py
python -B -m unittest discover -s research -p test_openings.py
```

The collector skips existing files. The offline replay checks frozen scores and records 360 input hashes, fold weights, calibration and paired comparisons. The December 15 run produced `openings-v1-da2ffd3ae707.json` under the ignored history directory. Next, isolate the effect of projected contract cost and available payroll on both rolling variants.
