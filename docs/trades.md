# Trade value and team needs

## What a fan can learn

Start with [Team needs](https://baseballtrends.pages.dev/#needs) to see which positions have the least recent workload and production relative to other clubs. Open a position to compare all 30 teams or find a free agent, upper-minors option or external target. [Team control](https://baseballtrends.pages.dev/#control) shows where a club faces decisions. [Trade partners](https://baseballtrends.pages.dev/#partners) proposes scenarios to explore in the [simulator](https://baseballtrends.pages.dev/#trade).

### Build a return

Pick two clubs in Trade simulator, add one or more players, then open **Suggest packages**. Current picks are locked. The lighter side can add up to three players from all levels. Choose **Narrow the gap** for up to six individual alternatives. Try a package, edit it manually or undo the suggestion immediately. A new edit ends the undo window. Saving a trade stores the players and settings in the current browser.

On the player value line, choose the share of remaining guaranteed base pay kept by the sender. This scenario shifts the discounted fixed pay from buyer to seller exactly once. It does not affect arbitration estimates, past base salary, or the site's contract records. Applying custom terms or a manual net value replaces the retention scenario. Check trade restrictions and eligibility independently.

The [search](../preview/office.js) filters unavailable players, flagged restrictions, missing estimates, duplicate player IDs and wrong ownership. It shortlists up to 18 MLB players and 18 minor leaguers near 100%, 60% and 30% of the gap, with a preference for positions of measured need. It tries at most 7,806 nonempty subsets of one to three. Keep the best value gap in each composition with small adjustments for size and distinct needs. The package gap must be at most 30% of the starting gap with a $1M floor, capped at 65% of that starting gap. Single additions need only reduce the gap. Negative-value targets alone require restructuring.

**Coverage audit, December 13 fixture.** Of 931 rostered MLB profiles, 644 had automatic estimates, 302 had some fixed pay and 54 carried a restriction flag. The groups overlap. AAA had 700 of 708 estimates, AA 858 of 860, High-A 961 of 961, Single-A 1,223 of 1,223 and Rookie 2,387 of 2,390. Many minor-league estimates use a broad unranked tier. Precision is limited. No acceptance probabilities.

### Historical return retrieval

Run `python -B research/offer_replay.py` with the 2021–25 historical caches, then `node research/check_offers.cjs` for a separate local browser check. The replay passes pre-winter proxy values into the actual package search. It excludes three identified multi-club events among 433 trade IDs. After the two-sided player package filters below, 145 packages give 290 directions. Reversing a deal does not create an independent observation.

| Candidate reconstruction | Both sides covered | Any real player in suggestions | Exact package | Nearest-value list hit | Random expected hits |
| --- | ---: | ---: | ---: | ---: | ---: |
| October roster with MLB line + ranked prospects | 38 | 7 | 3 | 9 | 4.29 |
| Add single-parent affiliate lines | 206 | 9 | 3 | 16 | 3.39 |

The expanded pool misses 47 targets and another 37 returns. Among the 206 covered directions, average best intersection over union was 2.58%. Actual sides fell within the simulator's negotiating threshold on the proxy scale in 72 directions. Generated returns passed ownership, uniqueness and size checks. The nearest comparator and uniform expectation use as many distinct names as the generator offered per case. Nearest value did better here, so keep it easy to reach.

This is an exploratory retrieval test. MLB proxies use square root workload and regressed OPS or negative ERA. Prospect proxies use rank and level, with an unranked tier for affiliate lines with at least 30 PA or BF. A season affiliation does not establish winter ownership. Historical ranks may have been edited. The replay omits need bonuses, contract terms, restrictions, retention and full age adjustments. Ties among unranked prospects are common. No dollar calibration or offer acceptance inference is possible. Collect dated package inputs before extending to multi-club scenarios.

### Prospective offer replay

Since December 17, new successful captures can include a small offer board in the private, checksummed daily context. This freezes the inputs to the default package search, including club, position, level, age, performance season, WAR, workload, prospect tier and next salary, with the existing terms. The board omits names, browser state, custom trades and user settings. Its hash pins the normalized Office source. A missing board does not block publication.

Run `python -B research/offer_archive.py --data PATH_TO_PUBLISHER_DATA` to check the archive read-only. The replay deduplicates observed two-sided packages and scores both directions on the most recent capture strictly before the recorded transaction date. Missing prior boards stay missing. Wrong clubs, ambiguous two-way IDs, restrictions and incomplete estimates are separate exclusions. The original overlap and nearest counts use different list sizes. Inspect the matched comparison below before interpreting them. If a verified agreement predates the transaction, put rows of `[playerId, transactionDate, agreementDate]` in the ignored `data/offer-agreements.json` with ISO dates. The earliest reviewed date for either side moves the cutoff for the entire deal. Leave the full forecast history intact. No user scenario, retained pay or override enters this evaluation. No automatic promotion.

### Confirmed package review

Use `python -B research/offer_archive.py --data PATH_TO_PUBLISHER_DATA --confirmed-only` for the reviewed result. This read-only mode withholds a package from both sides of scoring until at least one participant has an explicit agreement date for that transaction. Use the recorded date itself if independently confirmed. Keep the source evidence with the private review. The command cannot establish the truth of a supplied date.

- `needsAgreementReview` lists each otherwise eligible package once with the two clubs, participant IDs, transaction date and provisional board date. Keep this queue local.
- Rerun after reviewing the dates. The earliest supplied agreement controls both directions. An earlier date can move a whole package to `missing_prior_board`.
- The default exploratory report includes unverified deals at their recorded dates and counts them as `unconfirmed`. Never treat that provisional score as confirmed accuracy. Moves predating any eligible board are excluded in both modes.


The December 13 local fixture reproduced 7,782 eligible asset estimates (including unknowns) and 270 positional depth summaries after serialization. The extra board used 80,323 bytes with standalone gzip compression. The first three publisher captures predate this feature. Never reconstruct them as prospective evidence.

### What informed the design

- [Roster Memo](https://www.rostermemo.com/model/) separates projected production, market prices and actual compensation. [Baseball Trade Values](https://www.baseballtradevalues.com/history) tracks completed trades against model estimates. The explorer separates fit from surplus and tests recorded packages against alternate returns.
- [FanGraphs' prospect research](https://blogs.fangraphs.com/introducing-an-updated-method-for-prospect-valuation/) examines historical returns by scouting grade and separates hitters from pitchers. We lack comparable historical grades. A team's prospect rank is a much weaker indicator. The dollar tiers below are editable assumptions.
- [FanGraphs' positional rankings](https://blogs.fangraphs.com/positional-power-rankings-introduction/) include the supporting cast, and [RosterResource](https://blogs.fangraphs.com/introducing-rosterresource-depth-charts/) organizes depth by role. We use observed workload and performance as a first screen. [MLB's offseason overview](https://www.mlb.com/news/where-every-mlb-team-starts-2026-2027-offseason) provides examples of why injuries, options and club plans need separate review.
- [MLB service time](https://www.mlb.com/glossary/transactions/service-time) and [salary arbitration](https://www.mlb.com/glossary/transactions/salary-arbitration) describe the distinction between service, contract and control. The calendar follows reported contract-year classifications. [MLB announced a transaction pause on December 2](https://www.mlb.com/news/why-is-there-a-lockout-in-mlb-2026-27). Future eligibility and labor rules may change.

## Model assumptions

The season is the performance year of the snapshot. All dollar values are in millions. These are scenarios with adjustable prices, never an estimate of a club's willingness to approve a transaction.

- **Contract horizon.** Use the payroll entry matching the current organization. Count consecutive fixed, pre-arbitration and arbitration seasons beginning next season. Assume tenders. Stop before the first option, opt-out, free agency or missing year. An opt-out can leave further guarantees. Unpriced players stay unknown. No export of raw contract notes or payroll pages. Compensation does not resolve retained salary, bonuses, deferrals, tax cost or buyouts.
- **Major leaguers.** Start at 78% of latest season WAR plus 22% of a baseline of 0.45 for relievers or 1.3 otherwise. Add 0.1 per season through age 26 and deduct 0.24 per season after 29, flooring at zero. Price at $7M, $9M or $11M per WAR. Discount both pay and production 8% a year, with the first season undiscounted. Use listed next-year pay if available. Otherwise approximate pre-arbitration pay at $0.8M and arbitration at 30/50/70/80% of output for rounds one through four, or 50% if unspecified, with a $1.1M arbitration floor. The model omits development, aging and injury information beyond these simple assumptions.
- **Minor leaguers.** Start at $24M, $11M, $5M, $3M or $1M for organization ranks 1–3, 4–10, 11–20, 21–30 or unranked. Multiply by 1/.85/.65/.52/.38 at AAA/AA/High-A/Single-A/Rookie, by 1 + 9% per year younger than 23 (bounded at .35 and 1.4), by .8 for pitchers and by the user outlook. No invented six-year clock for a minor leaguer. Fixed MLB contracts on minor profiles require a manual estimate.
- **Uncertainty.** Minor scenarios span 30–180% of the estimate. MLB annual stress is ±(0.65 + 28% of estimated WAR + 0.1 per additional season) priced and discounted. These are sensitivity ranges. Custom terms use flat pay and WAR, with manual value overriding the entire calculation.
- **Offer review.** Combine net values without assuming missing amounts are zero. A difference exceeding the greater of $2M or 15% of both absolute package values prompts a favorable or seek-more verdict. Positional gains, losses and potential restrictions appear separately. The counteroffer tool minimizes the remaining price gap with one extra player. Roster limits, available budgets, league approval, player consent and strategy still need individual review.
- **Needs.** Rank summed current MLB sample (55%) and known WAR (45%) against the same position across all 30 teams using midranks. Invert the result to show need. Unknown production gets a neutral percentile if nobody has WAR. Partial data can still distort scores. Each profile uses one primary position. OF is pooled. AAA and AA appear as alternatives. Players who missed the season can appear without adding current production.
- **Trade partners.** Keep positive, priced MLB values with no reported restriction and a season fit. Both players must move to a club with higher relative need at their position. Reject relative gaps above .35. Take the best pair per club using average need difference (40%), value balance (40%) and mean fit (20%). A bigger need gap can reflect weak coverage. No claim that the clubs have discussed these deals.

## Evaluation on the December 12, 2026 cache

Group official transaction records by date, event ID and description. Preserve each player's distinct leg. Require two clubs and a return in both directions. Exclude obvious cash, named-later, pool, draft and other consideration descriptions. This text filter can miss complex arrangements.

**Repricing test.** Of 120 two-way packages, 82 had values for every player. Use the current profiles, uniforms, rankings and contracts, so this is a retrospective check with hindsight. For each deal hold one side fixed and compare its actual relative gap against each other return of the same player count, excluding overlapping players. Gap = absolute value difference / (5 + absolute value of each package). Credit a tie as half. Average within deals first. Team ID orders the sides. The resulting percentages describe comparisons with shuffled packages, never observed acceptance rates.

| Setting | Actual return closer |
| --- | ---: |
| Base | 52.31% |
| $7M per WAR | 50.84% |
| $11M per WAR | 54.14% |
| Conservative prospects | 52.37% |
| Optimistic prospects | 52.64% |
| Ignore organizational prospect rank | 50.77% |

**Earlier-data test.** To avoid using later performance, the separate replay uses only 2025 season lines with at least 30 PA or BF. Select one line by workload with a 1.6 MLB preference. The baseline is square root of workload. Additional variants apply a level factor, regressed OPS or negative ERA standardized within level and role, then age. Compare absolute log ratios with same-size returns inside each period. The later interval starts July 1, 2026. It is a chronological check of proxies only. Historical contracts, control and scouting grades are missing.

| Variant | Earlier 37 deals | Later 45 deals |
| --- | ---: | ---: |
| Workload | 56.6% | 49.9% |
| Add level | 44.5% | 51.7% |
| Add performance | 44.8% | 52.7% |
| Add age | 51.3% | 51.1% |

The samples are small and comparisons reuse players and packages. Results close to 50% are weak evidence. Keep the default assumptions and avoid tuning to this sample. Rejected proposals, actual deadline budgets and private valuations are unavailable. To test future releases, freeze inputs before outcomes, separate winter and deadline samples and report uncertainty and missing profiles.

## Reproduce locally

With the matching private refresh and seasonal files on the publishing machine, run these from the project root. All outputs containing player data stay ignored.

~~~powershell
python -B research/office.py
node research/score_trades.cjs data/office-test.js
python -B research/trade_replay.py
~~~

Publication builds the same summaries from the stage whose completion time matches SQLite and the reviewed snapshot. Local preview can use the generated office-test.js as its ignored current.js fixture in a separate development checkout only. The daily publisher keeps its original current.js synchronized with SQLite.


### Equal-length return lists

For each direction take distinct names in display order from the proposed packages and from the nearest-value suggestions. Truncate both at the shorter length. Award one hit for retrieving at least one actual return player. Report unmatched cases separately using the eligible and paired direction counts. Aggregate the difference across the two directions before deciding which method won a deal. Two opposing wins cancel out.

The December 17 rerun used the expanded affiliate pool and the same pre-winter proxies as the original replay. Both methods received 626 name slots across 206 directions. The equal-length totals happen to match the earlier raw counts on this sample. The prospective comparison uses the same code with archived values.

| Winter starting | Deals | Directions | Package hits | Nearest hits | Package wins | Nearest wins | Ties |
|---|---:|---:|---:|---:|---:|---:|---:|
| 2021 | 8 | 16 | 1 | 2 | 1 | 1 | 6 |
| 2022 | 29 | 58 | 0 | 3 | 0 | 2 | 27 |
| 2023 | 22 | 44 | 4 | 7 | 0 | 3 | 19 |
| 2024 | 16 | 32 | 2 | 3 | 1 | 1 | 14 |
| 2025 | 28 | 56 | 2 | 1 | 2 | 1 | 25 |
| Total | 103 | 206 | 9 | 16 | 4 | 8 | 91 |

Only 12 deals distinguished the methods. An exploratory two-sided sign test on the 12 non-ties gives p = 0.388 under independent, equally likely wins. Repeated clubs may violate independence. The latest winter also reversed the aggregate ordering. Retain both tools, keep prospective grading separate and do not infer acceptance odds.

### Midday activation

The daily job includes an offer board with new forecasts. If a release adds the feature after today's forecast was sealed, run `python -B research/offer_archive.py --initialize-today` once from the clean publisher. It validates the current snapshot, timestamp and archived terms, then creates a separate file under ignored `data/offer-boards`. It records the actual capture time, revision, model hash and forecast digest. It refuses duplicates and prior days. Never edit the existing forecast or initialize a missed historical date.

The ordinary read-only report checks the supplemental file against its forecast and uses the same strict prior-day replay. A package seen before tracking began has no eligible prior board. Count it separately from misses. Back up the supplement with the private databases.

## Product roadmap

Shipped in this release, **Team control** makes contract windows visible and **Trade partners** turns complementary needs into editable offers. [RosterResource depth charts](https://blogs.fangraphs.com/introducing-rosterresource-depth-charts/) and [Dugout Value's finder](https://www.dugoutvalue.com/tools/finder) informed the focus on roster context and quick discovery.

1. **Dated trade lab**. Freeze pre-deal rosters, terms, rankings and forecasts privately with a model version. Replay against future moves and publish coverage by trade type. Require improvement over simple baselines on unseen dates before promoting new weights.
2. **Payroll planner**. Extend the control calendar with arbitration ranges, option and non-tender switches and a user budget. Separate commitments from estimates and test trades involving retained money before calculating cap impacts.
3. **Depth chart editor**. Let users allocate PA and innings across positions before and after a deal. Require totals to reconcile, handle two-way players and show unresolved playing time.
4. **Watchlist changes**. Compare today's snapshot with the previous successful refresh for rank, roster and control changes. Store preferences locally and suppress duplicate alerts on repeat visits.
