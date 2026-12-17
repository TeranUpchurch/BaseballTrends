# Can a great season overseas predict the next one in MLB?

**Research decision · December 16, 2026.** Keep the public [league comparison](international.md) descriptive. A regularized model cut average error by **5.3%** against a simple MLB role average over 20 later players. It won only **9 of 20** individual comparisons. The uncertainty interval includes a loss, and KBO accuracy barely changed.

The question here is conditional. Given a player who moves and earns at least 100 MLB plate appearances or batters faced, how close can we get to his walk rate, strikeout rate and power? Forecasting playing time or the probability of a move requires a different cohort.

## Evidence funnel

| Step | NPB | KBO | Total |
|---|---:|---:|---:|
| Qualifying player-season lines, batting and pitching counted separately | 3,043 | 2,217 | 5,260 |
| Next-year MLB lines after removing one same-year overlap | 57 | 41 | 98 |
| At least 100 MLB opportunities | 37 | 20 | 57 |
| Earlier development years, 2019–24 | 27 | 10 | 37 |
| Later evaluation years, 2025–26 | 10 | 10 | 20 |

[Build the cohort](../research/transition_dataset.py) from 2018–25 NPB and 2019–25 KBO seasons. Match to the next regular MLB season by batting or pitching family. Keep one full MLB line per player, including multi-club seasons. One KBO player also had an MLB line in the source year. Without finer transaction timing we exclude that pair. The remaining 98 are distinct people. Forty-one fell below the MLB cutoff. Fifteen of the 57 qualifying players changed pitching roles. None of the 20 later players occurred in training.

**Link quality.** Of the 98, 89 matched by FanGraphs ID through the Chadwick Register and nine by unique normalized name and compatible birth year. Check normalized names against MLB lines and reject conflicting or ambiguous links. Four source rows failed the register check. Unlinked records can reflect missing IDs, spelling variants, low usage or no move. They cannot serve as verified negatives. Retrospective identifiers support linkage only. The projection model never uses a player's future debut date or an MLB destination as a feature.

## What worked?

Each player gets equal weight. Lower is better. The last column is the mean of three absolute errors scaled by fixed baseball units so strikeout rate doesn't dominate. A change of one unit is two percentage points of walks, five points of strikeouts, and either .050 isolated power for hitters or one point of homers per batter faced for pitchers. These are comparison weights, not a measure of runs or wins.

| [Method](../research/transition_replay.py) | 2025 · 9 | 2026 · 11 | Combined · 20 |
|---|---:|---:|---:|
| Prior MLB role average | 1.002 | 1.212 | 1.118 |
| Repeat raw source rates | 1.693 | 1.476 | 1.573 |
| Map ranks to MLB | 1.478 | 1.381 | 1.424 |
| Add historical average change | 1.141 | 1.190 | 1.168 |
| Half rank mapping, half role average | 1.114 | **1.068** | 1.089 |
| Add earlier MLB history to the half blend | 1.078 | 1.075 | 1.077 |
| Regularized regression | **0.945** | 1.153 | **1.059** |

For the regression, the paired difference against baseline was −0.059 units. Resampling players 2,000 times gave a 95% interval from **−0.179 to +0.044**. Leaving out one player at a time produced differences from −0.075 to −0.018. The interval reflects player variation conditional on these years and fitted models. Two years cannot establish stability across eras. The earlier rolling comparison slightly favored the role average, 1.057 versus 1.063 on the 32 observations with previous training examples.

### Where does the model miss?

Mean absolute errors below are **role average → regression**. Rates use percentage points. ISO uses slugging minus batting average.

| Group | Walk rate | Strikeout rate | ISO or HR rate |
|---|---:|---:|---:|
| NPB hitters · 2 | 4.81 → 3.15 | 9.27 → 8.86 | .096 → .089 |
| KBO hitters · 2 | 4.04 → 3.63 | 5.10 → 6.60 | .070 → .056 |
| NPB pitchers · 8 | 2.93 → 2.66 | 4.11 → 3.93 | 0.95 → 0.92 |
| KBO pitchers · 8 | 1.55 → 1.58 | 2.50 → 2.77 | 1.22 → 1.22 |

- **Hitter strikeouts.** All four were underestimated, by 7.73 percentage points on average. The simple historical change performed better for hitters overall. Two hitters per league cannot establish a league factor.
- **Sensitivity.** Combined error went from 1.275 to 1.151 for NPB and 0.961 to 0.967 for KBO. Among the 13 register-linked players alone the difference almost disappeared, 0.831 to 0.828. The effect of linkage is confounded with experience. Ten MLB newcomers improved from 1.635 to 1.483 while ten returnees worsened from 0.601 to 0.635.
- **Small samples.** Refitting with a 25-opportunity MLB cutoff gave 28 evaluations and errors of 1.396 versus 1.290. This changes both training and evaluation populations. It does not solve selection on playing time.
- **Uncertainty.** Use the earlier rolling absolute errors by family and metric, excluding cold starts. Take sorted error number ceil(0.8 × (n + 1)) as the radius around the estimate. For 26 earlier pitchers, radii of 3.89, 6.82 and 2.01 percentage points covered 13, 16 and 13 of 16 later outcomes. For six earlier hitters, radii of 4.70 points, 10.67 points and .084 ISO covered only 3, 2 and 2 of 4. These exploratory ranges are too fragile for player-facing forecasts.

## How the replay avoids hindsight

1. Require 100 PA or BF in the source league. Classify pitchers with at least half their appearances as starts as starters. Rank tied rates at their midpoints within league, role and year. Use the player’s **source** role to choose the prior MLB reference pool. Do not assume he keeps that role after the move.
2. Use the previous MLB season’s unweighted qualified role mean and empirical distribution. Map each percentile to the nearest order statistic. Historical change adds the mean MLB-minus-source difference of earlier hitters or pitchers to the raw rate. The history blend weights the last four years of MLB rates by opportunities divided by opportunities plus 400.
3. Fit separate ridge regressions per family and metric. Predict the scaled difference from the role mean with a constant, mapped deviation, KBO and reliever indicators, weighted prior MLB deviation and history weight. Use a fixed squared-coefficient penalty of 10 including the intercept. No tuning on the later rows.
4. Train on strictly earlier moves through 2024. Freeze the coefficients for both later years. Each year's source stats and MLB reference distribution advance as they become available. Track actual role switches and debut status only for reporting. The [seven-player pilot](international.md) already examined some 2026 outcomes. This is a historical evaluation with previously inspected data, not prospective confirmation.

## Reproduce

From a clean checkout with Python 3.13, exercise the pipeline using only synthetic records.

```sh
python -B -m unittest discover -s research -p test_transition_replay.py -v
```

The tests change later outcomes and roles and assert that earlier predictions and calibration radii stay fixed. They also cover ambiguous names, source-year overlap, short samples and the prior MLB window.

For the full replay, use permitted local inputs or run the first command with network access and curl. The [collector](../research/transition_sources.py) skips existing files. Use a fresh folder for a new vintage. Each command accepts the same optional `--folder` argument.

```sh
python -B research/transition_sources.py
python -B research/transition_dataset.py
python -B research/transition_replay.py
```

The ignored `data/transition-study/` directory holds 70 inputs, a private `cohort.json` with per-file SHA-256 hashes and row-level linkage evidence, and an `evaluation.json` with forecasts, errors, splits and uncertainty checks. December 16 cohort SHA-256 was `ab07bf5307c3ea55312aa38b8c52b822aeac7f0c7ffcf049c120ddf2d7223b7e`. Upstream revisions can change fresh downloads. The replay runs independently of daily publication.

**Sources and credit.** Player identity links use the [Chadwick Baseball Bureau Register](https://github.com/chadwickbureau/register/tree/836c6e8ad3904d175a6efa858eccc54a59bb8b53), available under the [Open Data Commons Attribution License](https://opendatacommons.org/licenses/by/1-0/). Rates come from FanGraphs [NPB](https://www.fangraphs.com/leaders/international/npb) and [KBO](https://www.fangraphs.com/leaders/international/kbo) leaderboards and [MLB regular-season stats](https://statsapi.mlb.com/api/v1/stats?stats=season&group=hitting&sportIds=1&season=2025&playerPool=ALL&gameType=R&limit=30000). The historical change benchmark follows the idea in [Creating a Projection for Munetaka Murakami](https://blogs.fangraphs.com/creating-a-projection-for-munetaka-murakami/). The repository publishes methods and aggregate results only.

## Forward check · 2027

On December 16, 2026 the [one-time forecast build](../research/transition_freeze.py) refit the seven methods on the 57 qualified historical transitions above, including the earlier test years. The 13 hitters and 44 pitchers train separately. It generated seven rate vectors for each of **718 qualifying 2026 performance lines** before 2027 MLB results. These include 387 NPB and 331 KBO lines. Current reserve status is irrelevant to this rate experiment. No signing or playing-time probabilities are implied.

**Version 1 commitment.** SHA-256 of the private file `international-2027-v1.json` is `fee8b9b86bb323c63fb16d7440c4f074f3de073eca52954efe909e48a20f7100`. Only the digest and code are in Git. The file lives alongside the cohort in the ignored study folder. The build uses exclusive creation and verification checks every byte. Preserve the private original when changing machines or worktrees.

```sh
python -B research/transition_freeze.py verify fee8b9b86bb323c63fb16d7440c4f074f3de073eca52954efe909e48a20f7100
python -B -m unittest discover -s research -p test_transition_freeze.py
```

To reproduce in a separate study folder, first rebuild the cohort, then run `python -B research/transition_freeze.py --folder STUDY freeze SOURCE_DIR`. Provide the four 2026 NPB and KBO leaderboard files using the naming convention in the collector. A re-created vintage cannot replace the original.

**Scoring protocol.** Track signed players with a documented MLB organization acquisition between their final source-league game and MLB Opening Day. Include minor league contracts and players who never appear. Verify every source ID and MLBAM ID against a dated transaction before recording it in a private JSON object keyed by `league:UPID:bat` or `league:UPID:pit`. Each value contains a numeric `mlbam` and an HTTPS `source` for that move. The scorer checks record structure. Evidence and completeness require human review. At freeze time 86 lines had register links, 630 lacked usable links and two had conflicts. Keep frozen predictions unchanged when identities are resolved. Record missing eligible players separately.

After the 2027 regular season ends, add complete MLB season files for hitting and pitching to the study folder using the same API parameters as the historical collection. Run `python -B research/transition_freeze.py score DIGEST PATH_TO_ENTRANTS_JSON`. Distinguish 2026 overlap, absent MLB lines, 1–99 PA or BF, and 100+ opportunities in the same batting or pitching family. Seven profiles already had known 2026 overlap. Recheck it using verified IDs. Report pitching role changes separately among qualifiers.

Use the frozen regression against the role average as the primary comparison. Keep all other methods exploratory. Report player-level wins, scaled loss, rate errors and uncertainty. A single small season or a gain confined to one league does not justify publishing projections. No daily jobs or public rankings have changed.
