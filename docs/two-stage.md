# Two-stage signing forecasts

[Offline training](../research/fit_two_stage.py) · [Daily scoring](../research/two_stage.py) · [Earlier private experiments](shadow.md)

**Question.** Given that a free agent signs with an MLB club, how likely is he to return? If he leaves, which of the 29 other clubs fits best? This study cannot predict retirement, an overseas move or remaining unsigned.

1. Estimate a return probability **p** using ridge logistic regression. The selected model uses role, workload, performance, catcher status and three within-role percentiles. The intercept is unpenalized. We also tested features describing the prior club.
2. Fit a separate conditional logistic model using **only team changers**. Remove the incumbent from each training and prediction candidate set. The chosen model uses all 25 [Combined features](winter.md), including position depth, payroll, record, acquisitions and player interactions.
3. Assign p to the prior club and divide 1 − p across the other teams in proportion to the second stage's weights. If p is 20% and the favorite among alternatives has a conditional share of 30%, its overall share is 24%. The private player table displays the conditional percentages.
4. The **hybrid** keeps the learned p but uses the existing Combined ranking among the other teams. This isolates the benefit of estimating returns separately.

## Evaluation

Each winter trains only on previous winters, beginning in 2021–22. Select the feature set and ridge penalty independently by mean log loss during 2022–23 through 2024–25. Return selection tested four sets and three penalties, choosing player features at 0.1. Destination selection tested three sets and three penalties, choosing all inputs at 2. The last winter was excluded from this tuning. Previously studied winters, reconstructed data and historical salary estimates cannot establish future performance. Refit on all 615 eligible signings (106 returns) for the daily experiment.

| 2022–23 through 2025–26 | Return Brier ↓ | First if leaving | Top five if leaving | Overall log loss ↓ |
|---|---:|---:|---:|---:|
| Earlier return frequency | 0.14036 | — | — | — |
| Combined | 0.15293 | 5.65% | 24.78% | 3.34435 |
| Combined with return boost | 0.14286 | 5.65% | 24.78% | 3.24500 |
| Two-stage | 0.13659 | 4.35% | 23.26% | 3.22593 |
| Hybrid | 0.13659 | 5.65% | 24.78% | 3.22258 |

There were 552 signings, including 460 team changers. Brier is the mean squared error of the return probability, with return coded as one. For the destination columns we remove the incumbent and renormalize every model before scoring actual movers. The return boost cannot change that order. The overall measure uses all 30 clubs and all signings. The training script reports paired Brier differences with approximate intervals grouped by player to account for repeat appearances.

Across the four winters the Brier difference versus the fixed boost was −0.00627, with an approximate 95% interval of −0.01299 to +0.00045. The interval includes zero.

In 2025–26 alone, 99 of 124 players changed teams. Two-stage captured 30 of those 99 in the conditional top five versus 27 for Combined. It got eight first choices versus nine. Return Brier was 0.15550 versus 0.16455 with the fixed boost. There is no automatic promotion.

## Reproduce and operate

- In the development checkout with historical fixtures and NumPy, run `python -B research/fit_two_stage.py`. It checks performance and emits the private `data/backtest/history/two-stage-2026.json` fixture. Review its checksum before copying it to the publisher. It is bound to the exact 2026 landing source.
- The normal daily publisher runs both experiments. Private rankings use a separate `two-stage-v1` key in `data/shadow.sqlite3`. The existing `signings-v1` rows and public forecasts stay unchanged. Keep both private parameter files available.
- Read `data/two-stage-report.md` on the publisher. It includes the latest return and leave estimates, top three conditional alternatives and matched results for each stage and the 30-club distribution. Like the existing archive it uses the latest strictly earlier snapshot. Missing days are excluded from every comparison. Use `python -B research/shadow.py --capture-today` for same-day initialization or recovery after the public archive exists. Never backfill historical days.
