# Does competition between free agents improve the first pick?

**Two more correct destinations in 460 team changes.** The most accurate variant added competition to the existing model that tracks changes in roster needs and payroll. Both extra hits happened in the first two winters. Keep this private while new signings accumulate.

## Walk-forward results

Each November–February test uses only earlier winters for fitting, starting with 2021–22. The task is to select one of 29 new clubs given that a player leaves. The same [vacancy replay](vacancies.md), eligibility, salary estimates and ridge penalty apply throughout. Every model sees the same signings.

| Model | First | First % | Top five | Log loss ↓ |
|---|---:|---:|---:|---:|
| Rolling | 25 | 5.43% | 23.48% | 3.33572 |
| Rolling + available rivals | 27 | 5.87% | 24.57% | 3.33586 |
| Rolling + signed rivals | 24 | 5.22% | 23.70% | 3.33594 |
| Rolling + both | 26 | 5.65% | 24.35% | 3.33607 |
| Changes | 26 | 5.65% | 25.00% | 3.33874 |
| Changes + both | 28 | 6.09% | 24.78% | 3.33918 |

| Winter | Movers | Rolling | Rolling + both | Changes | Changes + both |
|---|---:|---:|---:|---:|---:|
| 2022–23 | 134 | 5 | 5 | 4 | 5 |
| 2023–24 | 111 | 8 | 9 | 10 | 11 |
| 2024–25 | 116 | 3 | 3 | 3 | 3 |
| 2025–26 | 99 | 9 | 9 | 9 | 9 |

The 0.43 percentage point gain over Changes has an approximate 95% paired interval of −0.17 to +1.04 points, clustered by player. With only two discordant outcomes, this normal approximation is fragile. The exploratory comparisons also share team and winter shocks. Neither combined model improved pooled log loss. The latest winter had one new hit and one lost hit for Rolling + both.

## Mechanics

1. Replay transactions from October 1 strictly before each signing date. Declarations and releases add players. Signings move them to the signing club. Trades, waiver claims and retirements remove them from this market. Exclude the candidate. No eventual signing list is used to infer who was available.
2. Compare players in the same position group (including grouped outfielders, starters and relievers) on workload, OPS or negative ERA and three role-specific percentiles. Similarity falls exponentially with squared distance.
3. Spread each available rival's weight across clubs according to current openings and payroll flexibility. Higher workload and performance increase the influence of payroll. The rival's previous team gets four times the demand weight. That multiplier is a modeling assumption. A separate feature tracks unsigned incumbents.
4. Track signed substitutes at the buyer, a recency-weighted count with a 14-day half-life and losses at former clubs. Fit the destination weights on movers. Preserve the original two-stage return probability in every daily forecast.

The transaction feed can miss declarations. Released players may never seek a deal. The single-team, 100 PA/BF profile cutoff misses some rivals. Roles do not account for every position switch. Historical costs and coverage are reconstructed. These signals estimate competition without observing actual bids.

## Daily operation

Run `python -B research/fit_competition.py` with NumPy and the private season and landing caches. Install the ignored `competition-2026.json` beside the vacancy parameters. The daily refresh captures `competition-v1` once in the private shadow database and scores later signings against the same frozen controls. Retry the current day with `python -B research/shadow.py --capture-today`.

The private `data/competition-report.md` shows matched first-choice changes, the current Rolling + both forecasts and one replay per tracked November-onward signing with a comparable active candidate. Each replay replaces that signing with free agency and recomputes payroll, roster coverage and competition, keeping other transactions fixed. The largest absolute change in conditional probability is shown per signing. This sensitivity check does not establish causality. Public forecasts and their history remain unchanged.

## December 16 scenario audit

Replayed the December 16 snapshot and its checksum-verified private competition archive. Both model variants reproduced all 90 candidate distributions with the original events (absolute tolerance 1e-10). A missing baseline match or ambiguous signing now stops the scenario report.

We reversed each of 75 signings separately, keeping other events fixed. Each comparable free agent contributed 29 conditional destinations, excluding his original club. This yields 1,443 signing/substitute pairs and 41,847 club comparisons. A player or club can appear repeatedly.

| Absolute shift in Rolling + both | Cases | Same direction in Changes + both | Same direction and clears threshold in both |
|---|---:|---:|---:|
| ≥ 0.01 pp | 6,242 | 6,208 | 5,887 |
| ≥ 0.05 pp | 1,456 | 1,456 | 1,421 |
| ≥ 0.10 pp | 859 | 859 | 859 |
| ≥ 0.25 pp | 48 | 48 | 48 |
| ≥ 0.50 pp | 5 | 5 | 5 |

The median absolute change was **0.00512 percentage points** in Rolling + both. Conditional first choices changed in 36 of 1,443 pairs (2.5%) and 42 (2.9%) respectively. Ranking changes can reflect near ties. The two specifications share training inputs and assumptions. Agreement doesn't demonstrate improved accuracy or identify a causal effect.

**Decision.** Keep this private. Reporting only the largest change per signing overstates typical sensitivity. Check multiple dated snapshots and score eventual destinations against the frozen controls before considering any aggregate for publication. The new sensitivity table follows the existing private signing examples. No per-player scenario data enters the site.

### Across archived dates

Run `python -B research/scenario_audit.py --root data` on the archive host. The script opens the databases read-only, checks public and private payload digests and the parameter files, matches each refresh timestamp and reconstructs prices from the corresponding dated tracker. Reproducing the unchanged forecasts is mandatory. Only aggregate counts print.

| Dates in December 2026 | Shared comparisons | Earlier shift ≥ 0.10 pp | Same direction | Still ≥ 0.10 pp in same direction |
|---|---:|---:|---:|---:|
| 14 → 15 | 40,890 | 875 | 875 | 875 |
| 15 → 16 | 40,890 | 875 | 875 | 859 |

Each comparison holds the signing identity, signing date, signing club, substitute and destination fixed. All three runs had 90 candidates. The first two days had identical counts of qualifying signing/substitute pairs. This short window has little market turnover. It cannot establish stability through an active signing period.
