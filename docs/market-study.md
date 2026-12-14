# Can roster constraints predict a trade destination?

[Try the offseason replay](https://baseballtrends.pages.dev/#predictions/replay) · [Study code](../research/partners_study.py) · [Feature definitions](../research/winter_market.py)

**Decision.** Keep the live ranking unchanged. A candidate that won on earlier winters failed to put a single destination first the next winter. The replay exposes the failure and lets readers inspect the player moves behind the scores.

## Evaluation design

Given an eligible player who moved via trade, rank the other 29 clubs. This tests destination choice conditional on a move. It cannot estimate the chance a player gets traded. Use the first qualifying transaction from November 1 through February 28, matching the existing [replay](trade-replay.md). We have 12 examples in the first training winter, then 48, 56, 36 and 65 test cases. The sample requires a prior MLB profile and an identifiable seller, so many prospects are absent.

Fit a regularized conditional logistic model using earlier winters only. For each feature set choose one of four penalties by mean log loss across the first three test winters. Select the replay's star by first-place credit over those same 140 cases, breaking ties by log loss. Split credit when clubs tie. Keep the last 65 moves apart for evaluation. That winter has informed prior research, so this remains retrospective.

| Model | Earlier first | Latest first | Latest top five |
|---|---:|---:|---:|
| Position need | 6.51% | 0.00% | 16.15% |
| Need + record | 2.86% | 4.62% | 15.38% |
| Need + control | 7.91% | 0.00% | 16.15% |
| Need + payroll room | 6.43% | 3.08% | 18.46% |
| Need + depth | 5.08% | 1.54% | 18.46% |
| Need + potential return | 5.71% | 0.00% | 15.38% |
| Need + control + room + depth | 7.86% | 1.54% | 21.54% |
| Need + all four | 5.71% | 0.00% | 12.31% |

A uniform choice averages 3.45% first and 17.24% top five. For uncertainty, resample 50 clusters of same-day moves between the same two teams 10,000 times. This keeps most package deals together but can split multi-team trades. The middle 95% of payroll room's paired differences versus need spanned 0 to +8.06 percentage points. With so few hits, even a zero-width interval for two methods that both missed every first pick says little about future accuracy. No correction for searching multiple models.

## What was knowable

All 15 nonempty combinations add to prior workload at the player's position. The other four rows preserve the existing controls. No feature reads the receiving club label or the actual return package.

- **Control** interacts estimated remaining years with need and record. Approximate one full year after opening [service time](https://www.mlb.com/glossary/transactions/service-time), taking the longer of estimated team control and guaranteed years. Only 132 of 205 test players have a control estimate. Unknown terms produce zero interactions.
- **Room** subtracts known next-year guarantees from prior estimated payroll and interacts the difference with player cost. Arbitration raises, ownership budgets, retained money and club options are unresolved.
- **Depth** estimates returning workload by position, capped at 650 PA or BF per player. Count half for unknown contracts, zero for estimated expirations and full workload for retained players. Exclude the subject. Historical pre-trade [FanGraphs projections](https://blogs.fangraphs.com/all-the-2026-projections-are-in/) were unavailable in this archive. Using later depth charts could expose the transaction being predicted.
- **Return** weights the buyer's surplus MLB depth and ranked prospects by the seller's projected positional deficits. Rank discounts and proximity to MLB are proxies for availability. Historical payroll and prospect lists may contain later corrections.

Next, freeze dated depth charts and contract inputs **before** each market opens, record predictions before transactions and evaluate another winter without changing selection rules.

## Explore the evidence

- [Ballpark fit](https://baseballtrends.pages.dev/#parks/592450) → Boston → Doubles. Left, center and right split the same estimated positioning effect into three 30-degree spray sectors. Each uses the full season denominator. Compare league markers and toggle the original model. The [positioning study](positioning.md) explains why a shallow left fielder can help or hurt depending on contact.
- [Pitch & swing changes](https://baseballtrends.pages.dev/#mechanics) → Repeatable increase. Drop one arrival season at a time and recompute the adjusted mean with 12 neutral observations. Require at least three matched years and a positive change in every recomputation. Rank by the smallest remaining estimate. The check uses rounded annual means and holds the peer model fixed. An increase in movement, usage or bat angle does not by itself establish improvement. Compare whiffs and [forecast errors](transform.md).
- [Organization roster](https://baseballtrends.pages.dev/#roster/111) → DSL → select a player → Minor league seasons. Rookie remains the statistical cohort. DSL, ACL and FCL filter the primary performance line, including prior-year fallbacks. For players who moved levels, expand the season history for additional lines. Fielding is split by position. A level total can span clubs. MLB supplies one league label per line.

## Reproduction and data boundaries

From a prepared development checkout, use the [historical inputs](../research/collect_history.py) and [season fixtures](../research/intel_seasons.py). The offline study requires NumPy. The publisher uses the standard library.

1. Run `python -B research/partners_study.py` with the deadline archives present. It prints annual comparisons and paired uncertainty and rebuilds `data/lab/destinations.json`.
2. Run `python -B research/minor_lines.py` with both years of regular-season hitting, pitching and fielding feeds for sports 11–14 and 16. The builder checks total splits, distinct player or position keys, all 14 league codes and numeric fields. Rebuild the seasonal cache after source corrections. Publish only reviewed artifacts via the [release workflow](launch.md).
3. Run `python -B research/check.py`. For an exported fixture run `node research/check_packing.cjs` and the browser tests in `research/check_minors.cjs`, `check_replay.cjs` and `check_lab.cjs`. The browser tests support `--live`.

On December 13, 2026 all 7,750 distinct IDs in the 30 MLB full-roster responses were present in the domestic snapshot before visibility rules. The two-year archive contained 67,159 lines. After joining to discoverable profiles, 53,182 lines remained for 7,500 IDs. The initial page carries an index. Expanding history fetches one of 32 content-hashed files, verified before display. The roster join refreshes daily. Missing seasons, players without recorded games and absent tracking remain unknown. A roster match cannot verify every minor league contract or every play.
