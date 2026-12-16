# Can trained rankers improve destination forecasts?

**Decision on December 15, 2026.** Keep the public rankings unchanged. The calibrated blend improved trade forecasts over roster openings alone. The earlier market-specific rules still picked more correct buyers. No trained method consistently improved first choices while protecting both top-five results and probability quality.

## Results after training began

Each cell counts correct first choices. The switches are a subset of the signings, so never sum these columns. Trade results are conditional on moving. The tests cover winters starting in 2023–25 and deadlines in 2023–26.

| Method | Switches / 326 | All signings / 394 | Winter trades / 259 | Deadline trades / 364 |
|---|---:|---:|---:|---:|
| Frozen C1 forecast | 20 | 25 | 8 | 16 |
| Roster openings | 24 | 27 | 14 | 19 |
| Earlier market rule | 26 | 27 | 23 | 23 |
| Regularized conditional regression | 15 | 23 | 15 | 20 |
| Pairwise logistic ranking | 15 | 23 | 17 | 20 |
| Shallow boosted trees | 27 | 28 | 12 | 22 |
| **Primary calibrated blend** | **24** | **26** | **19** | **21** |
| Compact regression on the earlier rule | 22 | 24 | 19 | 25 |
| Boosted stumps on the earlier rule | 26 | 27 | 20 | 19 |
| Conservative update | 25 | 27 | 21 | 22 |
| Second probability blend | 24 | 26 | 19 | 21 |
| LambdaRank-style trees | 23 | 30 | 15 | 20 |

The earlier rule adds [spending habits](affordability.md) to [openings](playing-time.md) for switchers. The winter buyer rule also counts previous deals from seller to buyer. July uses [prior roster overlap](connections.md) with openings. For all signings the comparison remains Combined plus openings. Each trial holds that model's original-club probability constant and redistributes only the remaining mass. The switch-only forecast starts from a different rolling model.

### Did better picks come at a cost?

In each row, read **openings → market rule → primary blend**. More top-five hits and lower log loss are better. Intervals measure the blend's change in first-choice percentage points versus openings using the existing 2,000 paired player and year reweightings.

| Market | Top-five hits | Log loss | First-choice change, 95% interval |
|---|---|---|---|
| Switches | 90 → 90 → 84 | 3.3253 → 3.3178 → 3.3316 | −2.62 to +2.14 |
| All signings | 108 → 108 → 109 | 3.3338 → 3.3338 → 3.3348 | −1.98 to +1.50 |
| Winter trades | 58 → 66 → 67 | 3.4000 → 3.3903 → 3.3878 | −1.50 to +7.04 |
| Deadline trades | 81 → 84 → 78 | 3.3425 → 3.3393 → 3.3242 | −3.68 to +4.75 |

- Winter gained ten correct picks and lost five versus openings. Four of the five net gains came in the 2024 winter. Giving each transaction one total vote regardless of package size yielded first-choice rates of 4.93%, 9.53% and 7.55%, respectively. The second blend had the lowest winter log loss (3.3776) but only 19 first choices.
- The deadline blend gained 14 picks and lost 12. Equal-trade first-choice rates were 5.64%, 7.37% and 7.00%. The compact regression got 25 first choices but 80 top-five hits versus the prior rule's 84. LambdaRank-style trees got 89 top-five hits but only 20 first choices.
- For switchers, boosted trees found one extra first choice versus spending history but lost 13 top-five hits. Across all signings the top-weighted trees gained three first choices at the cost of four top-five hits and worse loss (3.3408). No confidence interval for the primary first-choice difference excludes zero.

## How the tests work

1. Rebuild the same decision sets from [C1](research-baseline.md) and experiments 1–5. Verify original, openings and market-rule scores against the locked results. Each decision has 29 alternatives evaluated together. IDs label players, teams and trades for grouping and evaluation only. Retain fallback cases. Fit alternative choices only on players who left. The model cannot use a re-signing as an external destination.
2. Freeze each season before training on strictly earlier forecasts in its own market. Use 2022 as a cold start with unchanged opening odds for the primary model. Including 2022 produces 29/460 switches, 39/552 signings, 23/337 winter buyers and 23/449 deadline buyers. The main table omits that fold. Older seasons still contribute to the underlying benchmarks.
3. Compare within-player feature differences. Fit scale on the training years only. Include original roster, payroll or standings inputs, projected room, [acquisition traits](acquisition-preferences.md), nearest moves and relationships. Add winter cost and contract signals and signing-specific [market competition](market-competition.md) when available. July has no year-end contract data. The full design has 66 columns for signings, 38 for winter trades and 21 for July. Some are redundant or sparse.
4. Fit regularized conditional logit and winner-versus-alternative pairwise logistic models around opening odds. Use 32 depth-two gradient-boosted trees with grouped softmax gradients, training quantile splits, shrinkage and minimum leaf support. Split each transaction's training weight among its eligible players. The tree and linear implementations use NumPy and require no external training service.
5. The primary blend pools the openings control and three trained models. Weights are proportional to exp(−0.5 × earlier held-out total log loss). Choose the probability temperature from 0.8–2 using earlier held-out forecasts and a penalty for moving away from one. Compare model calibration, multiclass Brier score, first/top-five/top-ten, mean rank, loss, team concentration and yearly outcomes. Calibration uses the same preceding seasons for estimating weights and temperature. Evaluation always uses a later season.
6. Exploratory runs start from the market rule and use a smaller set of prior findings. Compare stronger regularization, 16 boosted stumps, a half-strength average adjustment, a second calibrated blend and 32 depth-two LambdaRank-style trees. The latter weight winner-versus-alternative pairs by differences in discounted rank, sharing tied discounts. These variants were developed after inspecting primary results.

### What mattered

Removing the relationship inputs from the primary blend reduced winter first choices from 19 to 15 and deadline first choices from 21 to 19. Removing acquisition features reduced winter picks to 14 while improving winter log loss. Removing competition inputs kept 24 first choices for switchers and improved top-five hits from 84 to 88. These exclusions refit the learners and blend. They leave the underlying openings forecast intact, so they measure incremental features only. Equal player weighting instead of package weighting reduced winter hits from 19 to 14 and deadline hits from 21 to 17.

**Limits.** These seasons informed earlier model choices. The rolling test prevents later labels from training earlier folds, but cannot provide independent prospective confirmation. The available winters are few, the original inputs are reconstructed and top-choice rates are low. Preserve the simpler rules as future comparisons. Test a probability-focused winter blend and the compact deadline ranker privately on new transactions before considering promotion. The next C2 research question is whether timestamped public interest adds information.

## Reproduce

Use the same ignored local caches as [experiment 5](connections.md), plus NumPy. From the repository root run the following in PowerShell.

```powershell
$env:OPENBLAS_NUM_THREADS='1'
python -B research/ranking_inputs.py
python -B research/ranking_replay.py ranking-inputs-cbb5edd37e6e.npz
python -B -m unittest discover -s research -p test_rankers.py
```

Use the input filename printed by the first command if serialization differs. The loader verifies its digest and disables pickle. The December 15 run produced `ranking-v3-2fb01ab281b6.json` in the ignored history directory. It records fitted parameters, feature order, calibration settings, diagnostics, yearly comparisons and sensitivity runs. The four primary fits took about eight seconds combined on the development machine after input preparation. Saved primary fold parameters occupied roughly 107 KB of JSON. Neither build is scheduled and no forecast archive or website files change.
