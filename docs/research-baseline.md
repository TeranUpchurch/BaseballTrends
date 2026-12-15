# Acquisition cohorts and forecast benchmarks

December 15, 2026 · B1 and C1 · Exploratory research

The two studies answer different questions. B1 asks which traits show up in acquisitions. C1 asks where the first signing of a player's winter went. A player traded twice belongs in two B1 events. For C1 a trade as the first qualifying move removes that player from the signing study.

## B1 · What can we measure?

[Build the cohort](../research/acquisition_cohort.py) from the 2021–25 [season fixtures](tendencies.md). All 30 clubs appear in each pool. Winter runs from November 1 through February 28 following each completed season. Roster rows use the season profile's club. Event rows use the destination recorded on the transaction. A trade's explicit origin takes precedence over season affiliation and earlier acquisitions. Waiver arrivals update the known club. A season affiliation is a proxy when a source team is unavailable. The source files are reconstructed and can be revised.

| Pool | Records | At least one trait | At least one matched trait |
| --- | ---: | ---: | ---: |
| MLB season profiles | 4,311 | 4,308 | 4,305 |
| Winter signing records | 6,422 | 509 | 478 |
| Winter trade records | 624 | 225 | 189 |
| Top 300 picks per draft | 1,500 | 1,500 | 1,500 |

- Collapse same-day duplicates by player, market and destination. Keep different players in one deal. The audit found 25 duplicates, 123 same-club moves and 198 records missing a player or valid destination. A further 5,904 records lacked a known prior club. Those remain in coverage only.
- Keep minor league workload separate. Classify by highest available level with at least 30 PA or BF when no MLB profile qualifies. The five archived level codes do not distinguish DSL from other rookie leagues. Missing role and level stay unknown. The signing pool includes 4,078 unknown levels. The raw totals are wider than the group with measured MLB traits.
- Match within market, season, level, role, position group and workload band (below 200, 200–399, 400+ PA or BF). Each other player supplies at most one observation per trait. Omit the subject and players acquired by the same destination for that event. The references for acquisitions are **completed movers**. These data cannot identify every offer, available alternative or organizational preference. Draft comparisons use 30-pick blocks within class, with pitcher and high school indicators only.
- A match requires just one peer for this audit. No club rankings follow from this rule. B2 needs leave-one-out stability checks, thresholds, interval estimates and feature coverage by club. The existing public Team tendencies panel still uses its earlier methodology.

## C1 · Decisions registered before the next experiment

[Evaluation rules](../research/evaluation_rules.py) separate the targets below. All historical winters have been inspected. Use them for development only. Future confirmation requires forecasts frozen before an outcome, common eligible cases and a predeclared observation period.

| Decision | Eligible observations | Choices | Primary score |
| --- | --- | ---: | --- |
| Return | Qualifying signings | Stay or leave | Brier |
| Destination given departure | Team changers | 29 | Log loss |
| Full signing destination | Qualifying signings | 30 | Log loss |
| Winter or deadline trade occurrence, evaluated separately | At-risk roster at cutoff, including non-movers | Yes or no | Brier |
| Winter or deadline buyer, evaluated separately | Confirmed traded players from the respective risk set | 29 | Log loss |

Winter opens November 1. The deadline study starts July 1 and must use the official deadline for each year. Freeze all at-risk players before labeling moves. Cross-check roster membership, distinguish same-day packages and define handling for subsequent trades before scoring. The four trade tasks have contracts only. Their risk sets and results remain open.

### Signing register · winter-signings-v1

[Run the benchmark](../research/signing_benchmark.py) using prior winters only for training. First eligible event per player-winter follows the existing [winter replay](competition.md). Keep first signings with a completed MLB profile and a known original club. All models share player, date and observed destination. Opening features are fixed on November 1. Rolling inputs stop before the signing date. No same-day signing enters its own predictors. Missing profiles are excluded for every comparator. Existing feature builders retain their own imputation rules. Incomplete folds and changes to the locked case digest stop the run.

| Winter start | Eligible | Missing MLB profile | Returns | Use |
| --- | ---: | ---: | ---: | --- |
| 2021 | 63 | 898 | 14 | Initial training |
| 2022 | 158 | 1,271 | 24 | Replay |
| 2023 | 135 | 1,244 | 24 | Replay |
| 2024 | 135 | 1,242 | 19 | Replay |
| 2025 | 124 | 1,263 | 25 | Replay |

The private report stores the training winters, fitted weights, model columns, penalties, club order, feature and source hashes, outcome digest and exclusion counts. Uniform splits ties fractionally. Frequency uses earlier observed destinations with one pseudocount per club. Need uses column 1 with ridge 0.1. Combined uses all 25 features with ridge 0.5. Its all-winter fit reproduced the deployed coefficient file to within 5 × 10⁻⁹. For departure predictions, remove home and renormalize. Rolling, Changes and Competition + Changes use movers only with ridge 2. The [player return model](two-stage.md) uses ridge 0.1. The prior hybrid uses a smoothed earlier return rate, the learned hybrid uses the player's return estimate, and both distribute remaining mass according to Combined. The optional return bonus instead adjusts home odds by the historical return rate relative to uniform.

### Four-winter replay

| Given departure · 460 players | First | Top 5 | Top 10 | Mean rank | Log loss |
| --- | ---: | ---: | ---: | ---: | ---: |
| Uniform | 3.45% | 17.24% | 34.48% | 15.00 | 3.3673 |
| Prior frequency | 4.82% | 20.80% | 39.67% | 13.79 | 3.3772 |
| Need | 3.27% | 17.72% | 35.44% | 14.61 | 3.3644 |
| Combined | 5.65% | 24.78% | 42.39% | 13.09 | 3.3386 |
| Rolling | 5.43% | 23.48% | 45.43% | 12.85 | 3.3357 |
| Changes | 5.65% | 25.00% | 45.00% | 12.84 | 3.3387 |
| Competition + Changes | 6.09% | 24.78% | 45.00% | 12.86 | 3.3392 |

Compared with Combined, Competition + Changes gained 11 first picks and lost nine. A 2,000-draw paired sensitivity analysis with crossed player and winter exponential weights spans −2.48 to +4.46 percentage points at the 2.5th and 97.5th percentiles. Four winters are too few for a firm conclusion. Rolling had the lowest log loss. The private report also includes calibration bins, fractional favorite counts by club, actual counts and a concentration index.

Of 552 signings, 92 returned. The return Brier scores were 0.14072 for the historical rate, 0.13659 for the player model and 0.15293 for unboosted Combined. Lower is better. On all 30 clubs, the prior hybrid picked 93 first (3.2384 log loss), the return bonus picked 92 (3.2450), the learned hybrid picked 91 (3.2226), and unboosted Combined picked 39 (3.3444). A strong return preference can score well by repeatedly picking home. Report the 29-club evaluation separately.

### Reproduction and preservation

Run locally with NumPy and the private historical cache available.

```sh
python -B research/acquisition_cohort.py
python -B research/signing_benchmark.py
python -B research/check.py
```

The first two commands produce content-addressed JSON in ignored data/backtest/history and a return reliability SVG beside the benchmark. The original cohort and benchmark artifact prefixes were 4dc0637298e5 and d6c6e311ff5a. Numeric libraries can affect the benchmark hash. Keep the files private. The case digest guards the inspected population. A source revision requires review and a new version before changing that population.

The [daily archive](prospective.md) already preserves the first snapshot per day and its Git revision. C1 still needs explicit per-model versions attached to daily forecasts and a verification pass across historical revisions. Keep the public rankings unchanged until confirmation.
