# Can a club afford the deal?

**Keep the public model unchanged.** In four winter replays the main payroll adjustment improved the probabilities assigned to actual destinations but cost one first choice among switchers. Prior spending patterns were more promising. They need a fresh test.

## Results for players who left

These are the same 460 signings as the [roster openings study](playing-time.md). Each row changes one adjustment on the frozen rolling forecast. The two first-choice columns show correct picks. The final columns include openings. Higher top-five accuracy and lower log loss are better.

| Adjustment | Without openings | With openings | Top five | Log loss |
|---|---:|---:|---:|---:|
| None | 25 | 29 | 25.22% | 3.3279 |
| Payroll size × projected price | 26 | 29 | 25.43% | 3.3185 |
| Room after guarantees | 29 | 26 | 25.43% | 3.3215 |
| Also reserve for controlled players | 28 | 28 | 25.22% | 3.3228 |
| **Average room over projected term** | **26** | **28** | **24.78%** | **3.3217** |
| Same room with no price scaling | 26 | 25 | 23.70% | 3.3296 |
| Continue half the latest annual payroll change | 26 | 27 | 24.78% | 3.3199 |
| Prior free-agent annual dollars | 24 | 27 | 26.30% | 3.3175 |
| Frequency of three-year or longer deals × term | 25 | 31 | 25.43% | 3.3252 |
| Prior dollars and multiyear frequency × price | 26 | 31 | 25.87% | 3.3205 |
| Half spending habits, half average room | 25 | 30 | 25.65% | 3.3204 |

The primary adjustment gained two correct picks and lost three. The paired 95% interval for the first-choice difference spans −1.82 to +1.31 percentage points. The spending blend gained three and lost one. Its interval spans −0.63 to +2.10 points. The blend's two net gains were among the 139 players with crowd estimates. Switching its new candidate inputs to prior-year training alone yielded 29 correct. The frozen benchmark and prices of earlier signers remain unchanged in that sensitivity test.

Reassigning club histories 999 times gave a first-choice tail estimate of 11.9% for the spending blend and 14.9% for multiyear frequency. Corresponding log-loss estimates were 0.3% and 2.9%. These are exploratory checks across multiple variants. They do not account for searching many alternatives.

## Other decisions

| Correct first choices | Original | Openings | + average room | + spending habits | + multiyear frequency |
|---|---:|---:|---:|---:|---:|
| Combined, all 552 signings including returns | 39 | 40 | 39 | 37 | 39 |
| Control and payroll, 337 winter trade buyers | 13.07 | 18 | 19 | 20 | 22 |

The last three columns each adjust the openings model independently. Ties split credit. Trade buyer top-five accuracy stayed at 21.96% with multiyear frequency, below the original 23.88%. Its log loss of 3.3762 also trailed the original 3.3731. All four additional first choices came from the 131 trades with salary information. The shuffled first-choice estimate was 4.7%, with 33.2% for log loss. Treat this as a hypothesis about buyers' willingness to commit, especially given limited coverage and differences between control and guarantees.

## Projecting a contract

The [FanGraphs tracker](https://www.fangraphs.com/roster-resource/free-agent-tracker) provides crowd medians for 180 of 552 cases. Use only unique name matches. Fill gaps with separate log annual value and log years regressions trained on earlier winters, beginning with 2021. Inputs include age when available, prior salary, position group, workload, quality and three performance percentiles. Clip estimated annual value to $0.7–50M and term to 1–12 years. The crowd series is historical and lacks exact publication timestamps in this cache.

| Mean absolute error on 352 matched deals | Annual value | Length | Annual value × years |
|---|---:|---:|---:|
| Earlier winters only | $3.49M | 0.70 years | $16.17M |
| Crowd where available, regression elsewhere | $2.34M | 0.51 years | $10.14M |

This subset requires observed years and positive annual value. The remaining signings stay in the destination tests. Total value here ignores options, incentives, deferrals and discounting. A player on a minor league deal may have a very different cost from an estimated MLB contract.

## Reconstruction rules

1. Verify all five original and openings destination metrics against locked artifacts before scoring 2022–25. Include only prior winters in training and the last one to three completed winters of matched free-agent signings in club spending. Exclude the candidate from the club ledger and spending history.
2. Use end-of-season payroll as a reference budget. Subtract remaining guaranteed base salaries. Count a traded player only once. Transfer costs on earlier moves and use projected cost for earlier free-agent signings. Freeze the trading board before November transactions. Retained salary, opt-outs, buyouts and cash exchanges are unresolved.
3. Approximate [service eligibility](https://www.mlb.com/glossary/transactions/service-time) by adding a season to opening service. Reserve $0.75M below three years and the larger of $1.5M or 135% of prior salary from three through five, only without a guarantee. Unknown service adds no reserve. This is a sensitivity assumption. It misses Super Two, partial service and non-tenders. Hold the reserve flat for the multiyear comparison. No tax accounting or hard payroll ceiling is inferred.
4. Average commitments over rounded projected years. For trades use estimated remaining control and current or guaranteed salary. Standardize room within eligible teams and multiply by 0.10 and annual price divided by $12M, capped at twice the weight. Multiyear history counts deals of three or more years and ramps up from one to four projected years. Never assume the eventual destination's contract.
5. In the private research checkout run `python -B research/affordability.py` with NumPy, the C1/C2 caches and historical tracker files. The December 15 artifact `affordability-v1-146f27d39ce1.json` contains input hashes, coefficients, coverage, per-winter scores, concentration, calibration, paired comparisons and placebo results. No extra daily job or public forecast change.

Next, freeze the two spending challengers before testing market competition. Obtain dated arbitration and tax payroll snapshots before treating reconstructed room as actual budget capacity.
