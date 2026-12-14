# Where does a free agent go if he leaves?

This experiment keeps the [two-stage](two-stage.md) return probability fixed and ranks 29 alternative clubs. It runs privately after the daily archive. Nothing here changes the public rankings.

## New-club results

Each November–February test uses only earlier winters for training, starting with 2021–22. The 460 team changes across 2022–23 through 2025–26 exclude re-signings. Each row uses the same candidates and outcomes. Lower log loss means the model assigned more probability to the right clubs on a geometric average basis.

| Model | First | Top 5 | Top 10 | Mean rank | Log loss |
|---|---:|---:|---:|---:|---:|
| Two-stage | 4.35% | 23.26% | 42.61% | 13.10 | 3.34262 |
| Hybrid | 5.65% | 24.78% | 42.39% | 13.09 | 3.33859 |
| November vacancies and room | 3.48% | 23.26% | 43.91% | 13.02 | 3.33906 |
| Updated vacancies and change | 5.43% | 23.70% | 45.22% | 12.86 | 3.33996 |
| Updated payroll and change | 5.00% | 22.83% | 41.96% | 13.07 | 3.34001 |
| Rolling vacancies and room | 5.43% | 23.48% | 45.43% | 12.85 | 3.33572 |
| Rolling plus both changes | 5.65% | 25.00% | 45.00% | 12.84 | 3.33874 |

Rolling reduced log loss versus two-stage by 0.00690. The approximate player-clustered 95% interval for the difference is −0.01345 to −0.00035. This exploratory interval ignores multiple comparisons and shared team and winter shocks. Individual winters remain uncertain. Hybrid beat rolling on log loss in 2025–26 (3.29707 vs 3.31990). Wait for new outcomes before considering a public change.

| Winter | Movers | Two-stage first | Rolling first | Two-stage log loss | Rolling log loss |
|---|---:|---:|---:|---:|---:|
| 2022–23 | 134 | 4 | 5 | 3.35396 | 3.34981 |
| 2023–24 | 111 | 5 | 8 | 3.33871 | 3.32959 |
| 2024–25 | 116 | 3 | 3 | 3.34608 | 3.33883 |
| 2025–26 | 99 | 8 | 9 | 3.32761 | 3.31990 |

## Inputs and limitations

- The existing 25 inputs already include November depth and guaranteed salary. Each extension keeps the same conditional ridge penalty of 2. Hybrid uses the existing all-signing fit with the origin removed at scoring.
- Reconstruct November 1 and the day before each signing. Replay October onward by player ID. Remove departures and transfer workload and estimated salary once on an acquisition. Exclude the subject and all same-day moves. Daily forecasts include moves through the frozen date and can only score on later dates.
- Project a share of a regular workload from seasonal PA or batters faced. Weight by guaranteed contract, estimated control, unknown or expiring status. Subtract from one regular per hitter position, three outfielders, five starters or eight relievers. Compare clubs on standardized openings, payroll room and interactions with projected price and each other.
- Payroll room uses prior payroll less estimated retained cost. Guarantees use next year's base salary. Other salaries use previous pay or a $0.8M fallback. A new signing consumes estimated cost, even when his actual deal differs. This misses salary sharing, options, owner decisions and untracked players. Historical player profiles require one team and 100 PA or BF. Salary projections and contract sources can be revised. These replays approximate what was knowable.
- Only the prospective chart variant substitutes archived projected playing time (600 PA, 155 starter innings or 60 relief innings per regular) and next-season estimated payroll. Generic utility roles are unassigned. It borrows rolling weights until enough dated chart history exists to train independently.

## Reproduce

With the existing private season, stats and landing caches and NumPy, run `python -B research/fit_vacancies.py`. The ignored `data/backtest/history/vacancy-2026.json` is tied to the exact landing fixture. Install it beside the other private parameters on the publisher. Keep the parameter file fixed for this experiment version.

Normal daily refresh captures `vacancy-v1` once per day in `data/shadow.sqlite3` and updates `data/vacancy-report.md`. Retry with `python -B research/shadow.py --capture-today` against the same frozen refresh. Controls come from that day's two-stage record. All comparisons require the same pre-signing forecast date. Missing days are counted separately. No historical backfill is allowed.
