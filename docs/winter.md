# Player fits and winter forecasts

## What to use

- **Player fits** opens on All metrics. The selector includes broad profiles, specialist groups and individual stats. The chart preference stays in this browser. Scatter shows club rank on the horizontal axis and fit on a labeled, zoomed vertical scale. The bar charts use 0–100.
- **Predictions** ranks 29 destinations conditional on a move. The optional previous club switch reserves the observed five-winter return fraction (106 of 615 signings) and scales down the other shares. No previous club identity enters the model.
- **Predictions → Trade scenarios → Destination** opens an experimental candidate list. Change Rank by to see destination share alone. Use Build trade to inspect terms or Team needs to review alternatives. The simulator applies separate value assumptions.
- **Accuracy over time** compares 17 rankings with the same eligible outcomes. Recorded scores require a forecast from an earlier date. A club's model share is a relative weight. It is not a calibrated chance of signing or trading for that player.

## Statistical profiles

Each player contributes the available numeric fields in the metric explorer, including season statistics, tracking groups, FanGraphs and physical measurements. Repeated custom mixes and redundant tracking splits are skipped. Similar statistics from different sources can remain correlated. Each has equal initial weight, so large categories have more influence. The category multiplier changes the weight of each included metric. Narrower profiles allow direct comparisons of related skills.

Use 100 minus weighted mean absolute percentile gap. Exclude the subject and repeated IDs. Require at least three measured peers **per metric**. A missing value has no weight. Counts may differ between teams, so check coverage before interpreting small gaps. For nearest players, require at least 60% of the best peer overlap in that club, select the three nearest, then score metrics shared by all three. The Similar tab screens against the best overlap across eligible individuals. Trends hold player performance fixed and align changes by metric key.

## Evidence and questions

[MLB's landing spot analysis](https://www.mlb.com/news/predicting-landing-spots-for-mlb-free-agents-c261106902) pairs needs and spending capacity. [FanGraphs' contract review](https://blogs.fangraphs.com/evaluating-our-free-agent-contract-predictions/) distinguishes market-wide and player-specific performance. Test estimated salary interacted with team payroll, and rerun without those estimates.

[MLB's starting pitcher trade preview](https://www.mlb.com/news/starting-pitcher-trade-candidates-2025-26-mlb-offseason) considers team needs and control. [FanGraphs' trade rankings](https://blogs.fangraphs.com/2026-trade-value-nos-31-40/) include money owed and future projections. This baseline predates [the contract and acquisition experiments](tendencies.md). Today's contracts and prospect ranks stay in the simulator. Using them for old trades would introduce hindsight.

## Design

Use seasons 2021 through 2025 with November 1–February 28 moves. A player needs 100 MLB PA or batters faced for one organization. Count the first MLB-club signing or trade including minor deals. Transaction ID plus player ID preserves the different legs of a trade. The five winters contain 509 signing changes, 106 returns and 217 trade participants meeting the filters. An earlier version collapsed shared transaction IDs. Older summaries from that version are superseded.

Follow [chronological validation](https://scikit-learn.org/stable/modules/generated/sklearn.model_selection.TimeSeriesSplit.html) with expanding whole winters. Fit on earlier years, compare mean log loss across the winters starting in 2022–24 and report 2025–26 separately. This last winter was already explored in prior releases. Inputs use earlier transactions only, excluding the outcome day. Roster estimates are incomplete. The effective date can follow public reporting. Historical payroll, stats and salary pages may be revised and we cannot guarantee when each crowd estimate was published. A second replay fixes roster state on November 1. Both are retrospective.

The offline grid evaluates seven fitted feature families at three regularization strengths for signings, and both trades-only and pooled samples for trades. Additional checks cover style alone, dropping salary, recent-only training, adding style, an ensemble and candidate screens. The compact offline sensitivity fit uses 65 steps and the older dashboard compact baseline keeps its own 20-step optimizer. The dashboard also includes boosted decision stumps and an older blend.

- **Winter model**, regularized conditional logit. Signings use position workload, payroll, expected salary availability and size interacted with payroll, wins, recent arrivals overall and at position, plus player workload and production interacted with payroll and wins. Trade destinations use only relative workload at position, with a coefficient learned from both types of moves. Less incumbent workload increases rank. No previous-team boost or contract estimate for trades.
- **Ensemble**, equal mean of three log scores from winter, compact and full fits. Explored after the latest winter was seen. The full component adds positional headcount, quality, departures, contender interaction and three-metric season fit.
- **Candidate rank**, multiply the conditional destination share by a regularized logistic trade tendency from role, position, season volume, production, squared terms and three season percentiles. The training pool includes players who did not move. On November 1, rank eligible players outside each receiving team and locate each subsequent acquisition. Current screens use today's active members with a forecast. Historical eligibility and today's active list differ.

## Results

Top-five rates with fractional tie credit. Uniform chance is 17.24%. The season benchmark uses walks, strikeouts and power. The new all-metrics player view has no equivalent historical tracking panel.

| Ranking | 460 signing changes | Latest 99 | 205 traded players | Latest 65 |
|---|---:|---:|---:|---:|
| Season fit | 15.4% | 16.2% | 12.7% | 9.2% |
| Destination | 24.6% | 25.3% | 22.9% | 18.5% |
| Winter | 25.7% | 25.3% | 29.5% | 23.1% |
| Ensemble | 26.1% | 29.3% | 25.4% | 21.5% |

Winter mean destination ranks in the latest sample were 12.32 and 12.97, respectively. The November 1 version of this same specification scored 26.3% and 16.2% in the top five. The improvement over the compact sensitivity fit was uncertain. A 10,000-draw paired bootstrap gave approximate 95% intervals of −5.1 to +5.1 percentage points for signing changes and −3.1 to +12.3 for trades. These intervals ignore dependencies within packages.

Of 65 latest trade participants, the receiving club's top 100 included 3 by season fit, 7.5 by destination alone with ties, 10 by candidate rank and 12 by trade tendency alone. Candidate rank improved mean position from 404 to 380 versus destination alone. Tendency alone ranked them 360th on average but lacks team specificity. These results are weak. The combined ranking is for exploration.

## Reproduce

Keep private source files under data/backtest. Daily publishing needs only the standard library, the reviewed season data and the versioned models. Run the optional lab with NumPy after populating authorized historical caches.

~~~powershell
python -B research/accuracy.py
python -B research/winter_lab.py
python -B research/winter_lab.py --fixed
python -B research/winter_compare.py
node research/check_winter.cjs
~~~

Rebuild the ignored NPZ inputs when data or feature definitions change. The private accuracy-v3 folder stores models.json and write-once daily score files through February 28, 2027. Preserve earlier versions separately. Future work should freeze player availability, payroll room, service time, option status and projected depth charts before outcomes, score at fixed horizons, group uncertainty by deal and compare actual incoming players to the full eligible pool.
