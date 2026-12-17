# Prospective forecast archive

The [dated roster openings trial](playing-time.md) records two variations alongside the same day's rolling forecast in the private archive. See `data/openings-report.md` after capture.

[See daily accuracy](https://baseballtrends.pages.dev/#predictions/accuracy) · [Capture and evaluation](../research/prospective.py) · [Shared ranking code](../preview/predictions.js)

The question is **where did an eligible player go, given that he moved?** The archive begins on the first successful capture. A historical replay cannot be inserted as a prediction for an earlier day. No simulated moves enter the public results.

## Model versions over time

In Predictions → Accuracy, open **Model versions over time** and choose a model. The timeline uses the selected market, return setting and measure. It always covers all months so changing the short-term summary window leaves the historical comparison intact. Rows use move month and the version of the last eligible forecast strictly before that move. A model change mid-month can produce two rows. Compare sample sizes before interpreting differences. Different months do not contain identical decisions.

The first capture stores per-market model identifiers in the checksummed context. The number encodes season, model revision and bonus revision. In [prospective.py](../research/prospective.py), increment the affected RELEASES entry whenever its inputs, scoring or coefficients change. Also increment dependent ensemble versions and increment BONUS_RELEASE for a changed return adjustment. Annual refits use a new season. A routine site commit alone does not change the model. Unversioned snapshots remain unversioned, even after a rerun. Saved-player first-pick alerts skip transitions across recorded versions. Only aggregate version metadata and scores go to the site.

Private experiments remain separate. The daily research job writes `data/model-versions.md` by signing month, research family, parameter fingerprint and method. Matching uses the public baseline checksum. On December 15 the three public snapshot digests and eleven private runs verified successfully. No eligible outcome had arrived, so tests used synthetic late reports and simultaneous model versions in temporary databases. Historical replays stay separate from this ledger.

## Daily lifecycle

1. The existing 7 AM Pacific publication runs `python -B research/run_daily.py`. The publisher checks today's roster and database, enriches the player profiles and finds the matching source bundle by completion time.
2. Record the current and following season payroll tables and contract years from the matching FanGraphs RosterResource feeds. Fetch a fresh depth chart for each club. Retain the MLB rows, roles, projected playing time, WAR, service time and source load dates. A capture date describes when we observed these inputs. Some projections may have been published earlier or be missing. These records enable future feature tests. The current models still use their existing inputs.
3. Node runs the same ranking function the browser uses. Save each eligible player's ordered team weights for all applicable models. Save free agency with return advantage both on and off. For trades remove the incumbent benchmark and normalize the other 29 shares. The stored trade tendency is separate from the destination scores. Shares are relative weights, not calibrated probabilities.
4. In one SQLite transaction, insert the first snapshot of the Pacific day, the observations and the player forecasts. Preserve the capture time, Git revision and a SHA-256 digest of the compressed inputs and forecasts. Same-day retries preserve the original record. The separate 17-model winter comparison retains its prior rules and history.
5. Each refresh reads official signing and trade events. Use the earlier of reported and effective dates as the cutoff. Look up the latest saved day strictly before the move. No matching player or wrong market means no score. For trades the seller must match the frozen origin. Duplicate reports and a second transfer using an already spent forecast cannot earn extra credit. Late reports can add results for earlier days. First-seen outcome rows persist, so source corrections require review.

## Player history

On a player page choose **Prediction history**. The three leading clubs come from the first successful capture each day, using Combined for signings and Control & payroll for trades. Signing forecasts also include the optional return advantage. Each share is rounded to 0.01 percentage points after ranking. Ties retain the site’s ordering. Each bar is relative to that day's leader. The changes filter keeps the initial record, market changes and changes in club membership or order. Dates without a forecast remain gaps. The UI never reconstructs missing days from current scores.

The exporter projects each immutable day into a private cache keyed by the snapshot digest and publishes validated numeric rows in 64 hashed files. The browser fetches one file on demand. No player names, payroll inputs or contract details are included in those files. Run `node research/check_history.cjs --live` to verify the page. The extra date in the test is confined to that browser tab.

## Reading the results

Select signings or trades and a measure. Change the window to the last 30 or 90 calendar days, inclusive of the refresh day, or use the full archive. Filter dates refer to moves. Ties divide credit across available places and share their average rank. For example, a two-way tie for first earns 0.5 first-place credit and a rank of 1.5. Every model in a market sees the same moves. Small samples can be misleading. Aggregate scores span model revisions, which can be audited using the Git revision on each day.

## Agreement and calibration

**First choice matches** uses only the most recent archived day. For each player a model votes for its unique first choice. A tie abstains. A club needs at least four of seven signing votes or five of nine trade votes. The count includes each qualifying player once. The optional lead filter counts a vote only if that model's first club leads its second by at least 0.5 percentage points. See the [concentration study](concentration.md). Return advantage changes the signing votes. The move window affects scored outcomes only. The models share data and design choices, so agreement is descriptive.

**How well do model shares match results?** groups eligible completed moves by the share assigned to the leading destination. The bands start at 0%, 5%, 10% and 20%, inclusive. Each row compares the average top share to actual first-place credit, including fractional credit for ties. For example, an average share of 8% and an observed hit rate of 4% suggests overconfidence in that sample. These are destination weights conditional on a move. The table cannot estimate how likely someone is to move.

The paired difference compares each player's first-place credit to Combined without return advantage for signings or Control & payroll for trades. Positive values favor the selected model. The baseline stays fixed even when return advantage changes. Group same-day trades between the same two clubs in both directions and treat each signing separately. This approximates deal boundaries and can split three-team trades or combine unrelated swaps.

For N players in G groups, let d be the mean credit difference. Within each group sum individual differences minus d to get a residual. The estimated variance is the sum of squared group residuals times G / ((G − 1) × N²). Show d ± 1.96 standard errors, bounded by the possible range, only with at least 30 groups and 10 groups containing a differing credit. These are approximate pointwise intervals. Repeated comparisons across models, correlated decisions across clubs and changes in model versions can all weaken their interpretation. No model is promoted automatically.

## C3 private release review

Registration 1 starts December 16, 2026 Pacific. Run `python -B research/release_review.py` in a checkout containing the archives or supply `--data` with the publisher data directory. It reads both SQLite files in read-only transactions and prints aggregate JSON. It never collects, backfills, publishes or changes rankings. Run after the daily refresh finishes.

- **Question.** Among tracked free agents who change clubs, does distributing projected playing time across eligible positions improve first picks over rolling vacancies? Lock `vacancy-v1/rolling` and `dated-openings-v1/shared_slots`. The primary-only alternative remains exploratory. A changed scoring revision requires a new registration. Annual parameter updates are permitted with identical same-day parameters for both forecasts.
- **Dates.** November through February by transaction day, including only the post-registration part of the first winter. Use the earlier of official and effective transaction dates from the archive. For known earlier agreements, maintain ignored `data/review-agreements.json` as an array of triples `[playerId, "YYYY-MM-DD", "YYYY-MM-DD"]` giving MLBAM ID, transaction day and earliest known agreement day. No news feed runs. Verify dates and missing agreements before interpreting results.
- **Matching.** Use the latest public archive day strictly before the cutoff for both forecasts. A missing candidate that day counts against coverage even if an older pair exists. Exclude untracked players, returns, ambiguous same-day moves and stale forecasts crossing a previous transaction. Count tracked switches missing either private forecast in the denominator. Check public and private digests, matching rolling weights, unchanged return mass and all 30 clubs. Remove the origin and normalize the 29 external destinations. Ties split credit. Missing role stays in the unknown group.
- **Monitoring.** While collecting, inspect latest capture dates, missing days relative to public refreshes, and paired counts by role and winter. A null latest capture means that version has never been saved. Check publisher refresh logs for gaps in both archives. The report hides scores until the first March 1 with two represented winters and at least 200 matched switches. It truncates later winters. Preserve the private report and input copies at review time since late transactions or corrected agreement dates could change a rerun.
- **Decision.** Require ≥95% paired coverage, first-choice gains in at least two winters and a positive lower endpoint of the paired 95% percentile bootstrap interval (10,000 draws resampling players with replacement, seed 20261216). Allow at most one percentage point worse top-five credit, 0.01 worse mean natural log loss and one percentage point worse calibration. Calibration sums absolute differences between total leading shares and first-choice credits within the existing four bands, divided by paired decisions. Player resampling does not capture all correlations across organizations or markets.
- **Follow-up.** A failed check means hold. Passing means manual review of missing data, subgroup results, dates, individual examples and rollback readiness. Neither outcome authorizes publication or repeated testing on the same sample. Trade buyers require their own registration.

**First capture audit, December 16, 2026.** The publisher recorded all 90 free agents with both private versions and matching rolling scores. All 30 clubs were present and all original-club shares matched. The public digest and private checksums passed. No eligible signing had resolved. December 15 had only the rolling version and is outside enrollment.

## C3 trade buyer trials

Run `python -B research/trade_review.py --data PATH_TO_PUBLISHER_DATA`. This private read-only report registers two independent comparisons starting in 2027. It tests the existing full package model against the default control and payroll model, revision 1. It cannot validate an uncaptured historical challenger such as deadline pressure.

| Trial | Exact frozen board | Outcome window | First possible review |
| --- | --- | --- | --- |
| Winter | November 1 | November 2 through February 28 | March 2029 |
| Deadline | July 1 | July 2 through official deadline inclusive | After the 2028 deadline |

Enter verified deadline dates in the private file `data/official-deadlines.json`, mapping four-digit year strings to ISO dates. An unknown date pauses that trial. No substitute cutoff dates, backdating or pooling markets. A revision change requires registration again. Verify collection continuity, date sources and any earlier known agreements before interpreting a result.

Score each tracked player's first recorded trade when the source matches the frozen origin. Report mismatches, ambiguous moves and later trades separately. This measures buyer accuracy conditional on moving. It says nothing about the chance of being traded. All 29 external clubs must have positive shares. Split tied ranks fractionally. Same-day transactions connected by a club form one approximate deal, including untracked legs. Separate deals involving the same team may merge, and staggered announcements may split one package. An incomplete pair removes the entire tracked deal from scoring and counts against coverage.

Review once at the first closed window with 150 matched deal groups across at least two represented seasons. Hide results beforehand. Use the [registered buyer metric](research-baseline.md), mean natural log loss with equal weight per deal. Require a positive lower endpoint of a paired 95% percentile interval for loss reduction (10,000 deal draws with replacement, seed 20261216), improvement in two seasons, lower loss than uniform and more first-choice credit. Require ≥95% tracked player coverage. Permit at most one percentage point worse top-five credit or player-level calibration error in the same four bands as signings. Inspect role and year splits and correlated club decisions manually. Each trial is exploratory with no automatic promotion. Archive the reviewed inputs and output privately.

## Operations

- `data/prospective.sqlite3` stays on the publisher outside Git, outside the rotating source folders and outside the static export. The browser receives validated summaries and on-demand top-three player histories. Full rankings, contracts in the archive and roster inputs stay private. Back up the database with SQLite's backup API. A lost day cannot be recreated prospectively.
- `python -B research/prospective.py` verifies each day's record count and digest in read-only mode. A digest checks for accidental corruption. It is not an external timestamp or a signature.
- Ordinary `--reuse-current` releases read the archive without collecting more data. For first-time setup on an already refreshed day use `python -B research/run_daily.py --reuse-current --archive-today`. This requires network access for the depth charts. If collection fails, correct the source issue and retry that day. Never substitute a later chart for an earlier snapshot.
- Run `python -B research/check.py` for regression checks and `node research/check_prospective.cjs --live` for the browser smoke test. The test exercises future scored states in a disposable browser page only.
