# How Baseball Trends answers a roster question

A fan asks whether a hitter resembles a club’s recent additions. A second question comes quickly. Would that club actually acquire him? The first needs a peer group. The second needs dated evidence about real decisions.

## Run a score in a clean checkout

With Node 24 and Python 3.13, run these offline from the repository root.

```sh
node research/test_model.cjs
python -B -m unittest discover -s research -p test_release_review.py -v
```

The first [fixture](../research/test_model.cjs) calls the browser’s [fit functions](../preview/model.js). Three starters have percentile pairs (20, 40), (40, 60) and (60, 80). Their club average is (40, 60). For a starter at (40, 40), the gaps are 0 and 20. Equal weights give **100 − (0 + 20) / 2 = 90**. Giving the first metric 75% of the weight gives **95**. Duplicate IDs count once. Comparing a member of this three-person group leaves two peers, so the score is unavailable. This traces one season group. The full profile can use different peers for different metrics.

The second [fixture](../research/test_release_review.py) creates temporary forecast archives and exercises a separate free-agent decision. One synthetic challenger gets more first picks in one winter and worse log loss. The evaluator returns **hold**. It also checks missing forecasts, ties and the review cutoff. These small examples demonstrate mechanics. Replaying historical inputs requires the private caches described in [ranking methods](ranking.md#reproduce).

## Where the numbers come from

```mermaid
flowchart LR
  S[Stats, rosters, transactions] --> N[Normalize IDs, roles and dates]
  N --> L[(Local database and source caches)]
  L --> B[Build dated player and club profiles]
  B --> A[(Immutable daily forecast archive)]
  A --> R[Private experiments and matched reviews]
  B --> V[Validate public fields and split assets]
  V --> P[Static site]
  P --> U[Browser scoring and navigation]
  U --> D[Local watchlist and preferences]
```

| Value | Unit and effective date | How to interpret it |
|---|---|---|
| Player ID and role | Identity plus hitter, starter or reliever at snapshot | A two-way player can have multiple profiles. |
| Club and level | Roster affiliation on the displayed date | A previous performance season can coexist with a new club. |
| Performance year and sample | Season, plate appearances or batters faced | Check fallback text before interpreting an older stat line. |
| Raw value and rank | Metric-specific units and 0–100 percentile within the comparison cohort | A missing tracked value carries no measurement. A raw rate gap is in percentage points. |
| Fit | 0–100 given the selected peer window and weights | A small percentile gap can also mean a shared weakness. |
| Model share | Percentage of destination weight at forecast time | Read the candidate set. A conditional buyer forecast assumes a move. |
| Development | Estimated percentile-point difference versus comparable players | Observational evidence cannot establish a coaching effect. |

Follow [profile construction](../research/build_preview.py), [public export](../research/build_public.py) and [archiving](../research/prospective.py). Saved browser choices stay local. [Explicit share links](development.md) can carry the selected comparison.

## Case study · Who buys in winter?

**Question.** After a player is traded, can a trained model identify the buyer better than a rule using roster openings? The rolling replay trained only on earlier winters. It omitted the 2022 cold start and evaluated 259 player moves in winters starting in 2023–25.

| Buyer method | First | Top five | Log loss ↓ |
|---|---:|---:|---:|
| Openings | 14 | 58 | 3.4000 |
| Openings, spending and prior deals | **23** | 66 | 3.3903 |
| Calibrated ranking blend | 19 | **67** | **3.3878** |

The blend corrected ten opening-based picks and spoiled five. Four net gains came in one winter. The paired 95% interval for the first-choice change ran from −1.50 to +7.04 percentage points. Even the lowest log loss here exceeded the 3.3673 from equal weights across 29 possible buyers.

**Decision.** Keep the public ordering unchanged. Retain the simpler rule as a benchmark. These winters informed model selection, and multiple players can share one deal. Use [fresh matched forecasts](prospective.md) to judge repeatability. See the [complete replay](ranking.md) for weighting by deal and the separate deadline results.

## How a static site serves a player report

The browser needs a quick answer on a phone and enough detail to explain a ranking. The [publisher](../research/build_public.py) prepares common comparisons ahead of time. Selecting custom weights still runs the scorer in the browser.

| Action | Data used | Recovery |
| --- | --- | --- |
| Open the default market | Dated leaders and preview highlights | Use the full scorer when the shortcut does not apply. |
| Open a winning fit | One verified file with several same-role reports | Decode the selected report. Fall back to role data if verification or decoding fails. |
| Compare several players | Three recently used report files in memory | Reuse a pending request. A late response cannot replace the current selection. |
| Return to My team | Team indexes and scores for saved players, displayed to a tenth | Show the briefing while scores load. Retry missing roles in place. |

The [December 23 rehearsal](../ROADMAP.md#december-23-after-publication-dev) checked all 146 indexed winners against full scoring. Three visible roles required 428,394 comparison bytes versus 2,050,935 with full scoring, a 79% reduction for those assets. This excludes the base roster and application scripts. The [browser tests](development.md#rehearse-a-dated-dashboard-and-mobile-report) separate file reads, actual transfers and time to visible results. The [repeat experiment](refinement.md#december-23-repeat-report-requests) documents a faster option we held back because it could download data readers never use.

## Evidence and limits

- **December 16 development build.** Compare now sits beside the player bio. The selected all-metrics control stays legible. [Desktop](images/player-overview.png) and [phone](images/player-phone.png) show a local example. The data and results change over time.
- **Interaction checks.** Local Chrome exercised 23 pages across five widths, 75 sort combinations and 30 club destinations. [Profile checks](../research/check_profile.cjs) cover the sticky header and keyboard focus on entering Compare. [UI checks](../research/check_ui.cjs) exercise arrow keys, Enter and Escape. Screen reader and physical phone testing remain open.
- **Performance.** The [December 13 comparison](refinement.md) measured encoded startup data falling from 8.49 to 4.05 MB and median first row from 4.26 to 2.29 seconds in three new browser contexts per release. These are earlier release measurements on one machine.
- **Verification.** Run `python -B research/check.py` for repository checks. [Browser QA](development.md) additionally needs locally generated data. Local tests do not verify production routing.
