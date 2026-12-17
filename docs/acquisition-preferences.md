# Do measured acquisition preferences help predict destinations?

**Decision on December 15, 2026.** Keep the current public rankings and daily models. The preference adjustment lost four first picks among 460 free agents who left their prior club. It gained one winter trade destination, a result readily reproduced by random club assignments. No club-trait combination qualified for a public ranking.

This study concerns **where a player goes given a move**. It does not change estimates of who will be traded. All seasons have been inspected previously. The results measure historical performance and require prospective confirmation before release.

## B2 · Which traits repeat?

[Earlier cohort and metric definitions](research-baseline.md) · [Validation code](../research/trait_validation.py)

For every eligible MLB acquisition, compare the player's pre-move percentile with the mean of at least three distinct other players in the same season, market, level, role, position and workload group. Remove the player's own results and the acquiring club's other acquisitions from the reference. Keep trades and signings separate. These reference players completed moves. We cannot tell which other players were available or received offers.

All 558 earlier estimates reproduced exactly, including the player counts, percentile differences and uncertainty measures. Assign a status in the following order.

| Evidence screen | Estimates | Interpretation |
| --- | ---: | --- |
| Fewer than eight players or three seasons | 463 | Insufficient coverage |
| Sign changes or inadequate support on wider matching | 53 | Unstable estimate |
| Stable but fails the shuffled-club check | 42 | Direction repeats, evidence remains inconclusive |
| Clears all checks | 0 | Eligible for further review |

For stability, require the sign to survive removing any one player and any one season. Replace the original workload splits at 200 and 400 PA or BF with a split at 300. Require the same sign and minimum sample in that sensitivity check. Apply the same eight-player and three-season rule in each randomization.

Shrink a raw gap by n/(n+10), counting each player once per club, market and trait. This provisional setting lets us compare traits on a common percentile scale. Shuffle destination labels 499 times within the original comparison groups, keeping a player's measurements together on each acquisition. Rebuild the peer references after every shuffle. Compare each absolute shrunken gap with the **largest** eligible gap in each shuffled run. Require a plus-one adjusted tail fraction of at most .05. The smallest observed fraction was .628. The screen is deliberately conservative. Completed-move samples, shared deals and incomplete tracking limit inference.

### Example · Boston fastball extension

Twelve matched Boston pitching signings across 2021–25 averaged the 59.3rd percentile in extension. Their matched reference averaged 45.3. The observed difference of +14.0 points shrank to +7.6. The player-level standard error of the raw gap was 9.7 points. Omitting a season left gaps between +9.1 and +24.1. The direction persisted but the multiple-comparison screen failed. Only four trades qualified, too few to draw a separate conclusion. This is a descriptive finding about these players, with no claim about scouting intent.

### Does the gap predict next year's acquisitions?

Predict the next matched player-trait difference from earlier winters. Exclude the player from all earlier club **and peer** records and rebuild affected groups. Give missing history a zero gap. The table shows mean squared error in squared percentile points. Lower is better. Each row uses the same observations for every penalty. Compare penalties within rows because wider matching changes the eligible sample.

| Workload matching | Years | Player-trait observations | Raw | +5 | +10 | +20 | +40 | Zero gap |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Original | 2022–24 | 1,859 | 1222.9 | 909.4 | 892.5 | 884.7 | 881.4 | **879.0** |
| Original | 2025 | 661 | 1209.2 | 1007.3 | 990.7 | 982.5 | 979.1 | **977.2** |
| Wider | 2022–24 | 2,250 | 1210.6 | 897.2 | 882.6 | 876.3 | 874.0 | **873.0** |
| Wider | 2025 | 697 | 1177.3 | 963.5 | 943.0 | 932.5 | 928.1 | **925.6** |

The simple zero-gap forecast won all four comparisons. Leave the preference contribution at zero for public scoring.

## C2 · Incremental destination replay

[Replay code](../research/preference_replay.py) · [Locked C1 cases and model register](research-baseline.md)

Use the original C1 choices, training weights, fallback guesses and dates. Check every case digest and reproduce all five baseline metrics within 1e-9 before scoring a challenger. Existing models already contain some historical context. This measures the incremental effect of the new matched traits.

For each candidate and club, multiply the player's distance from the 50th percentile in units of 25 points by the club's shrunken historical gap in units of 10 points. Average across the player's observed metrics. Missing club evidence contributes zero. The fixed test adds 0.1 times this score to each destination logit. The entire 30-club profile is generated before removing the source in 29-club tasks. This experiment intentionally uses weak signals to test their joint value, independently of the publication screen.

Only earlier winter cohorts enter the added feature. November forecasts use the completed season's traits. July forecasts use the preceding completed season so second-half information cannot enter. Remove the candidate from historical matches and their reference pools before building each profile. Winter and deadline buyers use prior winter trade history. Deadline-specific acquisition history remains a distinct future experiment.

### Fixed adjustment against actual moves

First-choice ties split credit. Arrows show baseline → adjusted. Covered counts indicate that at least two destinations had different preference scores. Retain all uncovered cases. The two signing populations overlap. Each pair of buyer models scores the same trades.

| Task and baseline | Covered / total | First credit | Top five | Log loss |
| --- | ---: | ---: | ---: | ---: |
| Signings including returns · Combined | 552 / 552 | 39 → 36 | 26.45% → 25.91% | 3.34435 → 3.34495 |
| Signing departures · Combined | 460 / 460 | 26 → 22 | 24.78% → 24.78% | 3.33859 → 3.33935 |
| Signing departures · Rolling | 460 / 460 | 25 → 25 | 23.48% → 23.70% | 3.33572 → 3.33636 |
| Winter · Control & payroll | 155 / 337 | 13.07 → 14.07 | 23.88% → 24.32% | 3.37314 → 3.37269 |
| Winter · Need | 155 / 337 | 16.57 → 18.07 | 22.39% → 23.43% | 3.37447 → 3.37402 |
| Deadline · Need | 220 / 449 | 16.25 → 15.25 | 17.82% → 19.82% | 3.36730 → 3.36707 |
| Deadline · Pressure | 220 / 449 | 22 → 20 | 22.72% → 22.27% | 3.33218 → 3.33195 |

The winter Control & payroll gain came entirely from the winter starting in 2024. In 999 placebo runs, reassign each whole franchise profile to a random club consistently across years. The plus-one fraction matching or beating this first-choice score was **60.6%**. All seven paired log-loss sensitivity intervals crossed zero. Interpret the first-choice interval cautiously when only a single decision changes. These are exploratory diagnostics, with no adjustment across candidate models.

Stronger shrinkage (+40) recovered three of the four lost Combined departure picks. It still trailed baseline. A separate adaptive test chose the adjustment from 0, .05, .1, .2 and .4 by earlier out-of-sample log loss, starting at zero. Both winter models chose zero in every fold. No variant warrants a daily challenger.

### Reproduction

Use the ignored historical cache, NumPy and the original [B1, C1 and B2 inputs](research-baseline.md). Run from the development checkout.

```sh
python -B research/trait_validation.py
python -B research/preference_replay.py
python -B research/check.py
```

The reference private outputs are `evidence-v2-494f1ed9a2a2.json` and `preference-test-v1-6e5c6c456adc.json`. The latter includes per-year scores, coverage, calibration, concentration, paired results and fitted slopes. The destination run took about 14 seconds locally with one OpenBLAS thread. No deployment assets, daily runtime or production model weights were added.

**Next test.** Evaluate roster openings using only charts frozen before the forecast. Report coverage first. Keep the historical workload proxy separate from real projections. For trades, prioritize the 182 winter cases without differentiating trait evidence before considering finer splits.

## Persistence and transaction sensitivity

On December 17 we reconstructed all 558 estimates for 30 clubs using the reviewed acquisition cohort. Run these commands with the same ignored inputs used above.

```sh
python -B research/trace_trait.py --club 111 --market signing --trait fastball_extension
python -B research/trace_trait.py --club 110 --market signing --trait angle
python -B research/trait_persistence.py
```

The trace verifies the frozen artifact and every rebuilt count, gap, season and uncertainty estimate before printing the selected MLB IDs and references. It averages repeat acquisitions within player before pooling players. The live Team tendencies view uses a broader historical comparison with recency weights. Its numbers can differ from this matched study.

### Would the direction repeat?

Compare adjacent two-winter periods. Remove players appearing in the later period from the earlier period before building either the acquiring club or its peer references. Require observations from both winters on each side. Each row counts club, market and trait combinations. The windows overlap across rows and related traits can share players.

| Earlier → later winters (start years) | Same direction with ≥2 players per period | With ≥4 | With ≥8 |
|---|---:|---:|---:|
| 2021–22 → 2023–24 | 15/37 | 5/9 | No cases |
| 2022–23 → 2024–25 | 46/88 | 16/32 | No cases |

In the second comparison, Boston’s matched signing gap for fastball extension fell from +17.45 to +0.71 percentile points. Baltimore's signing gap for arm angle was −7.16 then −32.42 points with just three players in the smaller window. Neither trade comparison had enough observations across the two periods. These are small descriptive samples. Neither team preference is established.

### Does one deal matter?

The 734 move rows represent 674 distinct transaction ID and date pairs. Omit one transaction at a time, removing all its players and rebuilding affected references for every club. Of the 95 estimates initially meeting the eight-player, three-season minimum, 35 lost their original direction under at least one omission and 23 fell below minimum coverage. The union contained 47, including seven that had survived the earlier direction checks. None cleared the original multiple-testing screen. Retain the evidence requirement and repeat when additional winters are available.
