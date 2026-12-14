# Why did the Angels lead so many forecasts?

[Explore the archive](https://baseballtrends.pages.dev/#predictions/accuracy) · [Inspect one club](../research/diagnose_club.cjs) · [Replay past winters](../research/concentration.py)

On December 13, 2026, with return advantage off, the Angels won a majority of first-place votes for 29 of 90 eligible free agents. Those were 21 of 33 relievers, all five catchers and three of four third basemen. No starter or outfielder contributed. A club can win many close races with very little weight in each.

## Where the signal comes from

- **Depth coverage.** The Destination model measures playing time using qualifying single-team MLB seasons of at least 100 PA or BF, adjusted for known exits and arrivals. For a candidate from another organization the Angels had 844 qualifying relief BF (second-lowest), zero catcher PA and 304 third-base PA. Starter volume was 3,123 BF. Zero here describes a gap in the model's comparison pool. It does not imply that the club has no catchers.
- **Team record.** The model learned a negative coefficient on standardized wins. A 62-win record adds about 0.204 to the Angels' log weight for each player in Destination. The same positive contribution across many players can dominate small differences between clubs. The richer models also use interactions. Several share data, features or fitted components, so seven votes are correlated.
- **Sensitivity.** Remove the need contributions from every club in all seven production models, hold other contributions fixed and recalculate first places. Angels majorities fall to zero. Removing record alone gives zero too. Removing recent moves instead raises them to 36. These are diagnostic interventions on scores, not estimates of what would happen under a different roster.
- **Margins.** Destination picked the Angels first 38 times, with a median lead of 0.29 percentage points. Its Angels shares summed to 3.93 across the 90 players. Combined had 15 first places and a sum of 3.78. These relative weights have not been calibrated as signing probabilities. Requiring every vote to lead by at least 0.5 points leaves four Angels majorities and 14 overall. This optional display filter keeps the original denominator, scores and archive intact.

## What survived a replay?

Use the [November 1 feature reconstruction](winter.md), train on earlier seasons starting with 2021–22 and score the following four winters. Keep all 30 clubs, including re-signings, with no return multiplier. The 552 signings cover 433 distinct players. In this sample 19 went to the Angels. The Combined model had 29 first-place credits for the Angels **across all four winters**. That number coincidentally matches the separate daily majority count above.

| Combined variant | First | Top five | Log loss | Average annual peak | Angels picks |
|---|---:|---:|---:|---:|---:|
| Current | 7.07% | 26.45% | 3.3444 | 25.6% | 29 |
| Half record effect | 6.52% | 26.27% | 3.3448 | 23.3% | 31 |
| Half need effect | 6.16% | 22.83% | 3.3495 | 30.8% | 27 |
| Include smaller workloads | 6.88% | 25.36% | 3.3453 | 25.5% | 32 |
| Half exposure correction | 7.25% | 25.00% | 3.3442 | 18.2% | 24 |
| Prior volume residual | 7.25% | 27.36% | 3.3402 | 27.0% | 25 |
| Residual + half exposure | 7.79% | 25.36% | 3.3400 | 21.2% | 21 |

Average annual peak is the mean across winters of the largest single club share of first-place credits. Smaller is less concentrated. Log loss measures the weight on the observed club, with lower better. The goal is predictive performance. Equalizing all clubs would discard real differences in hiring.

Exposure subtracts a fraction of each club's mean logit across the entire eligible preseason profile pool, neutralizing projected salary for that reference pool. The residual adds the log ratio of prior observed signing counts to summed fitted weights, with 20 added to both counts for smoothing. The workload test adds single-team players below 100 PA or BF to the workload term and its interactions and refits. It leaves quality, role peers and projected retention alone. No variant penalizes a specific club.

**Decision.** Keep the current ranking. The joint correction got four more first choices and six fewer top-five matches. Its first-place difference of +0.72 percentage points has an approximate 95% interval of −0.94 to +2.38 points, grouping repeated signings by player. The residual alone improved the top five by five hits but increased the average peak. On the latest 124 moves it had nine first choices versus ten for Combined. These exploratory comparisons reuse previously studied winters and have no multiple-testing correction. Historical salary estimates or corrected source records may incorporate later information. A future comparison should freeze challengers before new moves and evaluate them separately.

## Reproduce

Run `node research/diagnose_club.cjs 108` with the matching enriched local preview to recompute model contributions. A later snapshot will differ. Run `python -B research/concentration.py` with NumPy, the private season fixtures and MLB seasonal feeds. The script evaluates Combined, Winter and a compact Destination reconstruction, plus a uniform reference. It reports the earlier, latest, pooled and team-changing samples with fractional ties. It never reads future transactions to construct an exposure pool or writes to the production archive.
