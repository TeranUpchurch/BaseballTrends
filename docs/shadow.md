# Private signing model comparison

[Daily archive](prospective.md) · [Concentration study](concentration.md) · [Offline training](../research/fit_shadow.py) · [Daily evaluator](../research/shadow.py)

## Experiment signings-v1

The public Combined model and its return-advantage option are the controls. Ten other rankings are saved privately per forecasted free agent. No changes to trade scores, public weights, consensus votes or player history are made here.

| Challenger | Adjustment |
|---|---|
| volume | Add the log ratio of historical observed to fitted signing counts at each club. Add 20 to each count before division. |
| exposure | Subtract half the club's average Combined logit across 846 November profiles with salary effects neutralized. |
| both | Apply both corrections together. |
| return-0.25/volume and return-0.5/volume | Apply the volume correction with one quarter or half the public log return boost. |
| joint and joint/volume | Refit the destination model with a separate original-club intercept, alone or with the volume adjustment. |

The first three adjustments run with and without the public return boost, for six variants. All weights are normalized over 30 destinations. The original team is not a feature of the three unboosted corrections. Joint models explicitly include it. The seasonal reference stays fixed to avoid fitting a correction to each day's shrinking free agent pool.

## Evidence before launch

Train on earlier winters only, then replay 552 eligible signings across four winters including 92 returns. For historical return boosts, estimate the rate on earlier observations only. Final 2026 parameters use 615 historical signings. The joint model uses the same ridge solver with a scaled home indicator to reduce its penalty. These are exploratory comparisons using previously studied data and reconstructed inputs.

| Model | First | Top five | Top five for 460 team changers | Log loss |
|---|---:|---:|---:|---:|
| Combined | 7.07% | 26.45% | 23.26% | 3.3444 |
| Combined with return | 16.67% | 33.15% | 19.78% | 3.2450 |
| Return + volume | 16.67% | 34.78% | 21.74% | 3.2415 |
| Half return + volume | 14.31% | 34.42% | 21.74% | 3.2493 |
| Quarter return + volume | 11.59% | 33.33% | 22.83% | 3.2878 |
| Joint | 16.67% | 31.70% | 18.04% | 3.2466 |
| Joint + volume | 16.67% | 33.70% | 20.43% | 3.2430 |

The full return boost ranked the incumbent first every time in this replay. That captured all 92 returns and zero new destinations at rank one. The same boost with the volume correction added nine top-five hits. The unboosted volume model reached 24.13% top five on team changers in the [previous experiment](concentration.md). Review both cohorts separately. No result automatically changes a live model.

## Daily operation

The existing daily command runs the private comparison after public export validation. It reads the frozen archive in read-only mode and requires the same refresh timestamp, club IDs and landing fixture fingerprint. Each Pacific day and version can be recorded once. The private SQLite row retains the public digest, code revision, parameter hash, capture time and checksummed rankings. The public export receives no private model data.

Both scorecards use the same move eligibility code. Only the latest **strictly earlier** archive day qualifies. Missing private days exclude the entire pair, including controls. Count each eligible signing once, split ties and track mean rank, top one, five and ten, and natural log loss. The concentration table reports the latest snapshot only. A smaller peak can accompany worse predictions.

- On the research checkout, run `python -B research/fit_shadow.py` with NumPy and historical fixtures. Verify the replay and copy only the reviewed `data/backtest/history/shadow-2026.json` to the publisher's corresponding private directory. Parameter and database files stay outside Git.
- On the publisher, run `python -B research/shadow.py --capture-today` to initialize or retry after the day's public archive exists. It cannot create an earlier day's forecast. An existing capture is reused. Normal daily refreshes run this automatically. A routine UI release with `--reuse-current` skips capture.
- Read `data/shadow-report.md` or run `python -B research/shadow.py` to inspect results privately. A private failure prints a warning and leaves public publication available. Investigate and retry before midnight Pacific. Check the date on the report.
- Back up `data/shadow.sqlite3` and the parameter file with the private archive. Increment the experiment version for future model changes. Validate new season inputs before enabling them.
