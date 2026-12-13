# Pitcher transformation projections

Open [Pitcher projections](https://baseballtrends.pages.dev/#transform/694973), search a pitcher and select a metric. Choose a club to inspect the full table, or select a row in the table to compare that metric across teams. **Historical accuracy** compares absolute errors for the same arrivals. A player fit or trade proposal can also open the selected club directly.

The 2027 scenarios cover 404 pitchers in the study before directory filters. We require the [mechanics sample](positioning.md), a 2026 single-team MLB season with 100 batters faced and at least one measured pitch type. Projection inputs come from MLB season splits, [Savant pitch movement](https://baseballsavant.mlb.com/pitch-movement), [arsenal stats](https://baseballsavant.mlb.com/leaderboard/pitch-arsenal-stats) and [usage](https://baseballsavant.mlb.com/leaderboard/pitch-arsenals).

## What the numbers mean

- A neutral projection estimates the player's next year given current skill, role, workload and age. The club projection adds the historical tendency among verified offseason arrivals, with every destination treated as a hypothetical arrival. Clubs with similar results can be indistinguishable once uncertainty is considered.
- A metric-specific 80% range describes individual outcome variation. It is symmetric before physical bounds and uses pooled historical errors across organizations. It does not measure certainty about coaching or a signing. Ranges assume the pitcher qualifies again and continues throwing the particular pitch. They are marginal ranges, so the full table need not land inside them simultaneously.
- Velocity is in mph, induced vertical break is signed and horizontal movement is magnitude in inches. Pitch-specific whiff rates and overall strikeout minus walk rate are effectiveness indicators. Rate changes are in percentage points. A higher pitch share or larger break can help or hurt. Mix shares cover four-seams, sinkers, cutters, breaking pitches and offspeed pitches, normalized to 100% over these categories. Individual new pitch identities and injury risk are outside this model.

## Estimation and checks

Train on consecutive season pairs from 2021–26. Keep same-club pitchers and confirmed winter moves. Require measured endpoints for each metric. Fit ridge regressions of annual change with standardized starting skill, age, log BF, starter status, strikeout minus walk rate and squared standardized starting skill. Clip standardized values at four standard deviations. The intercept has no penalty and other coefficients have penalty 12. For a destination, sum historical arrival residuals excluding the subject's own prior moves and divide by the number of other arrivals plus 30. Fewer than three produce zero direct adjustment. Rescaling the mix can still shift a share. Pitchers may contribute to multiple years.

For each 2023–26 test season, fit using only pairs completed earlier. Evaluate only on moves. For each metric with at least 20 forecasts, use absolute error at rank ceil(0.8 × (n + 1)) as the range radius. Test 2026 coverage with errors through 2025 only, then use all test errors for 2027. This is an empirical calibration under season and selection shifts, with no guarantee of conditional coverage for a given club.

| Outcome | Moves | Repeat last year MAE | Neutral MAE | Club MAE | 2026 inside range |
|---|---:|---:|---:|---:|---:|
| Four-seam mph | 161 | 0.727 | 0.691 | 0.688 | 32 / 40 |
| Four-seam whiff rate (pp) | 154 | 4.497 | 4.077 | 4.047 | 34 / 37 |
| Slider horizontal movement (in) | 101 | 1.132 | 1.181 | 1.177 | 22 / 27 |
| Breaking share (pp) | 188 | 6.179 | 6.038 | 6.071 | 42 / 50 |
| Strikeout minus walk rate (pp) | 188 | 4.458 | 3.835 | 3.841 | 47 / 50 |

Player characteristics explain most of the improvement. The team component often adds very little or makes errors larger. Compare the neutral column before drawing conclusions. This study leaves destination forecasts and percentile fit unchanged.

**All metrics** on the player fit chart selects the complete measured percentile profile. The count is the player's available fields. Each comparison requires three peers per field after self-exclusion. Related measurements can be correlated. The profile uses equal weights by default and supports category weights.

## Rebuild

After preparing [the annual research inputs](positioning.md), run `python -B research/transform.py` with NumPy in the development checkout. Keep data/lab/transform.json outside Git. Validate with `python -B research/check.py`, `node research/check_lab.cjs` and `node research/check_winter.cjs`. Stage the reviewed numeric table in the publisher's data/lab directory for the 2026 season. Rebuild after the next complete season before changing the year labels.
