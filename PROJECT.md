# Project guide

## Product decisions

Build a neutral research tool for any of the 30 MLB organizations. A named matchup in an example or a test fixture is never a default. A new session starts with the free-agent market and each player's best organization. The nine views answer different scouting questions.

| View | Question |
| --- | --- |
| Free agents | Which team matches each available player, or who fits a selected club? Filter by level or switch to the NPB/KBO market. |
| Head-to-head | Which club fits both selected players, and how does each profile compare with it over time? |
| Player fits | Where does a searched player fit? Choose a bar to see the player percentile, club mean, gap and contributors. |
| Organization roster | Who is in a system on a saved date? Open a player to rank all eligible destinations. |
| Compare systems | Which players from one club match a different club? Narrow by level, prospects or role. |
| Organization targets | Which external players or available free agents resemble a selected club's roster or acquisitions? |
| International | How do players rank against their own NPB/KBO peers and compare with MLB systems? |
| Shortlist | Which of my saved profiles match a target club? Save a player from the profile header. Compare against the latest roster or export the complete filtered ranking. |
| Transactions | How did a player's actual destination rank against its peers using pre-move membership? |

Keep search and scoring in the browser. The default screen should be useful with no filter setup. Keep advanced controls behind role and metric choices. Support keyboard navigation, reduced motion, OS appearance changes and narrow screens. On a wide, tall viewport the rankings list and profile scroll independently. On narrow or short screens use document scrolling and a return button that restores focus to the selected result.

Shortlist keys pair player identity with role so two-way players can have separate selections. Only profiles with current discovery evidence appear. The browser recalculates fits using the latest available roster. A filled circle shows the player percentile and a hollow ring shows the organization mean. Both basis scores use the selected metrics and comparison scope. The highlighted basis drives the bars, metric gaps and export.

## Scoring

1. Use the highest qualifying performance level for a role family. Standard season profiles require 100 PA or BF. When neither year qualifies, a larger single-level 2025 line gets a provisional fit from 25 PA or BF using qualified 2025 peers. Smaller lines remain visible without fits. Check roster or offseason signing/trade evidence independently of performance. Dated rehab and IL moves are historical evidence only. Retirement closes eligibility until reactivation or a new signing. A pitcher starting at least half of appearances is a starter. Two-way players can have two profiles. The current build uses 2026 performance with labeled 2025 fallback where needed.
2. Convert each metric to a midpoint percentile among eligible peers by season, level or league, and role. A high percentile means a high observed value, even for strikeouts or chase. Preserve the reference population when display filters change.
3. For every metric, average the percentiles of qualifying organization members in the same role. Whole-system comparisons use relative standing across levels. Same-level comparisons restrict contributors. The acquisitions option uses signings, trades, waiver claims and Rule 5 additions over the selected window and can include departed players. Exclude the evaluated player, deduplicate contributors and require at least three remaining players.
4. For each metric take the absolute difference between the player's percentile and the organization mean. Fit equals `100 − sum(weight × gap) / sum(weight)`. Group weights and within-group stat weights range from one to ten. Normalize the latter inside each group before applying the group weight. The default gives each group equal influence. Require every selected measurement and keep missing values missing. Rank highest score first.

The signed market switch covers current domestic signings since the baseline roster. The traded-player view ranks up to ten eligible clubs per move from pre-move membership using the selected scoring controls. These are retrospective comparisons.

The season profile uses walk and strikeout rates plus hitter isolated power or pitcher home run rate. More advanced comparisons include plate approach, contact quality, pitch shape, extension, speed, single stats and combinations. Coverage varies by role and source. A small cohort, an average-looking profile or missing tracking can change the ranking substantially. Roster need, price, player preferences and league strength are outside the model.

### Comparison and trends

For a pair, compare each player using their own role and level rules, then sort clubs by the arithmetic mean of both unrounded scores. Mixed roles use season profiles. The chart shows up to 90 days ending at the chosen roster date. Saved membership snapshots take precedence. Weekly points between snapshots use the transaction baseline and movements through the end of the day. Acquisition comparisons roll the chosen window at each point. Missing scores break the line. The chart tracks changes in peers with current performance held fixed. It does not recreate a forecast made on that date.

Market estimates come from unique normalized-name matches to unsigned FanGraphs tracker entries. Drop stale estimates on each refresh. A projected total is calculated from median years and annual value. Keep projected WAR separate from observed WAR and from the fit score.

## Code map

| Location | Responsibility |
| --- | --- |
| `preview/index.html`, `explorer.css`, `experience.js` | Accessible layout, appearance, navigation shortcuts, loading states and opt-out |
| `preview/explorer.js` | View state, filters, presets, cached contributor groups, ranked bars and details |
| `preview/compare.js`, `preview/scouting.js` | Pair search, historical fits, custom weights, projection displays and sorting |
| `preview/model.js` | Shared self-excluding weighted comparison |
| `preview/transactions.js` | Historical roster reconstruction, destination ranks and cutoff rules |
| `research/fetch_current.py`, `build_current.py`, `extend_profiles.py`, `triple_a.py` | Season imports, tracking, extended metrics, snapshot and local database |
| `research/international.py`, `explorer_data.py` | International sources, eligibility, cohort ranks and dated membership |
| `research/refresh_daily.py`, `run_daily.py` | Source staging, transaction reconciliation, market refresh and validation |
| `research/build_public.py`, `research/pages.py`, `research/activity/` | Allowlisted static or server-backed export, daily counters and local test tools |
| `preview/2025.html`, `research/build_preview.py`, `research/fit_pilot.py` | Historical experiments, excluded from the live export |

## Data lifecycle

The daily process updates eligibility, rosters, transaction history, salaries and free-agent evidence. It starts with an existing snapshot. It does not re-ingest a full season of tracking every morning. Season changes need deliberate source and threshold review. Preserve dated membership separately from performance year.

The initial season build uses a separate source cache. These are the original preparation commands for the 2026 season. Run them only in an isolated checkout with appropriate source access. They can involve large downloads. Cross-check coverage and source availability before promoting a rebuilt baseline.

```powershell
python -B research/fetch_current.py "$env:TEMP/baseball-trends-2026"
python -B research/build_current.py "$env:TEMP/baseball-trends-2026"
python -B research/extend_profiles.py "$env:TEMP/baseball-trends-2026"
python -B research/refresh_daily.py
```

The local `data/fit.sqlite3` stores profiles, rosters, available players, acquisitions, international profiles, transactions and refresh metadata. Generated JavaScript is split into content-hashed chunks for publication. The browser computes rankings from those chunks and checks the refresh marker for newer data. A page can keep working with its current snapshot until the visitor chooses to reload.

### Source and interpretation notes

- [MLB transactions](https://www.mlb.com/transactions), affiliated rosters and [RosterResource](https://www.fangraphs.com/roster-resource/free-agent-tracker?season=2027) provide market evidence. Require a current listing or qualifying free-agent evidence for discovery. Releases alone do not establish availability. Keep older records for cohorts and move history. Agreements may be reported late. Salary coverage is incomplete, particularly in the minors.
- [FanGraphs](https://www.fangraphs.com/leaders/major-league) supplies additional league and player measurements. Use official NPB and KBO reserve lists and free-agency publications for eligibility. Verify annual links and reserve notice IDs. International comparisons use league-relative percentiles without a translation to projected MLB results.
- Triple-A tracking contains 671,556 regular-season pitch records from 2,223 unique completed games matched to the official schedule. Savant exports use nonoverlapping three-day windows and the Triple-A level filter. The import drops duplicate pitch keys within each window. The player pool uses the highest qualifying performance level per role family. Movement and release comparisons require 50 measured pitches of the selected type. [Savant minors search](https://baseballsavant.mlb.com/statcast-search-minors) · [Statcast field definitions](https://baseballsavant.mlb.com/csv-docs)
- Tracked hitting compares chase, contact and pulled-air rates. Triple-A direction is estimated using the batter's side and the angle of the hit coordinates around home plate. The denominator is classified and located batted balls. Hard-hit rate uses a 95 mph threshold, and barrel rate uses the tracked barrel classification. MLB quality data comes from the Savant leaderboard. Level-specific percentile cohorts keep ordinary MLB and Triple-A rates in context.
- Pitch movement compares velocity, induced vertical break and horizontal break magnitude for one pitch type. Release and spin use Triple-A measurements. MLB Stuff+, Location+ and Pitching+ come from FanGraphs' model fields. The individual stat selector exposes many more MLB measures, including the available per-pitch-type grades. [Pitch movement](https://baseballsavant.mlb.com/leaderboard/pitch-movement) · [Stuff+ primer](https://library.fangraphs.com/pitching/stuff-location-and-pitching-primer/)
- Expand a profile for season statistics, fielding positions, measured profiles and available FanGraphs metrics. Choose Individual stat to rank on height, weight, age or a season/leaderboard field. Batting and throwing hand are descriptors. Timed sprint speed is MLB-only. Stolen bases and attempts per plate appearance are available across levels. No missing tracking metric is replaced with zero.

Transaction scoring reconstructs the roster before the effective date, excludes same-day arrivals and removes the evaluated player. Scores use the completed performance season where applicable. Unknown moves and insufficient samples remain unscored. The top-ten share and median rank use only scored acquisitions, deduplicated per player, date and destination. Eligible destination counts vary and tied scores share a rank. This is a retrospective test of similarity. It cannot establish forecasting accuracy.

## Next research milestones

- Freeze pre-move snapshots and test future destinations out of sample against simple baselines. Report cohort size, missing coverage and uncertainty alongside rankings.
- Audit seasonal rollover and international identity matching. Expand advanced metrics only when source quality, coverage and reuse terms support them.
- Profile the cost of initial download and all-club comparisons on phones. Use aggregate section counts to prioritize usability work without collecting player queries.
- Keep the daily refresh deterministic, local and inexpensive. Add synthetic tests for new data rules so CI can run without private caches or live downloads.

## Statcast maintenance

Use `python -B research/statcast.py download` for the MLB pitch cache. Run `python -B research/statcast.py aggregate --aaa PATH` with the Triple-A pitch cache, then `python -B research/statcast.py apply` on the matching 2026 snapshot. The daily roster refresh retains these measurements. Rebuild after replacing the performance snapshot. Raw files and compressed level summaries stay under ignored data directories. All metrics compares each measurement independently with at least three eligible teammates or acquisition peers.

### Player and club pages

Global search resets dated affiliations to the latest saved roster. Player Fits has a separate player-only search. The Stats tab and team historical list show the performance club when known. The prior-season list is limited to currently discoverable profiles with a matched line and does not reconstruct a full historical roster. Market and organization levels use the profile's performance level, not contractual status. Unrated players remain in the combined pool.

The nearest-player basis averages weighted absolute percentile distances to the three closest distinct same-role players in each club, excluding the subject. The table shows mean percentiles and mean individual absolute gaps. Signings use the same exclusive transaction-date cutoff as trades. Ranks use only measurable teams. Club trends compare baseline and selected membership with fixed performance data.

## Destination replay and stat search

Run `python -B research/backtest.py` for the four November–February windows starting in 2021–24, then add `--test` for the 2025–26 holdout. Inputs are MLB Stats API regular-season MLB lines and transactions cached under ignored data/backtest. A winter ends February 28. Only the first eligible MLB-club transaction per player counts, including MLB-reported minor deals. The replay uses the highest-volume single-team role with at least 100 PA/BF, excludes the player from the comparison clubs and omits the old club for trades. The shortlist metric is top five, with fractional credit for ties. The working sample is selective and excludes players without qualifying stats or three peers at destination.

| Signal | First four winters, signings (471) | Holdout signings (124) | Holdout trades (26) |
| --- | ---: | ---: | ---: |
| Random eligible club | 16.67% | 16.67% | 17.24% |
| Mean season fit | 18.90% | 19.35% | 15.38% |
| Three nearest | 17.52% | 15.32% | 15.38% |
| Fewest same-role peers | 19.44% | 22.79% | 26.15% |
| Prior club, then season fit | 26.75% | 33.87% | N/A |

The replay is a retrospective test of a heuristic. It cannot establish accuracy for an unrestricted market. Previous club first changes order, leaves fit scores intact and uses only verified single-team lines. Do not substitute a player's new roster entry. The live UI can also use current rosters and custom groups. Page preferences and selections stay in memory for the open tab. Stat search uses hard limits plus equal-weight nearest targets, with raw distances mapped through same-level, same-role, same-season searchable peers. Missing measurements fail the rule.

## Destination models

The Predictions page is separate from statistical fit. Reproduce with `python -B research/destinations.py` for rolling-origin development scores and `python -B research/destinations.py --test` for the 2025–26 evaluation and final weights. Add `--trees` to either command for exploratory boosted decision stumps. Results report top one, five, ten, mean rank and log loss. Historical HTML and API replies are cached outside Git under data/backtest. The release coefficients are frozen in destinations.py. Each daily refresh updates inputs without retraining and exports only reviewed numeric signals, position and the previous club ID.

We modeled the first reported November–February MLB-club signing or trade per winter, including MLB-reported minor deals. Subjects need a single-team season with 100 PA/BF. The candidate set excludes that organization and we fit only on players who left. The five winters starting in 2021 supplied 504 signing changes, 81 trades and 91 returns. Development compared several ridge conditional logit feature sets on three forward folds (357 changed-club signings). The primary metric was top five with fractional ties. The compact model won with 24.1% versus 17.6% for season fit. The following winter provided 99 changed-club signings and 26 trades. Its existing fit benchmark had been seen. Boosting and the pooled trade selection were exploratory after inspection of that winter.

Each candidate uses a within-choice standardized position workload (PA or BF among qualifying peers still present), previous payroll and its interaction with available median crowd AAV and estimate coverage, regular-season wins and counts of measured additions overall and at the position over 120 days. The workload proxy omits players with partial or multi-team lines, groups outfield positions, and does not project playing time. Team membership updates use selected MLB-level transactions after October 1 and exclude the evaluation day. Historical FanGraphs estimates are archived values, without guaranteed pre-signing timestamps. Payroll is estimated spending, not budget space. The final live model uses rounded coefficients trained on all five winters. Trades borrow signing data, omit free-agent pricing and do not estimate the chance of being traded.

The optional return switch allocates 91/595 to the former team then rescales the 29 other shares. Individual shares are uncalibrated and conditional on an eligible move. Recheck source completeness and the model before advancing beyond 2026.

## Tracking model accuracy

Predictions → Accuracy over time compares the scoring families in `research/accuracy.py`. Use `python -B research/accuracy.py` to prepare the ignored versioned model cache on the publishing machine. The first refresh also prepares it when missing. Four chronological replays (2022–23 through 2025–26) use the eligible moves from earlier winters for training, starting in 2021–22. Pooled trade fits use both signings and trades. Record totals before rounding, split ties at the cutoff, and compare all candidates over identical moves. The experimental blend averages raw destination, full and boosted scores. Do not switch the live model on a single winter.

The normal daily refresh saves the first local snapshot per Pacific day through February 28, 2027, under `data/backtest/accuracy-v1`. Keep that private directory between refreshes. These are saved model outputs, not a guarantee that the corresponding site publish succeeded. Outcomes use the latest strictly earlier day's forecast for the same scenario, only the first eligible move during November–February, and exclude returns. Missing forecasts remain unscored. The website receives only counts and aggregate metrics. Version the archive, model order, dashboard names and validation together when models change. Keep older records separate from a new version.

Navigation uses grouped links and full-row preview buttons. Use the preview heading for explicit profile navigation. View matches dismisses open editors without discarding their settings.
