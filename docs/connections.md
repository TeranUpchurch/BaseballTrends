# Do clubs bring players back or target the same type?

**Keep the current rankings.** Giving former clubs a 50% boost to relative odds hurt first choices in all four comparisons. The ten closest acquisitions also lost ground among free agents changing clubs and at the deadline. The offseason trade result was sensitive to how often each club acquired that role.

## Same players, same destinations to choose from

Correct first choices for the [openings benchmark](playing-time.md) and three preselected adjustments. Each column starts from the same benchmark. The first two rows overlap.

| Market | Decisions | Openings | Former MLB club | Ten closest, adjusted for volume | Both |
|---|---:|---:|---:|---:|---:|
| Switches · rolling | 460 | 29 | 20 | 22 | 14 |
| All signings · Combined | 552 | 40 | 35 | 41 | 38 |
| Offseason buyers · control and payroll | 337 | 18 | 17 | 19 | 15 |
| Deadline buyers · pressure | 449 | 21 | 20 | 16 | 16 |

The original club's probability stays fixed for all signings. A different team can still overtake it. The switch and trade tests rank only the 29 alternatives. Trade results answer where a traded player went, conditional on a trade. They do not estimate whether he was available.

| Market | Top-five hits, control → former → similar | Log loss, control → former → similar |
|---|---|---|
| Switches | 116 → 110 → 103 | 3.32793 → 3.33684 → 3.32795 |
| All signings | 149 → 139 → 133 | 3.33648 → 3.34405 → 3.33769 |
| Offseason | 74 → 77 → 79 | 3.37648 → 3.37932 → 3.37543 |
| Deadline | 106 → 94 → 101 | 3.33879 → 3.33589 → 3.34767 |

Lower log loss rewards assigning more probability to actual destinations. Former clubs received 28 switchers against 31.8 expected by summing their original buyer probabilities, six offseason trades against 6.9 and 27 deadline trades against 19.8. The deadline odds improved slightly even though first and top-five accuracy fell. Organization-only ties accounted for just one, two and one actual moves respectively.

### What counts as a connection?

- Collect 360 [MLB full-season rosters](https://statsapi.mlb.com/api/v1/teams/111/roster?rosterType=fullSeason&season=2018&date=2018-10-31) for 2014–25 and 240 [October 31 organizational snapshots](https://statsapi.mlb.com/api/v1/teams/111/roster?rosterType=fullRoster&season=2018&date=2018-10-31) for 2018–25. Validate team IDs, roster types and sizes. Collapse 138 duplicate organization entries. Exclude ambiguous multi-organization snapshots from that signal.
- Look back eight seasons ending before the decision year. Use the same cutoff for July and winter. Test three-year recency, repeated seasons and four-year organization-only membership separately. Overlap counts distinct historical MLB roster peers on the buyer's cutoff roster. Shared season rosters cannot establish that two players were teammates on the same date.
- Use only earlier decision years for comparison players, starting in 2021. Replay winters 2022–25 and deadlines 2022–26. Match within the same market and role. Keep one eligible prior move per other player and exclude the subject. A club's counts reflect the tracked cohort, not its entire transaction history.
- Compare workload and performance, position, and measured traits such as extension, pitch usage, contact, chase and fielding. Deadline tracking uses the previous completed season. Allow one additional year of fallback. Use an explicit distance penalty when fewer than three traits overlap. Split ties at the neighborhood boundary.
- Subtract each club's expected count based on its share of the eligible role pool. Add 0.10 logit per standardized unit, clipped at three. Use zero when the ten neighbors exhaust the pool. The score distinguished clubs for 450 switches, 540 overall signings, 297 offseason trades and all 449 deadline trades.

### Did teams repeat their preferences?

In 499 randomizations of prior buyers within year and role, preserving acquisition counts, the estimated fractions matching or beating the observed first-choice result were 71.6% for switches, 46.8% for offseason trades and 90.2% at the deadline. This gives little evidence for a repeatable player-type advantage. Three and 25 neighbors also failed to improve first choices for switchers. With the [spending adjustment](affordability.md), the ten-player signal fell from 31 to 24 correct switches and from 20 to 18 offseason buyers.

## The stronger trade leads

These are exploratory follow-ups selected after inspecting the first replay. The same market and earlier-year restrictions apply throughout. Transaction counts cover only moves represented in the eligible cohort. In particular, the seller-to-buyer feature measures whether eligible players previously moved in that direction. It does not identify which front office initiated a deal.

| Offseason signal | First of 337 | Top five | Log loss | First, equal weight per trade |
|---|---:|---:|---:|---:|
| Openings | 18 | 74 | 3.37648 | 5.05% |
| Usual role volume | 24 | 86 | 3.37773 | 7.73% |
| Ten closest without volume adjustment | 24 | 86 | 3.36942 | 7.07% |
| Count earlier players from this seller | 24 | 81 | 3.37248 | 7.80% |
| Count earlier transactions in this direction | 25 | 81 | 3.37230 | 8.02% |
| Count earlier transactions either way | 18 | 85 | 3.37178 | 6.48% |
| Equal blend of directional deals and raw neighbors | 25 | 86 | 3.36860 | 7.60% |

For the last column, divide one unit of credit among the eligible players in each of 229 transactions. The directional model gained ten picks and lost three, with first-choice differences of 0, +3.2, +1.5 and +3.1 percentage points across winters. On the spending benchmark it moved from 20 to 28. Its paired 95% interval on openings was −0.18 to +5.42 percentage points. Across 999 franchise permutations, first-choice and loss tail estimates were 0.2% and 8.0%. These checks do not correct for testing multiple alternatives.

At the deadline, directional history went from 21 to 22 first choices but lost seven top-five hits. Roster overlap moved from 21 to 27, with 106 top-five hits in both cases and log loss of 3.33569 versus 3.33879. Equal weighting across 316 transactions raised first-choice accuracy from 5.12% to 6.91%. That gain reversed in the last year and the paired interval spans −2.21 to +5.19 points. Free-agent switches fell from 29 to 23 with roster overlap.

**Next test.** Freeze directional transactions for winter, overlap for July and the raw-neighbor blend as separate challengers. Evaluate against fresh deals, including package-level credit. Keep personal relationships, agent ties and geographic preferences out of these results. The available records do not establish them.

## Reproduce privately

With the existing C1, B2 and C2 caches plus NumPy, run from the repository root.

```sh
python -B research/collect_connections.py
python -B research/connection_replay.py
python -B -m unittest discover -s research -p test_connections.py
```

The collector reuses cached files. The replay checks all five locked destination metrics before comparison and verifies the home probability on every signing. The December 15 artifact `connections-v1-40ee2c01b45f.json` contains 600 input hashes, annual and overall scores, paired comparisons clustered by player and year, event-weighted trade results, calibration and placebo checks. Keep the raw data and replay artifacts local. No published or daily forecast was changed.
