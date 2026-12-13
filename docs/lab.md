# Player development, contact and July decisions

Use [Development fits](https://baseballtrends.pages.dev/#growth) for individual skill goals or switch to **By player type** for league-wide comparisons. [Ballpark fit](https://baseballtrends.pages.dev/#parks) replays the hitter's contact. [Team tendencies](https://baseballtrends.pages.dev/#strategy) covers acquisition and draft preferences and roster pressure. [Trade deadline](https://baseballtrends.pages.dev/#deadline) is a July replay with an editable playoff outlook. The original percentile comparisons and winter forecasts remain separate.

See [positioning and pitch-level studies](positioning.md) for the two additional season tables, home defense adjustments and post-acquisition mechanics.

## How much do organizations explain?

We found 16,897 qualifying season pairs from 2021–26, including 1,704 changes of club supported by offseason transactions. A player's representative single-team line needs 100 PA or BF. Workload breaks ties between levels with a 1.6 multiplier for MLB. Keep players who qualify again at the same level or higher. Count changes only with a matching arrival between October 1 and March 31. For two-way players the model keeps one line. Current search also requires an eligible directory profile.

Within each year, starting level, role and metric, estimate the next percentile using starting skill and age with quadratic terms, log workload and move status. Percentiles are oriented so higher is better. The destination gets the difference between the observed and expected result. For example an improvement in strikeout avoidance means fewer hitter strikeouts. Minor league lines use rate stats. MLB tracking metrics require matching coverage in both years.

- A group needs four observations. Its mean residual is multiplied by n / (n + 75). Standard errors on the unshrunk mean are descriptive. Multiple observations of a player, correlated skills, changing staff and many comparisons limit interpretation.
- Individual comparisons blend 15% from the same tier and starting band, 20% from the tier, 25% from the band and 40% from all tiers and bands for that side of the ball. Missing narrow groups contribute zero. Skills without broad evidence are omitted. The automatic weight is 1 + (100 − starting percentile) / 50. A selected skill replaces the mix.
- **By player type** isolates one group. For example, select pitchers, AA / AAA, strikeout rate, below 35 and all players. Atlanta led with 17 transitions, +14.95 points above comparable players before shrinkage (standard error 5.76), +2.76 after shrinkage. This illustrates why sample size matters.

For 2024–26 we estimated team history using only earlier transitions. Across 44,049 skill outcomes, residual RMSE fell from 24.54 to 24.49 percentile points. Among 4,538 mover skill outcomes it fell from 23.62 to 23.55. These tests use the outcome year's peer regression to define progress and compare several smoothing choices. They measure weak persistence of team effects. They cannot identify a causal coaching advantage or predict the odds a player improves. Players who miss time, drop levels or leave the sample can introduce substantial bias.

## Park model

[Statcast park dimensions](https://baseballsavant.mlb.com/leaderboard/statcast-park-factors?type=dimensions&year=2026) provide distances and wall heights. The outline interpolates five measurements. Dots use original field locations, a 2.5 feet per chart unit approximation and a 455-foot display cap. Balls near the foul lines are clamped to the fair arc. A dot past a fence does not establish a home run.

1. The [adjusted home run leaderboard](https://baseballsavant.mlb.com/leaderboard/home-runs?year=2026) supplies full-season venue replays for 522 of 531 hitters with at least 30 mapped contacts. These incorporate trajectory, walls and environmental adjustments. They assume the entire sample in one venue. A real schedule also includes road games.
2. The independent contact model used 116,197 mapped MLB balls with exit speed, launch and location. The 531 qualifying hitters account for 114,475 of them before current directory filters. Group balls by nine spray sectors, seven launch bands and seven velocity bands. For each hitter, exclude their own balls from both venue and league estimates. Require 30 remaining league balls and shrink each venue toward the league with 25 average contacts. Weight by the player's distribution and center across all 30 parks.
3. The display splits that estimate into five directions and six launch bands. Filtering ranks the selected contribution per 100 **season** balls. The denominator stays constant so disjoint groups add up, apart from rounding. Full-season HR remain fixed. The two measures overlap. Defense, weather, opponents and tracking differences can affect the result. No minor league park translation or future production calibration is assumed.

## Front offices and deadline

Use **Current front office** under Acquisitions to filter by the leadership handoff within the last five completed winters. Matched peers come from the same winter, role and move type. **Scouting grades** compares 1,035 matched [MLB Pipeline draft reports](https://www.mlb.com/prospects/2025/draft) from the first 300 selections of 2021–26 with other clubs' graded picks within 30 slots in that draft. July 1 determines regime membership. Earlier years get 80% of the following year's weight. Both comparisons add eight neutral observations. Missing scouting reports and very recent leadership changes limit comparisons.

**Roster pressure** combines the December 12, 2026 MLB 40-man snapshot and December RosterResource depth fields. The count retains the full list, while individual rows require current membership. Verify [options](https://www.mlb.com/glossary/transactions/minor-league-options) and [Rule 5 status](https://www.mlb.com/glossary/transactions/rule-5-draft) before interpreting any flag. The flags are review prompts. December information is excluded from historical July predictions.

**Deadline** uses July 1 MLB rosters including listed injured players, dropping ambiguous multi-club records. Performance ends June 30. The outcome is a trade away from that team from July 2 through the season's deadline, including [August 3 in 2026](https://www.mlb.com/news/mlb-trade-deadline-2026-date-time). Each year trains on preceding years beginning in 2021. For each team simulate 5,000 finishes, drawing true win rates with a Beta(35,35) prior updated by July 1 wins and losses. Resolve ties randomly and take division leaders plus two wild cards per league in 2021 and three thereafter. Independent schedules omit strength of opponents and head-to-head constraints.

| Logistic features | Mean annual AUC | Trades captured in five top-100 lists |
|---|---:|---:|
| Role, status, workload, performance | 0.579 | 36 |
| Add record and simulated playoff odds | 0.588 | 69 |
| Add odds × workload and odds × performance | 0.610 | 93 |

The 2022–26 tests covered 6,623 player-seasons and 449 trades. The displayed 2026 board used weights fit through 2025. July rankings include players missing from today's directory, so some ranks can be skipped. Sliding the odds holds the record fixed. Current-roster scenarios assume active status, .500 record and half a season of 2026 workload. Use as a departure screen. These rankings do not estimate acceptance or trade destinations.

## Rebuild locally

After preparing [historical caches](tendencies.md), leadership history and MLB Statcast files, run the following from the development checkout with NumPy available for the offline studies.

```powershell
python -B research/collect_lab.py
python -B research/development.py
python -B research/operations.py
python -B research/deadline.py
python -B research/park_lab.py
python -B research/check.py
node research/check_lab.cjs
```

Use the local preview on port 53324 for browser tests or append `--live` after release. Keep caches and all generated JSON out of Git. Copy only development.json, parks.json, deadline.json and operations.json under data/lab to the publishing checkout after release. The 2026 enrichment validates the numeric schemas before export. Models and dated rosters stay fixed between rebuilds as daily directory membership changes. Review dates, data access rights, samples and season gates before rebuilding for a new season.
