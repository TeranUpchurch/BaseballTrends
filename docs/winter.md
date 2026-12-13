# Player fits and winter forecasts

## What to use

- **Player fits** opens on All metrics. The selector includes broad profiles, specialist groups and individual stats. The chart preference stays in this browser. Scatter shows club rank on the horizontal axis and fit on a labeled, zoomed vertical scale. The bar charts use 0–100.
- **Predictions** compares all 30 clubs. Return advantage uses 106 returns in 615 historical signings and starts off. The original club stays visible either way.
- **Predictions → Trade scenarios → Destination** opens an experimental candidate list. Change Rank by to see destination share alone. Use Build trade to inspect terms or Team needs to review alternatives. The simulator applies separate value assumptions.
- **Accuracy over time** compares 17 rankings with the same eligible outcomes. Recorded scores require a forecast from an earlier date. A club's model share is a relative weight. It is not a calibrated chance of signing or trading for that player.

## All signals and the return switch

Choose **Rank by → All signals · prediction** on the current free agent, player, organization comparison, target or shortlist board. Predictions uses the same Combined calculation. The share ranks destinations for a given player. A high share across players indicates concentrated model preference, not a probability of a transaction. A dash indicates no eligible forecast. The Fit tab and CSV retain the separate descriptive percentile fit. The historical accuracy archive below still evaluates the original 29-way question for team changers.

Use `python -B research/landing.py` with NumPy and the local season fixtures from intel_seasons, plus the July–October 2026 transaction cache. Keep `data/backtest/history/landing-2026.json` private on the publishing machine alongside the winter and scouting artifacts. Daily publication requires the cache, recomputes salary terms, updates eligibility and recomputes the older models on a common 30-team scale. Run `node research/check_landing.cjs` against the preview or add `--live` after release.

The combined model freezes workloads and arrivals at November 1. It uses position depth, playing time, performance, payroll, projected salary, record, recent acquisitions, prior acquisition and draft tendencies, measured trait similarity, guarantees and estimated retained workload. Its 25 columns include interactions. Salary projection terms are neutral for trades and missing projections. The subject is excluded from peer pools, retained workload, guarantees and current transaction counts. Team-wide records, payroll, league percentiles and historical tendencies remain aggregate inputs. Original club identity has no coefficient. With the optional return setting, multiply its weight by 29 × r / (1 − r) before normalizing. Equal starting weights would assign the club r, while real players vary. Trade charts include the incumbent for context only.

Compared eight feature sets at three penalties per market. The trade winter baseline duplicates workload alone. For each winter, train only on earlier winters starting in 2021–22. Select on mean log loss for 2022–23 through 2024–25. Inspect 2025–26 separately, then refit on all five winters. This is retrospective with reconstructed inputs, including historical crowd projections that may have been published after November 1. The final winter has also informed earlier site research. It is not prospective proof. The return adjustment uses only earlier outcomes in each replay. Ties split credit.

| Top five | 2022–26 | 2025–26 | Changed teams 2022–26 |
|---|---:|---:|---:|
| Signing sample | 552 | 124 | 460 |
| Season fit | 18.3% | 19.4% | 16.7% |
| Winter | 25.7% | 25.0% | 23.3% |
| Combined | 26.4% | 29.0% | 23.3% |
| Combined with return | 33.2% | 35.5% | 19.8% |
| Trade sample | 205 | 65 | 205 |
| Position need | 17.8% | 12.3% | 17.8% |
| Combined | 17.1% | 16.9% | 17.1% |

The full signing model had the best selection log loss (3.352). The trade need model (3.397) edged equal shares (3.401), while the full trade model (3.439) underperformed both. All signals remains an experimental alternative for trades. The position-only option is Winter model in Predictions. The trade replay assesses destination rank conditional on a trade, separate from trade risk.

## Trade shortlists and fielding

For **Predictions → Trade scenarios**, start with Control & payroll. Full package adds buyer and seller context, MLB surplus, prospect depth, season fit and activity. Defense test refits the control and payroll model with fielding. The original club remains a neutral benchmark in the chart. The new replay ranks 29 actual destinations and excludes self-trades. The existing 30-way replay and earlier accuracy archive have separate denominators.

Use **Potential returns** to see current players from the receiving team who might fill a need at the selling team. The simulator estimates single-player value balance, including ranked prospects. These are ideas for building a package. They are independent of historical model inputs and do not imply availability or acceptance.

Run `python -B research/exchange.py` after landing.py with the same season caches. Keep the generated exchange-2026.json in data/backtest/history on the publisher. The daily job joins eligible players with the fixed offseason study, keeping raw HTML and coefficients private. Check the interface with `node research/check_exchange.cjs` and `node research/check_landing.cjs`. Append `--live` for the released version.

### Trade experiment

All 205 evaluations are qualifying players who moved in November–February. Shared trades can contribute multiple players. They are not 205 independent deals. Train each winter on earlier winters, beginning in 2021–22. Compare 19 feature sets at four penalties. Within each set pick the penalty on earlier log loss, then rank the non-fielding alternatives on 2022–25 top-five performance. Compare fielding separately. This is exploratory model development with repeated access to these seasons. A later winter is needed for independent confirmation.

| Top five among 29 | First three winters (140) | 2025–26 (65) | All four (205) |
|---|---:|---:|---:|
| Position need | 21.8% | 16.2% | 20.0% |
| Buyer and seller | 21.4% | 23.1% | 22.0% |
| Need and control | 24.6% | 17.7% | 22.4% |
| Control and payroll | 25.3% | 20.8% | 23.8% |
| Control and payroll with defense | 27.9% | 17.7% | 24.6% |
| Full package | 17.1% | 21.5% | 18.5% |

The default improves top-five recall over need alone, but first-place accuracy drops from 3.2% to 2.0%. The full package has 3.9% first-place accuracy but much weaker shortlist results. Prior regular-season wins proxy competitiveness. Workload measures depth. Guaranteed next-year pay or prior base salary interacts with payroll capacity. Service uses an estimated additional season on opening service and the longer of remaining guarantees and estimated arbitration control. Missing terms stay neutral. Partial seasons, options, retained salary, non-tenders and actual buyer intent are uncertain. No completed trade package enters a prediction. Potential returns in the study use rank and level weighted prospect supply and MLB workload surplus at the seller’s weaker positions. See [MLB service time](https://www.mlb.com/glossary/transactions/service-time) and [Baseball Trade Values on prospect uncertainty](https://www.baseballtradevalues.com/valuing-minor-leaguers).

### Fielding

The [Statcast leaderboard](https://baseballsavant.mlb.com/leaderboard/fielding-run-value) supplies [Fielding Run Value](https://www.mlb.com/glossary/statcast/fielding-run-value) and available components, including range, arm, double plays and catcher skills. Use the position with the most defensive outs, not the highest fielding number. These are whole-season outcomes across positions. The adjusted rate is our own estimate, 1,200 × runs / (innings + 600). Position percentiles compare players in the same season. Missing components are skipped. Display FRV alongside WAR without adding runs a second time to WAR or pricing.

**Team tendencies → Defense** compares incoming players to other movers at the same primary position across five prior winters. Exclude re-signings and samples under 200 innings. Require four outside peers. Shrink each gap with six neutral observations. Suppress trends below three acquisitions. These results describe acquisitions and can reflect budget or market supply. They cannot identify intent. The signing defense challenger slightly improves pooled log loss (3.3443 to 3.3435) but its pooled top-five rate falls from 26.4% to 26.3%. The trade challenger improves pooled shortlist accuracy but slips in the latest winter. Both are optional.

**Free agents → All metrics** scores each club independently by the weighted mean absolute percentile gap, subtracted from 100. At least three measured club peers are required per stat. Only shared metrics count. An excellent match with one club does not penalize another. All pitchers combines starters and relievers in the results and retains role-specific peer groups. Search presets include ground balls of at least 50%, low slots of 20° or less, high slots of 55° or more, three or more range runs, and three or more FRV with wRC+ at most 105.

## Statistical profiles

Each player contributes the available numeric fields in the metric explorer, including season statistics, tracking groups, FanGraphs and physical measurements. Repeated custom mixes and redundant tracking splits are skipped. Similar statistics from different sources can remain correlated. Each has equal initial weight, so large categories have more influence. The category multiplier changes the weight of each included metric. Narrower profiles allow direct comparisons of related skills.

Use 100 minus weighted mean absolute percentile gap. Exclude the subject and repeated IDs. Require at least three measured peers **per metric**. A missing value has no weight. Counts may differ between teams, so check coverage before interpreting small gaps. For nearest players, require at least 60% of the best peer overlap in that club, select the three nearest, then score metrics shared by all three. The Similar tab screens against the best overlap across eligible individuals. Trends hold player performance fixed and align changes by metric key.

## Evidence and questions

[MLB's landing spot analysis](https://www.mlb.com/news/predicting-landing-spots-for-mlb-free-agents-c261106902) pairs needs and spending capacity. [FanGraphs' contract review](https://blogs.fangraphs.com/evaluating-our-free-agent-contract-predictions/) distinguishes market-wide and player-specific performance. Test estimated salary interacted with team payroll, and rerun without those estimates.

[MLB's starting pitcher trade preview](https://www.mlb.com/news/starting-pitcher-trade-candidates-2025-26-mlb-offseason) considers team needs and control. [FanGraphs' trade rankings](https://blogs.fangraphs.com/2026-trade-value-nos-31-40/) include money owed and future projections. This baseline predates [the contract and acquisition experiments](tendencies.md). Today's contracts and prospect ranks stay in the simulator. Using them for old trades would introduce hindsight.

## Design

Use seasons 2021 through 2025 with November 1–February 28 moves. A player needs 100 MLB PA or batters faced for one organization. Count the first MLB-club signing or trade including minor deals. Transaction ID plus player ID preserves the different legs of a trade. The five winters contain 509 signing changes, 106 returns and 217 trade participants meeting the filters. An earlier version collapsed shared transaction IDs. Older summaries from that version are superseded.

Follow [chronological validation](https://scikit-learn.org/stable/modules/generated/sklearn.model_selection.TimeSeriesSplit.html) with expanding whole winters. Fit on earlier years, compare mean log loss across the winters starting in 2022–24 and report 2025–26 separately. This last winter was already explored in prior releases. Inputs use earlier transactions only, excluding the outcome day. Roster estimates are incomplete. The effective date can follow public reporting. Historical payroll, stats and salary pages may be revised and we cannot guarantee when each crowd estimate was published. A second replay fixes roster state on November 1. Both are retrospective.

The offline grid evaluates seven fitted feature families at three regularization strengths for signings, and both trades-only and pooled samples for trades. Additional checks cover style alone, dropping salary, recent-only training, adding style, an ensemble and candidate screens. The compact offline sensitivity fit uses 65 steps and the older dashboard compact baseline keeps its own 20-step optimizer. The dashboard also includes boosted decision stumps and an older blend.

- **Winter model**, regularized conditional logit. Signings use position workload, payroll, expected salary availability and size interacted with payroll, wins, recent arrivals overall and at position, plus player workload and production interacted with payroll and wins. Trade destinations use only relative workload at position, with a coefficient learned from both types of moves. Less incumbent workload increases rank. No previous-team boost or contract estimate for trades.
- **Ensemble**, equal mean of three log scores from winter, compact and full fits. Explored after the latest winter was seen. The full component adds positional headcount, quality, departures, contender interaction and three-metric season fit.
- **Candidate rank**, multiply the conditional destination share by a regularized logistic trade tendency from role, position, season volume, production, squared terms and three season percentiles. The training pool includes players who did not move. On November 1, rank eligible players outside each receiving team and locate each subsequent acquisition. Current screens use today's active members with a forecast. Historical eligibility and today's active list differ.

## Results

Top-five rates with fractional tie credit. Uniform chance is 17.24%. The season benchmark uses walks, strikeouts and power. The new all-metrics player view has no equivalent historical tracking panel.

| Ranking | 460 signing changes | Latest 99 | 205 traded players | Latest 65 |
|---|---:|---:|---:|---:|
| Season fit | 15.4% | 16.2% | 12.7% | 9.2% |
| Destination | 24.6% | 25.3% | 22.9% | 18.5% |
| Winter | 25.7% | 25.3% | 29.5% | 23.1% |
| Ensemble | 26.1% | 29.3% | 25.4% | 21.5% |

Winter mean destination ranks in the latest sample were 12.32 and 12.97, respectively. The November 1 version of this same specification scored 26.3% and 16.2% in the top five. The improvement over the compact sensitivity fit was uncertain. A 10,000-draw paired bootstrap gave approximate 95% intervals of −5.1 to +5.1 percentage points for signing changes and −3.1 to +12.3 for trades. These intervals ignore dependencies within packages.

Of 65 latest trade participants, the receiving club's top 100 included 3 by season fit, 7.5 by destination alone with ties, 10 by candidate rank and 12 by trade tendency alone. Candidate rank improved mean position from 404 to 380 versus destination alone. Tendency alone ranked them 360th on average but lacks team specificity. These results are weak. The combined ranking is for exploration.

## Reproduce

Keep private source files under data/backtest. Daily publishing needs only the standard library, the reviewed season data and the versioned models. Run the optional lab with NumPy after populating authorized historical caches.

~~~powershell
python -B research/accuracy.py
python -B research/winter_lab.py
python -B research/winter_lab.py --fixed
python -B research/winter_compare.py
node research/check_winter.cjs
~~~

Rebuild the ignored NPZ inputs when data or feature definitions change. The private accuracy-v3 folder stores models.json and write-once daily score files through February 28, 2027. Preserve earlier versions separately. Future work should freeze player availability, payroll room, service time, option status and projected depth charts before outcomes, score at fixed horizons, group uncertainty by deal and compare actual incoming players to the full eligible pool.
