# Who gets playing time after signing from NPB or KBO?

**December 16, 2026 · Private study.** The [rate study](transition-study.md) asked how players performed after reaching 100 MLB opportunities. Starting instead with signings exposed the other side of that decision. Of 51 later signings, **18 had no MLB opportunities and 13 had fewer than 100**. Counting only the 20 qualifiers would hide most signings.

## Can we predict a role change?

| Source role, 2025–26 evaluation | No MLB opportunities | Mostly relief | Mostly starts | Batted |
|---|---:|---:|---:|---:|
| Starter | 8 | 14 | 9 | — |
| Reliever | 6 | 3 | 0 | — |
| Hitter | 4 | — | — | 7 |

For the 26 pitchers who pitched, keeping the overseas role got 12 right. Always guessing relief got 17. Including contract wording got 18. Among all 40 pitchers, the fuller model chose the correct outcome for 21, including players who never pitched. The model has very little evidence for relievers moving to the rotation. An observed zero in this cohort cannot rule out a future switch.

### What changed the forecasts?

Each column adds information to the previous model. Lower is better. Brier scores are mean squared probability errors. For the three pitching outcomes, sum the three squared errors per player. Volume errors are mean absolute differences and include zeros.

| Test measure | Source role | Contract | Workload | Full | Usage |
|---|---:|---:|---:|---:|---:|
| Reached MLB in the same family, 51 | .2385 | .1987 | .1971 | **.1966** | .1983 |
| Reached 100 PA or BF, 51 | .2334 | .1924 | .1811 | **.1680** | .1743 |
| Pitching outcome, 40 | .6360 | **.6034** | .6106 | .6049 | .6080 |
| Batters faced, 40 | 150.3 | **121.4** | 124.3 | 124.6 | 128.1 |
| Plate appearances, 11 | 152.7 | 141.9 | 135.7 | **121.8** | **121.8** |

The **contract** indicator is the phrase “minor league” in the first signing description. An unmarked contract is not necessarily guaranteed. Of 34 explicitly minor league signings, 18 appeared and eight qualified. Of the other 17, 15 appeared and 12 qualified. Contract wording may reflect information teams already had at signing. It cannot support a projection before terms are known.

**Workload** weights peers by age and source PA or BF. **Full** also uses league, three season percentiles and prior MLB opportunities in four seasons. **Usage** adds start frequency and batters faced per outing. The [implementation](../research/opportunity.py) uses exponentially decaying similarity within the same source role and contract category, adding one pooled role observation for stability. Shortened 2020 volume is scaled to 162 games. Observed appearances and thresholds remain literal. Missing age skips the age adjustment.

**Limits.** The 100-opportunity Brier score improved in both evaluation years. The full model's paired change versus role alone was −.0655 with a 95% player bootstrap interval of −.1250 to +.0005 across 2,000 draws. Minor league deals alone worsened from .1775 to .1819. NPB three-way pitching accuracy improved from 6/22 to 13/22 while KBO fell from 11/18 to 8/18. Omitting the one repeated training player from evaluation left qualification scores at .2302 versus .1700. Excluding 2020 from training gave .2415 versus .1746. These are exploratory comparisons after reviewing historical outcomes. No public model change.

## Build the denominator

[Collect](../research/arrival_sources.py) MLB transactions from October 1 to the day before each [regular-season opener](https://statsapi.mlb.com/api/v1/seasons/2027?sportId=1). Include October because the previous November window missed Peter Lambert's [October 31 signing](https://statsapi.mlb.com/api/v1/transactions?playerId=663567&startDate=2025-10-31&endDate=2025-10-31). October records require checking that the player's source season ended. The 2020 window runs through July 22.

[Link](../research/arrival_ledger.py) each first MLB parent-club free-agent signing to a 100+ PA or BF source profile by normalized name, compatible birth year and player family. Require register agreement where available. Ignore activations, invitations and duplicates. This narrower event rule misses some transfers, affiliate-only notices, aliases, unsigned players and source seasons below 100. Unmatched players have unknown status. Never label all unmatched profiles as zero.

- 164 matched signing seasons, five excluded for same-year MLB overlap in that family. Six other candidates failed the identity checks.
- 159 retained signing seasons across 157 people. 135 were register-linked. 24 relied on name, age and position. 68 had zero opportunities and 54 reached 100. These differ from the earlier study because that study began with observed MLB lines.
- Train on 108 signings for 2019–24, evaluate 51 signings across 50 players for 2025–26. No destination playing time or role goes into the forecast. A starter made at least half his pitching appearances as starts. A zero means no positive MLB PA or BF in the same family.

## Reproduce and track

Run [the transition build](transition-study.md#reproduce) first. Inputs and outputs stay under the ignored study folder. Run these commands from the repository root.

```sh
python -B research/arrival_sources.py
python -B research/track_arrivals.py history --download-bios
python -B research/opportunity.py
python -B -m unittest discover -s research -p test_arrivals.py
```

After caching, omit the first command and the download flag. The private `signings/opportunity.json` contains per-player predictions, group splits, error measures and sensitivity tests. Reported errors are conditional on this signing sample.

### 2027 protocol

The [ledger](../research/track_arrivals.py) uses the original 718 frozen profiles. The opportunity bundle refits the five methods on 159 historical signings. It stores both contract scenarios for each of 711 profiles without known overlap. Seven overlap profiles remain eligible for the ledger only. SHA-256 of `opportunity-2027-v1.json` is `965d9598b2815b677ceb140e1a7a48a039dbbad4c1e1e33a5beb3b48490ef523`. The first ten signings were already known at model creation. Outcomes were unknown. The scenarios are conditional on the signing text.

The December 16 check matched ten signings. All ten transaction IDs, dates, clubs and descriptions were checked against individual MLB transaction responses. Three were explicitly minor league contracts. One, Bruce Zimmermann, had prior-season MLB overlap. Nine are eligible for evaluation so far. No 2027 outcomes have been scored.

1. In a separate study environment with the verified rate archive, run `python -B research/track_arrivals.py prepare SOURCE_DIR` with the four matching 2026 international leaderboards. Preserve the original bundles and ledger privately.
2. Run `python -B research/track_arrivals.py capture STAGE` with a completed refresh folder. The optional daily hook runs after release when both private archives are available in the publisher's study folder. It performs no downloads or approvals. Research failures warn without preventing publication.
3. Run `python -B research/track_arrivals.py report LEDGER_PATH`. Check the linked transaction, identity, source season and contract description. Run `python -B research/track_arrivals.py review LEDGER_PATH EVENT_ID ...` for confirmed rows, then report again. Unchanged evidence carries forward. Investigate changed, missing or rejected evidence before grading. Never overwrite history. The entrants file is compatible with the earlier rate scorer.
4. After final 2027 MLB regular-season totals are available, run `python -B research/track_arrivals.py grade OPENING_DAY_LEDGER` with the reviewed March 24 ledger and the completed MLB season files. Keep all five comparisons. Report zero, short and qualifying workloads, unconditional pitching outcomes and conditional role accuracy. Do not interpret partial-season absences as zeros.

## Publisher handoff

The rate and opportunity bundles, two 2026 input files and the original December 16 evidence and review live outside Git. A successful code deployment alone cannot enable this tracking. Keep the verified study checkout until a publisher dry run succeeds. The hook warns during the capture window when the opportunity bundle is absent. Public updates continue independently.

1. Once the code is released, work in the publisher checkout between refreshes. Use the original study folder as SOURCE. Use the latest completed refresh folder as STAGE.
2. Run `python -B research/stage_arrivals.py SOURCE --refresh STAGE`. This reads only six allowlisted files, verifies their registered hashes and cohort, and replays twice in disposable storage. Check the date and pending, removed and unresolved counts. The dry run reports missing files in the current checkout.
3. For initial provisioning, repeat with `--install`. This creates missing baseline files under ignored `data/transition-study` and refuses conflicts. The opportunity bundle is written last. A subsequent dry run should report zero missing. This is a one-time baseline transfer, not a replacement for backing up later ledger entries.
4. After the first scheduled capture, verify its log and review any changes using the existing ledger commands. No candidate is automatically approved. The first public deployment and first private capture are separate checks.

**December 17 rehearsal.** The publisher did not yet have this directory. In a disposable folder the December 14, 15 and 16 transaction files each reproduced ten entries twice with no unresolved identities. All ten were pending on the earlier dates. The December 16 review applied only from its own date. No publisher files changed.
