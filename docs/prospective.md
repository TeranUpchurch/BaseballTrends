# Prospective forecast archive

[See daily accuracy](https://baseballtrends.pages.dev/#predictions/accuracy) · [Capture and evaluation](../research/prospective.py) · [Shared ranking code](../preview/predictions.js)

The question is **where did an eligible player go, given that he moved?** The archive begins on the first successful capture. A historical replay cannot be inserted as a prediction for an earlier day. No simulated moves enter the public results.

## Daily lifecycle

1. The existing 7 AM Pacific publication runs `python -B research/run_daily.py`. The publisher checks today's roster and database, enriches the player profiles and finds the matching source bundle by completion time.
2. Record the current and following season payroll tables and contract years from the matching FanGraphs RosterResource feeds. Fetch a fresh depth chart for each club. Retain the MLB rows, roles, projected playing time, WAR, service time and source load dates. A capture date describes when we observed these inputs. Some projections may have been published earlier or be missing. These records enable future feature tests. The current models still use their existing inputs.
3. Node runs the same ranking function the browser uses. Save each eligible player's ordered team weights for all applicable models. Save free agency with return advantage both on and off. For trades remove the incumbent benchmark and normalize the other 29 shares. The stored trade tendency is separate from the destination scores. Shares are relative weights, not calibrated probabilities.
4. In one SQLite transaction, insert the first snapshot of the Pacific day, the observations and the player forecasts. Preserve the capture time, Git revision and a SHA-256 digest of the compressed inputs and forecasts. Same-day retries preserve the original record. The separate 17-model winter comparison retains its prior rules and history.
5. Each refresh reads official signing and trade events. Use the earlier of reported and effective dates as the cutoff. Look up the latest saved day strictly before the move. No matching player or wrong market means no score. For trades the seller must match the frozen origin. Duplicate reports and a second transfer using an already spent forecast cannot earn extra credit. Late reports can add results for earlier days. First-seen outcome rows persist, so source corrections require review.

## Reading the results

Select signings or trades and a measure. Change the window to the last 30 or 90 calendar days, inclusive of the refresh day, or use the full archive. Filter dates refer to moves. Ties divide credit across available places and share their average rank. For example, a two-way tie for first earns 0.5 first-place credit and a rank of 1.5. Every model in a market sees the same moves. Small samples can be misleading. Aggregate scores span model revisions, which can be audited using the Git revision on each day.

## Operations

- `data/prospective.sqlite3` stays on the publisher outside Git, outside the rotating source folders and outside the static export. Only validated dates, counts and model summaries go to the browser. Back up the database with SQLite's backup API. A lost day cannot be recreated prospectively.
- `python -B research/prospective.py` verifies each day's record count and digest in read-only mode. A digest checks for accidental corruption. It is not an external timestamp or a signature.
- Ordinary `--reuse-current` releases read the archive without collecting more data. For first-time setup on an already refreshed day use `python -B research/run_daily.py --reuse-current --archive-today`. This requires network access for the depth charts. If collection fails, correct the source issue and retry that day. Never substitute a later chart for an earlier snapshot.
- Run `python -B research/check.py` for regression checks and `node research/check_prospective.cjs --live` for the browser smoke test. The test exercises future scored states in a disposable browser page only.
