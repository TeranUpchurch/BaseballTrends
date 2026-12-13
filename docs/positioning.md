# Fielder positioning and development after a move

## Decisions and scope

1. Compare visiting hitters with a home defense. Measure changes in reach using publicly visible alignments and test whether they explain actual outcomes. Retain the original contact estimator as a control.
2. Separate the direction of mechanical change from its usefulness. Compare the same pitch before and after a verified move, then check outcomes and annual consistency. Preserve the broader MLB and minor league development model.
3. Treat both studies as descriptive until future seasons can validate them. No automatic adjustment to signing odds, coaching value or trade prices.

## Defense at the park

In [Ballpark fit](https://baseballtrends.pages.dev/#parks/592450) select a club, then **Compare league** in the marker menu. Expand the depth summary. The ranking **Doubles · positioning** reports the estimated difference attributable to the alignment model per 100 season balls, relative to the mean park. It does not count total projected doubles. Filtering changes the numerator only. Switching to **Original park model** removes the incremental total-base adjustment. Marker visibility is independent.

- We measured all 60 [Savant home charts](https://baseballsavant.mlb.com/visuals/team-positioning?season=2026&teamId=111&batSide=R&venue=home&shift=0&firstBase=0) for bases empty, unshaded alignments. The centroid of the stacked contour areas approximates a typical start for each of seven fielders. We scale deviations using outfield spacing and anchor them to PA-weighted [fielder depths and angles](https://baseballsavant.mlb.com/visuals/fielder-positioning?season=2026&batSide=R&shift=0&firstBase=0&attempts=10) with at least ten PA. Team home charts and league anchors are different samples. This is an estimate with no play-level tracking. A home club can use more than one venue.
- Match each contact to its actual batting side, spray, exit velocity and launch bin. Markers average the displayed mix for switch hitters. Ground contact uses a 135-foot infield target. Airborne contact uses the median recorded radius of comparable non-HR balls and the closest outfielder. A deeper alignment can help on one ball and hurt on another. These are field locations, not true landing estimates. [Statcast catch probability](https://www.mlb.com/glossary/statcast/catch-probability) also uses opportunity time, which is unavailable here.
- For bins with at least 25 non-HR visitor balls, regress bases and doubles on extra distance to cover relative to league starts. Center within each contact bin. Four ridge slopes with penalty 250 cover infield and three outfield depth zones cut at 275 and 340 feet. Scale by the non-HR share. For total bases, only replace the neutral portion of the [existing estimator](lab.md), using 25 / (25 + venue bin count). The count approximates prior weight before individual exclusion. Center effects across all parks. Full-season Statcast adjusted home runs stay fixed. Doubles and total bases overlap.
- Leaving one home club out of coefficient fitting at a time, mean squared error for doubles fell from 0.038667 to 0.038478 on 54,744 eligible non-HR visitor contacts. Total base error fell from 0.24130 to 0.24063. Using the first 80% of contacts for the original venue rates, a separate check on 11,226 late-season visitor balls reduced total base error from 0.40696 to 0.40594. These are retrospective checks using full-season charts, shared bin locations and non-HR rates. They cannot separate wall geometry, weather or defender talent from positioning. The published estimate uses all clubs for calibration.

## Pitch and swing changes

[Pitch & swing changes](https://baseballtrends.pages.dev/#mechanics) groups 318 qualifying offseason player transitions across 2021–26 by receiving club. See the [pair selection rules](lab.md). We require representative single-team MLB seasons, 100 PA or BF in each, different clubs and a matching winter arrival. Players without a qualifying follow-up are excluded. Trades during the season and minor league mechanics require separate coverage.

- Match [pitch movement](https://baseballsavant.mlb.com/pitch-movement) by pitch type with at least 75 pitches in both years. Track velocity, induced vertical break and unsigned horizontal movement. Match [whiff rates](https://baseballsavant.mlb.com/leaderboard/pitch-arsenal-stats) separately with 100 pitches each year where supplied. The samples can differ. Reclassification and dropping a pitch can change who qualifies.
- [Pitch mix](https://baseballsavant.mlb.com/leaderboard/pitch-arsenals) includes shares, concentration and count above the 10% threshold. Require listed shares to sum to 98–102%. [Bat tracking](https://baseballsavant.mlb.com/leaderboard/bat-tracking/swing-path-attack-angle) covers full seasons 2024–26 with at least 100 competitive swings. Track bat speed, ideal attack angle rate, angle, direction, tilt and intercept relative to the plate.
- In each season pair and metric, regress change among at least 25 same-club players on starting level of the metric, its square, age, log workload and starter indicator. Standardize predictors and use ridge penalty 5 except the intercept. Subtract expected change for each arrival. Display clubs with three or more observations. Shrink mean excess change by n / (n + 12). Year rows, standard errors and individual comparisons precede shrinkage. Percent changes in rates are percentage points. Missing years provide no evidence. No correction for multiple comparisons.
- With at least three earlier club matches, predicting another arrival's residual from past club results reduced squared error by 2.68% for four-seam velocity (95 observations), 1.84% for four-seam induced break (95) and 2.18% for four-seam whiffs (79). Breaking share error increased 3.05% (132). Only four forward comparisons per swing metric qualified. These tests use outcome-year peers for adjustment. No reliable swing forecast follows from two annual transitions. Higher usage and larger movement are changes, not universal improvements.

## Reproduction and next checks

Use the existing [season cache](lab.md). In the development checkout with NumPy and the existing browser test runtime, run the following once per research rebuild.

```powershell
python -B research/collect_skills.py
node research/collect_positions.cjs
python -B research/position.py
python -B research/mechanics.py
python -B research/check.py
node research/check_lab.cjs
```

Keep raw charts, CSV, intermediate contacts and generated data in ignored data/lab. Rebuild the contact cache together with parks.json whenever the Statcast files change. After a release, stage position.json and mechanics.json as a pair alongside the original four tables. Daily publication validates the numeric schemas and reuses the studies. They remain fixed for 2026.

Next validate on unseen seasons with charts frozen before outcomes, separate home and visiting defenses by actual venue, compare runner states and estimate uncertainty by resampling players. Require repeated outcome gains before feeding a mechanical change into player forecasts.
