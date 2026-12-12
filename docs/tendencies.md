# Reading the team tendencies study

Open [Team tendencies](https://baseballtrends.pages.dev/#strategy) and choose a team. Click a trait to compare clubs. The roster average and nearest-player rankings remain in Player fits. **Trade watch** screens potential movers, **Predictions** ranks destinations conditional on moving and the simulator analyzes the packages.

## What changed in the data

We collected 150 historical organization payroll pages for 2021–25, plus all 30 for 2026, 30 current depth charts, 180 team prospect pages, six drafts, 60 minor-league season stat files and six seasons of public tracking summaries. Older data can be revised. None of these sources is an archive of rejected offers, private scouting grades or negotiations.

- [RosterResource payroll methodology](https://blogs.fangraphs.com/instagraphs/introducing-rosterresource-payroll-pages/) and [an example year-specific page](https://www.fangraphs.com/roster-resource/payroll/red-sox?season=2022) supplied 4,413 historical player-club-season summaries after filtering. We treat payroll service as entering the listed season. [MLB service credit](https://www.mlb.com/glossary/transactions/service-time) uses years and days with 172 days per full year. Invalid or missing values stay unknown. No inferred service from innings.
- Count original guaranteed base pay starting next year only when a pre-November contract date is available. Stop at the first option or non-guarantee. The room estimate subtracts these commitments from the season payroll estimate. It misses some retained salary, deferrals, arbitration, dead money and budget changes. A zero observed guarantee is not proof of zero obligations.
- [RosterResource depth charts](https://www.fangraphs.com/roster-resource/depth-charts/red-sox) provided 780 projected roster slots on December 12, 2026. The historical season parameter returned contemporary names and a 2026 load date. **No historical test uses the current chart.** The site filters this dated snapshot to matching current player IDs and clubs. An updated historical depth archive is still needed to test the actual [playing-time projections](https://library.fangraphs.com/depth-charts/) against future results.
- [Statcast percentiles](https://baseballsavant.mlb.com/leaderboard/percentile-rankings?type=pitcher&year=2024) supply fastball extension and other traits. [Custom leaderboard](https://baseballsavant.mlb.com/leaderboard/custom) arm angles are ranked within each season. Compare annual ranks rather than raw units. Use no post-move tracking to explain earlier choices.
- [MLB Pipeline](https://www.mlb.com/prospects/2025/redsox) provided team lists. [MLB documents midseason re-ranking](https://www.mlb.com/news/top-100-prospects-updated-in-season-rankings-2026). Use the annual list as a proxy, drop duplicated IDs across clubs and require an origin match to label a trade. A list can lag actual rosters, graduation or trades. [Draft results](https://www.mlb.com/draft/tracker) supply pick order, listed position and school. These do not establish a player's pre-draft arm angle.

## Estimating preferences

For each pre-winter MLB profile with 100 PA or BF on a single team, take the first November–February signing or trade away from that team. Compare each metric to players moving to **other** organizations in the same winter, role (hitters, starters or relievers) and market. Require four other observations. The comparison group is actual movers, a proxy for attainable players. The data excludes many minor-league acquisitions and re-signings.

Combine the differences using 0.8 decay per winter. Shrink toward zero with eight neutral observations and suppress scores below three observations. Click any trait to compare adjusted differences. The club and peer figures are weighted means, while n is the unweighted count. These patterns can reflect opportunity or need. They do not identify management intent.

To match outsiders, average the product of the player's centered trait percentile and the receiving club's adjusted preference across measured traits. A below-average trait can support a match when a club has disproportionately acquired players lower on that measure. The short list needs two shared metrics. The trend model standardizes the directional scores over eligible clubs. The draft panel compares the first 300 picks against other clubs in the same 30-pick bands. Draft share did not reliably improve forecasts and stays separate.

## Destination tests

Train on completed earlier winters, starting with 2021–22. Evaluate four later winters through 2025–26 with 29 clubs per subject and fractional credit on ties. Hold roster state at November 1, including only earlier transactions. Compare all variants on identical subjects. The estimates and hyperparameters are exploratory. Annual salary crowd estimates and revised pages have no verified per-move publication timestamp. The rolling dashboard uses a different cutoff.

| Added information | Signing top 5 (460) | Trade top 5 (205) |
|---|---:|---:|
| Winter baseline at November 1 | 21.74% | 18.94% |
| Projected workload alone | 21.74% | 16.37% |
| Payroll room | 22.39% | 22.44% |
| Past acquisitions | 22.17% | 18.70% |
| Draft pitcher mix | 21.30% | 17.56% |
| Returning depth | 24.13% | 19.30% |
| Room + returning depth | 23.26% | 20.00% |
| Room + returning depth + acquisitions | 24.35% | 20.98% |

Projected workload uses 50 plus prior PA or BF times (0.8 + 0.1 × standardized production), capped at 740. Production uses centered OPS or negative ERA capped at ±2. Returning depth retains 100% with a guarantee, 25% with at least five years of opening service and no observed guarantee, 90% for others and 70% when service is missing. Those are scenario assumptions. The combined option improved mean rank from 13.65 to 13.16 for signings and 14.42 to 13.18 for trades. In the latest winter alone, it put only 11 of 65 trade destinations in the top five. Payroll alone beat it on pooled trade top-five accuracy.

**Payroll, depth & tendencies** uses that fixed roster model with available projected salary. **Winter + tendencies** adds the acquisition coefficient to the existing rolling model. Its live daily version is distinct from the fixed-date experiment. Neither replaces the 17-model dashboard. Roster eligibility and visible commitments follow daily publication, while the seasonal model, historical tendencies and chart projections retain their source dates.

## Who might move?

Logistic models compare a player against peers who stayed in the pool without a qualifying trade. AUC is the fraction of positive-negative pairs ordered correctly with half credit for ties. Report the mean of four winter AUCs. The historical MLB pool requires measured service and salary. Some players later entered free agency. Treat movement scores as screening ranks only.

| MLB screen | Mean AUC |
|---|---:|
| Role, workload, quality and percentiles | .552 |
| Add opening service | .592 |
| Add base pay alone | .552 |
| Add contract length and guaranteed dollars alone | .556 |
| Add all three | .596 |
| Also interact service bands with guarantee status | .610 |

Across 2,336 eligible MLB player-winters and 132 traded players in the evaluation folds, the last specification put 27 traded players in four annual top 100 lists versus 21 for the baseline. Prospects use the highest minor level with 30 PA or BF, organizational rank, prior rank movement, role and competition from other upper-minors prospects. Team rank alone scored .557 AUC, adding role and level scored .567 and the expanded screen scored .582. The expanded screen placed 20 of 114 traded prospects in the top 100 each winter combined, versus 12.7 expected at random. The simpler rank, role and level model actually scored slightly better at that specific cutoff. The expanded model found none in the first evaluation winter. Sample sizes, correlated packages, list changes and survivor bias matter.

## Reproduction and updates

From a separate development checkout with the winter caches and NumPy, run:

~~~powershell
python -B research/collect_history.py
python -B research/intel_seasons.py
python -B research/intel_study.py
python -B research/build_strategy.py
node research/check_strategy.cjs
~~~

The collector skips existing inputs and stops scheduling a host after an error. Keep the private files under data/backtest/history. For 2026 payroll, the current matching salary pages from the local refresh can seed pay-2026-TEAM.html. The depth batch must have a single load date. For refreshed charts stage all 30 again, validate the roster references and rebuild. Keep raw records, source notes, intermediate caches and numerical artifacts out of Git. Only the two matching strategy-2026.json and scouting-2026.json artifacts are needed in the publisher's private history folder. Publication validates numeric shapes and sends reviewed aggregates and player inputs. Run the repository and live browser tests after release.
