# Baseball Trends roadmap

**Planning baseline · December 15, 2026 · [Release 37](https://github.com/TeranUpchurch/BaseballTrends/pull/37)**

## Current release · December 21

[Live market](https://baseballtrends.pages.dev/#market) | [Ballpark fit](https://baseballtrends.pages.dev/#parks/592450) | [Team directory](https://baseballtrends.pages.dev/teams)

[Release 69](https://github.com/TeranUpchurch/BaseballTrends/pull/69) reuses the mobile market preview, decodes only the selected report and splits large opening files. [Measurements and remaining variability](docs/refinement.md#release-69-mobile-comparison). Published `1867ff2` on December 21 with the verified 07:03 Pacific snapshot. All 147 reports across 40 files, 17 startup assets and both club indexes passed the public audit. Mobile hitter, starter and reliever selections preserved their heading link with no peer downloads. Live checks passed for 23 pages, 75 sorts, 30 destinations, five widths, startup recovery and nine daily accuracy snapshots.

[Release 68](https://github.com/TeranUpchurch/BaseballTrends/pull/68) (a7ee1c3) was the comparison baseline. The Power bats mobile market returned qualified hitters with no comparison downloads. Release 68 kept the first-file split in QA. Published using the verified December 21 snapshot without recapturing forecasts. December 22 is still ahead on the publisher. The [mobile All metrics table](docs/refinement.md#mobile-all-metrics-layout) reuses existing cells for unit switches and cached rows for filtering and sorting. Release 66 morning diagnostics remain active. Release 65 winning-club comparisons use the Fit report, with full evidence available for other clubs, Trends and custom scoring.

1. **Morning refresh.** December 20's wake task terminated and the refresh ran late. On December 21 the hold ran 06:50:03 to 07:24:59 Pacific with a checkpoint at 07:00:00. Staging was visible at 07:02:16, the marker was dated 07:03:01, all 30 clubs were staged by 07:04:37 and archive files were updated by 07:05:28. The public marker matched. These times establish the sequence, not the exact scheduler start or publication time. No resume event was recorded.
2. **Prospective evaluation.** Reused the verified capture for release. 90 free agents, 662 trade candidates, 30 teams, six private models, 7,839 offer profiles and 116 packages. All 11 tracked international events reconciled. Four KBO players moved from pending to signed, reducing international availability from 11 to seven. All 201 affiliates accounted for.
3. **Live verification.** All 147 reports across 37 files matched their manifest. Both club indexes, 17 startup scripts, four comparison files, security headers and private path checks passed. At 390 px, live starter, reliever and hitter tables showed 484, 395 and 49 stats respectively. All three matched their original markup after changing order, entering and clearing an empty search and switching units. No peers downloaded. Public navigation passed 23 pages, 75 sorts and five widths, including startup recovery and daily accuracy checks.

## Verification and next work

### December 22 before the morning refresh (dev)

- [x] Tested mobile All metrics against a8397be on the December 21 roster. With 24 immediate rows and up to 288 per later frame, the corrected 18-open comparison showed first rows at 46 vs 258 ms and the whole table at 194 vs 258 ms. Clearing a search restored the first screen at 35 vs 187 ms but the last row at 217 vs 188 ms. Keep the slower completion in view. [Experiment notes](docs/refinement.md#progressive-metric-tables).
- [x] Isolated the dashboard role filter. Previously each change replaced the dashboard and lost keyboard focus. At 390 px the same 20 selections preserved all player labels and scores, focus and Team tools without writing visit history. The 30-club handoff passed in Chrome.
- [x] Firefox intermittently missed Saved or Dashboard settings during rapid scrolling. Switched shortcuts and settings to instant alignment. Five consecutive Firefox daily replays passed. Chrome, Firefox and WebKit matched all 147 reports, checked 577 accessible rows at four widths and passed the 30-team handoff and touch cases. Wrapped Compare player links now have a continuous, underlined target.
- [x] Chrome scanned 50 desktop and mobile states including metrics and empty search. No automatic violations. Supplemental checks covered 303 control appearances (minimum 6.69:1) and all team headers (minimum 4.92:1). Automated contrast findings remain incomplete, and physical devices were unavailable.
- [ ] Profile the cold pinned team dashboard. Check whether roster depth, swaps, saved players and current free agents can retain full scoring without downloading every comparison file. Preserve the full path when inputs are missing.

- [x] December 20 sequential test at 2 Mbps with 350 ms reading time. Median worst repeat fell from 554 to 201 ms for starters and 481 to 122 ms for relievers. A reader who stops at a boundary may leave one file unused.
- [x] December 21 [repeat browsing](docs/refinement.md#december-21-repeat-browsing) verified against the new snapshot. Released regression checks in #66 for repeated transfers, full public report coverage, local hold evidence and strict Pacific morning cutoff.
- [ ] A one-time local follow-up is scheduled for December 22 at 08:00 Pacific. Check the next morning for an actual sleep boundary and compare the public marker with the independent local capture. Grade only eligible forecast outcomes.

### Mobile report switching

- [x] December 19 at 21:16 Pacific, the live marker still matched the recovered archive. The wake task returned zero at 06:50:50 Pacific. No resume event was recorded. December 20's scheduled refresh is still ahead.
- [x] Reproduced a long-list selection with the name 355 pixels above the viewport, and a starter selection that fetched the default hitter comparisons as well. Measuring only two animation frames missed both problems.
- [x] [Final paired timing](docs/refinement.md#switching-results-on-december-19) on the December 19 snapshot. At 10 Mbps, repeat reliever visibility fell from 114 to 77 ms on the default ten and 1,027 to 69 ms on All. No missed names across 570 expanded-list repeat selections on two network profiles. The full hitter tabs take 0.39–0.43 s longer because an unrelated hitter download no longer starts while approaching a pitcher. Hitter previews arrived earlier. Keep this tradeoff under review.
- [x] Preview cards match all 545 qualifying market leaders. They add 4,977 bytes to the local gzip startup export. No tied, unqualified or different-club highlights are shown. Chrome matched all 601 Fit, Stats and Bio & pay panels including expanded sections and 18,030 scores. Regression fixtures now distinguish separate measurements with the same player ID.
- [x] Recorded WebKit changing the player underneath a tap when it replaced estimated row heights. Measure boards with up to 1,000 rows directly. Keep virtual rendering for larger lists and check focus return on organization targets. Direct WebKit navigation passed.
- [x] December 19 matched reviews remain in collection. No eligible free-agent signing, winter package or pre-agreement trade board justifies changing a public model.
- [x] Chrome, Firefox and WebKit matched the full candidate against release 60, including all 601 domestic panel digests, 545 category pairs, 18,030 club scores per engine, navigation, keyboard, touch, trade offers and recovery. No changes to public prediction models.
- [x] Release 61 deployed. All 17 startup assets, four role assets, both team indexes, headers, private path checks and live timestamp passed. Public smoke covered 23 pages, 75 sort combinations, 30 destinations and the predictions dashboard.
- [x] Isolated a slow transfer between a 2025 fallback hitter and a more complete 2026 hitter. A larger idle budget gave inconsistent results and was discarded. A local single-pass experiment reduced median repeat latency on the slow default-list fixture from 127 to 106 ms across six pairs.
- [x] The single-pass builder with trimmed arrays matched release 61 for all 601 domestic report panels, 545 highlight pairs and 18,030 club scores per engine in Chrome, Firefox and WebKit. Sparse, tied, nonfinite and missing test cases passed.
- [x] Matched 727,529 percentile results against ecd9b61 on the December 19 dataset. Both caches hold 1,706 sorted arrays in 3,781,704 bytes. No unused backing storage remained.
- [x] Separated peer FanGraphs fields from other hitter measurements on dev. A player without those fields opens with 246,705 comparison bytes in the consolidated build. Players with those fields retain the full comparison.
- [x] [Measured the percentile builder](docs/refinement.md#percentile-experiment) on both simulated connections. Indexed traversal reduced the sampled peak relative to the iterator but still used about 1.3 MB more transient memory than release 61. Overall repeat times were mixed.
- [x] Found and fixed a mobile Compare race. Chrome, Firefox and WebKit passed retry, superseded selection, unchanged tabs and second-slot focus with the first split export.
- [x] Verified the consolidated build against the actual pre-pack candidate, including 10,144 domestic player records, 765 international records and 4,533 transactions. At 2 Mbps full first hitter reports fell from 3,965 to 1,693 ms. Later hitter selections rose from 131 to 140 ms. [Paired measurements](docs/refinement.md#paired-full-report-results).
- [x] The expanded list on a simulated 10 Mbps connection opened the first complete hitter report in 617 ms versus 1,170 ms. On the 2 Mbps default list the first detailed switch took 508 ms versus 543 ms. Median repeats were slower at 104 ms versus 88 ms. Preserve both measures in future runs.
- [x] Rechecked the live site and [morning schedule](docs/launch.md#morning-refresh-timing) at 18:15 Pacific. Public data matched December 19. Wake is enabled for December 20 at 06:50:50 Pacific. The last task returned zero without a recorded resume event.
- [x] All three engines matched the 601 domestic report panels, 545 highlight pairs and 18,030 club scores against the reference or direct calculation. Tested overlapping selections during a corrupt response, explicit retry and Compare focus. Dashboard, navigation and history suites passed.
- [x] [Rapid switching](docs/refinement.md#rapid-switching-and-release-decision) exposed a delayed download. With no reading pause, the first detailed hitter took 2,661 ms from its own tap versus 487 ms. Elapsed time through that hitter was nearly equal, but all six took 5,239 ms versus 4,979 ms. Starting on a detailed hitter used the same bytes and took 4,459 ms versus 4,316 ms.
- [x] [Draft PR 62](https://github.com/TeranUpchurch/BaseballTrends/pull/62) stays on dev. A disposable low-priority fetch experiment reduced the first detailed switch from 2,845 to 2,570 ms compared with dev. It also added 41 ms to the first report and could waste 513,060 bytes on single-report visits. Discarded.
- [x] Built an exact integer encoding for the supplemental hitter FanGraphs file. Simulated gzip transfer fell from 513,060 to 409,874 bytes. Both exports matched the complete December 19 candidate including all 10,144 domestic records, 765 international records and 4,533 transactions. No speculative requests added.
- [x] [Paired compact file test](docs/refinement.md#compact-hitter-comparisons) across 32 mobile simulations. At 2 Mbps the later detailed hitter opened in 2,473 ms versus 2,876 ms. Six selections starting with a detailed hitter regressed by 106 ms at 2 Mbps and 42 ms at 10 Mbps.
- [x] Chrome, Firefox and WebKit passed the compact file checks, including report parity, club scores, Data Saver, hidden documents, selection changes before idle work, retry and profile links. A four-run 2 Mbps diagnostic measured 1,707 ms until the supplemental response ended and another 808 ms to usable tabs.
- [x] Traced the post-download interval. In four diagnostic selections, hashing plus parsing took 23 to 27 ms, unpacking and applying the file took 249 to 289 ms, and preparing comparison groups took 321 to 490 ms. Keep the integrity check.
- [x] Tried direct numeric reads and caching cohort objects. Neither materially reduced the total. A prototype reading the original columns directly reached a 567 ms median after download in four traced selections.
- [x] Compared the reader against 97fbc04 in 32 fresh mobile Chrome launches. At 10 Mbps, opening a detailed hitter first took 1,322 ms versus 1,482 ms. After adding table cleanup a separate six-pair replay improved the median again against the same reference (1,350 versus 1,482 ms). The full sequence p90 was 51 ms slower.
- [x] Reduced the first ranking pass from 13.45 to 5.20 MB of incremental Node heap. Release column views after full expansion. The exhaustive replay retained 14.59 versus 14.51 MB and sampled peak growth increased by 4.84 MB. All 727,529 rank values matched. Chrome, Firefox and WebKit matched the independent row reader, the release panels and all 18,030 team scores per engine.
- [x] [Final paired checks](docs/refinement.md#follow-up-comparisons-after-cleanup) at 10 Mbps reversed the earlier detailed-first regression against ordinary scaled columns. Median completion improved from 1,371 to 1,223 ms. On the 2 Mbps rapid sequence, processing fell 38% versus 97fbc04 with similar network time. The whole sequence p90 rose 88 ms and median later taps rose 12 ms.
- [x] December 20. Released PR 62 and verified the daily marker, full export, public assets and mobile navigation.
- [x] [Lossless hitter rates and indexed lookups](docs/refinement.md#lossless-hitter-rates-and-indexed-lookups) cut the supplemental transfer by 24,884 gzip bytes. The exhaustive rank replay matched all 727,529 values. Sampled incremental memory fell from 55.77 to 42.21 MB. Includes array buffers.
- [x] Added timestamp-only [wake checkpoints](docs/launch.md#morning-refresh-timing) to distinguish a terminated hold from a late dispatch. Verified the one-second hold and local write on Windows. No task registration changes.
- [x] [24 paired-build mobile sessions](docs/refinement.md#december-20-switch-timing) with equal HTTP delivery. Six-player medians fell in all four scenarios. At 2 Mbps after a light hitter, the detailed tap fell from 2,371 to 2,119 ms, including 1,652 ms of download. Opening a detailed report first improved at 10 Mbps from 1,261 to 1,111 ms.
- [x] Six further 10 Mbps pairs with no other suites running reversed the light-first slowdown. Completed first reports improved 561 → 546 ms, switches with no download 69 → 63 ms, detailed taps 777 → 656 ms. The initial preview still took longer (77 → 94 ms).
- [x] Prototyped one exact winner file per detailed MLB hitter. Chrome matched all 55 reports. The 2 Mbps first detailed switch after a light hitter dropped from 2,127 to 299 ms, but separate requests increased median later taps from 123 to 275 ms. Do not ship that variant.
- [x] [Batched reports](docs/refinement.md#exact-mobile-hitter-reports) on dev. The three-per-file prototype cut 2 Mbps outstanding response time from 1,651 to 392 ms. Crossing a file boundary still slowed repeat taps. Switched to synchronous cache hits and up to six adjacent winners per request, targeting 165 KB raw per batch. The December 20 export has 19 files covering 62 MLB hitters. Startup cost +348 gzip bytes.
- [x] On the default six-hitter sequence, 50,061 versus 631,695 comparison bytes (92% less). Four 10 Mbps pairs opened the first detailed report in 333 vs 832 ms. Later taps were 24 vs 21 ms. In two 2 Mbps pairs the first light report took 444 vs 1,323 ms and the next detailed hitter required no additional download. Results are specific to this ordering and snapshot.
- [x] All 62 default MLB hitter reports matched the full browser scorer in Chrome, Firefox and WebKit, including raw and percentile display, acquisition comparison and top-ten rankings. Verified synchronous cached selection, stale response protection, corrupt-file fallback, failed advanced evidence, retry and custom scoring. The new race check starts in a fresh browser context with a bounded wait.
- [x] Extended the dev report exporter to starters and relievers with separate recent-acquisition cohorts and role-specific batches. Chrome matched 62 hitters, 26 starters and 59 relievers against the full scorer. December 20 now has 35 report files and 17 startup scripts (+353 gzip bytes over the hitter-only build).
- [x] Removed the unnecessary full comparison download for domestic market sorting. [Browsing replay](docs/refinement.md#pitcher-reports-and-market-browsing) verified 20 sorted and filtered results, 441 shuffled selections and on-demand advanced evidence. Collected JS memory measured 40.30, 31.73 and 31.60 MB after successive passes on the final build. Custom settings still use the full model.
- [x] [Pitcher timing](docs/refinement.md#pitcher-switch-timing) at 10 Mbps. Up to five pitchers per file lowered median cold completion from 765 to 422 ms for starters and 1,139 to 391 ms for relievers. The ten-player sequence improved for both. Median later taps were 7–8 ms slower.
- [x] Two 2 Mbps pairs per pitching role. Median first completion fell from 2,991 to 594 ms for starters and from 4,176 to 647 ms for relievers. Ten-player sequences fell from 3,809 to 2,022 ms and 5,163 to 2,133 ms. All 147 reports, 75 sorts, 23 pages at five widths and peer retries passed Chrome, Firefox and WebKit. On December 20 the next scheduled wake was still ahead.
- [x] Release 64 merged and deployed (fe46fde). Verified public navigation, desktop and mobile accuracy views, mobile scores for all three roles, access to All metrics and recovery from interrupted startup.
- [x] Dev advanced-first replay. All metrics for the original winning club needs no full role transfer. Shuffling 147 selections three times transferred 2,008,130 comparison bytes in total with no peer file until the comparison club changed.
- [x] Tested consecutive taps with 350 ms reading time at 2 Mbps. The median worst repeat fell from 554 to 201 ms for starters and 481 to 122 ms for relievers. If browsing stops at a boundary the next file may be unused. Keep the guardrails and test more days before promotion.
- [x] Chrome, Firefox and WebKit matched all 147 default All metrics tables before formatting and in both rendered modes. Tested clearing and restoring the club, leaving the tab while loading and making two more choices before releasing the delayed response. The last selection and values won. Data Saver, hidden documents and stale selections suppressed idle work.
- [x] Compared December 20 and 21 file sizes, cache reuse and coverage. Three shuffled passes downloaded each batch once.
- [ ] Check real devices before broadening early downloads. Measure how often visitors finish the next file only with privacy-preserving aggregate evidence.
- [x] [All metrics experiment](docs/refinement.md#mobile-all-metrics-layout) on dev compared nine large reports against #66. Exact panel output matched. Raw switch median fell from 262 to 211 ms, clear from 215 to 194 ms, sort from 236 to 222 ms. Opening was 15 ms slower and typing 2 ms slower at the median. Dropped an offscreen layout that omitted accessible rows.
- [x] Repeated without concurrent browser suites. Median open changed 315 to 300 ms, type 42 to 39 ms, clear 243 to 215 ms, sort 264 to 243 ms and switch 271 to 236 ms. Search p90 fell 285 to 72 ms. Clear p90 rose 264 to 284 ms. First-open improvement remains uncertain. Chrome, Firefox and WebKit matched all 147 reports and passed touch checks.
- [ ] Release 67 shipped at the owner's request after repeating December 21 tests. Check the December 22 snapshot when available. Prioritize first open, clear-search tails and physical screen-reader coverage.
- [x] Skills on the default domestic free-agent market use raw fields already in the export. Before release, all 20 filtered boards (ten skills, best club and one selected target) matched full scores with no comparison-file requests. The UI smoke test now waits through loading before comparing the Power bats board with the finder.
- [x] [Smaller opening files](docs/refinement.md#cold-market-report-downloads) tested on 60 ten-player journeys. All 147 reports agreed. On a ready board at 2 Mbps median first completion improved by 133 to 145 ms. At 10 Mbps relievers regressed on both cold and ready boards. Kept the split in QA only. Default export retains 37 files.
- [x] Added and ran a separate trace pass. One 2 Mbps reliever trial spent 295 ms after the synchronous detail function returned. At 10 Mbps both first completions were within 3 ms in that trace. The delay varies substantially.
- [x] [First-frame diagnostics](docs/refinement.md#mobile-report-frames) now distinguish click work, name visibility, response completion, tab insertion, layout and a following frame. Dev starts the same report request earlier, decodes only the chosen player and preserves the preview link through completion. No new fetches or export changes.
- [x] Final 60-open paired trace reduced decode medians from 10 to 4 ms at 10 Mbps and 32 to 9 ms at 2 Mbps. Paint changed from 328 to 365 ms and 862 to 842 ms respectively. Name visibility regressed on both profiles. Hold for review. All 147 reports, focus retention, fallback and touch checks passed across Chrome, Firefox and WebKit.
- [x] Revisited cold mobile taps against #68. Reusing the entire offline preview, including the name link and quick stats, avoided replacing it on selection. With a 300 ms loading notice, 10 Mbps median paint improved for both the initial player (301 to 235 ms) and a different player (276 to 240 ms). At 2 Mbps the latter rose from 524 to 561 ms. See [mobile validation](docs/refinement.md#reusing-the-market-preview).
- [x] [Release 69 mobile comparison](docs/refinement.md#release-69-mobile-comparison) paired 96 cold opens with #68. The 600 ms loading notice, offline preview reuse and smaller first files reduced median report paint from 244.5 to 204 ms at 10 Mbps and 543 to 357 ms at 2 Mbps. Every role improved at both speeds. The 10 Mbps layout p90 still needs attention.
- [x] Tested timeout recovery across three engines. Fast-link reliever comparisons against #68 covered 200 selections without an unexpected peer download. In the six-pair run median first completion improved from 351 to 270 ms. Repeat median stayed at 17 ms, p90 rose from 30 to 53 ms. [Repeat evidence](docs/refinement.md#repeat-selections-and-timeout-recovery).
- [x] Added a loopback replay of the prior explorer script for ten-player sessions. Use the [repeat test settings](docs/refinement.md#repeat-selections-and-timeout-recovery) with `--suite switchtime`. Omit `BT_PANEL_REFERENCE` to isolate file layout.
- [ ] Repeat the trace with December 22 data. From dev run `python -B research/qa_site.py --candidate D:/BaseballTrends --browser chrome --suite reportframes` with `BT_OPENING_PAIR=1`, `BT_PANEL_REFERENCE=1fbc7a7` and `BT_SWITCH_ROUNDS=4` for each of `BT_ROW=0` and `BT_ROW=1`. Check the date before recording cross-day results.
- [ ] Profile the first two frames on physical phone hardware. Check repeat tails and forced raw expansion. Preserve Data Saver and avoid unrelated downloads.
- [x] December 21 wake checkpoints, morning staging and archive verified independently. Resume from sleep remains unverified.

## Research record

**C3 · Prospective review.** [C2 reported interest](docs/reported-interest.md) gained one first choice across 23 signings. July coverage insufficient. Keep public and daily models unchanged. [Private matched review](docs/prospective.md#c3-private-release-review) implemented. December 16 capture verified for 90 of 90 free agents. Keep collecting outcomes. [Directory pilot](docs/development.md#directory-pilot) validated locally. [Portfolio walkthrough](docs/engineering.md) complete on dev. KBO transfer and duplicate-name checks passed on the December 16 replay. [Phase I](docs/international.md) restored five NPB profiles and one domestic fallback. [Multi-year study](docs/transition-study.md) complete. [2027 forecasts frozen](docs/transition-study.md#forward-check--2027). [Verified signings and playing time](docs/arrival-study.md) tested. Domestic affiliate audit complete. [Phase D](#d--player-and-organization-pages) completed. International search and comparison handoffs verified. [Publisher rehearsal](docs/development.md#rehearse-a-completed-publisher-refresh) passed. Release #46 live. First international ledger verified. [PR #47](https://github.com/TeranUpchurch/BaseballTrends/pull/47) activated the trade archive. The read-only report matched the first capture, one board and zero scorable deals. December 18 automatic captures verified. Review new outcomes and agreement dates as they appear. [Ranking methods](docs/ranking.md) · [Connections and acquisitions](docs/connections.md) · [Market competition](docs/market-competition.md) · [Affordability results](docs/affordability.md) · [Playing-time study](docs/playing-time.md) · [Preference results](docs/acquisition-preferences.md) · [Forecast versions](docs/prospective.md)

This is the working plan for product, research and engineering. Use the [project guide](PROJECT.md) for implementation details, the [documentation index](docs/README.md) for studies and the [feature guide](docs/using-baseball-trends.md) for current user instructions. Everything described as planned or proposed below is future work.

## Product direction

Help a fan answer three questions quickly. **What changed? Why does it matter to my team? What can I explore next?** A newcomer should reach a useful answer without configuring a model. An analyst should be able to trace that answer to its inputs, sample, date and limitations.

| Question | Answer the product should give | Guardrail |
|---|---|---|
| Who resembles our players? | Statistical fit, with raw values, percentile gaps, all metrics, groups, weights or nearest peers | A close match can reflect a shared weakness. |
| Who does the organization pursue? | Traits overrepresented among acquisitions or draft picks compared with a relevant player pool | Observed patterns cannot prove intent. |
| Where might he sign? | Return estimate, conditional alternatives and an evaluated destination ranking | Keep a 0–100 fit score distinct from a probability. |
| Where could he develop? | Specific predicted skill changes with comparable players, sample size and uncertainty | Separate development, park effects and selection bias. |
| What would a trade cost? | Plausible packages, constraints and a range of value for each side | Completed trades alone cannot establish acceptance odds. |

**Defaults to preserve.** Neutral first visit, MLB first, all available metrics for player fit, visible Rank by, optional deeper controls, system theme, keyboard support, searchable lists and local-only saved preferences. Preserve the free-agent board's fit ordering. A personalized entry point must leave the board one action away. Keep advanced functionality available without adding another permanent row of controls.

## Delivery order

Work in small releases. Sequence reflects dependencies and value, with no assumed dates or spending commitments. A research result can ship as documentation even when the public algorithm stays unchanged.

| Priority | Workstream | Starting point | Next deliverable | Prerequisite |
|---|---|---|---|---|
| 1 · A | Offseason intelligence | My team, local visit history, watchlists and daily moves exist | A1–A3 complete. A4 league feed and first scenario audit on dev, user review remains | Comparable observations verified |
| 2 · B | Organizational fingerprints | B3 evidence state and B4 sensitivity audit on dev | Keep preferences unranked until stronger evidence | Comparable pools and dated identities |
| 3 · C | Predictions | C3 private evaluator tested · public rankings unchanged | Collect fresh outcomes | Frozen inputs and prior-only training |
| 4 · D | Player and team pages | Phase D live | Check physical devices and screen readers | A and B summaries, clear score labels |
| 5 · E | Quality and reliability | Publication checks, QA and retry logic exist | Coverage and recovery drill complete · measure accessibility and performance | Start basic checks with A1 |
| 6 · F | Trade simulator | Two-team suggestions, retention and proxy replay live | Collect new deals and verify agreement dates | D handoffs and E contract checks |
| 7 · G | Discovery and sharing | Sharing and 37 script-free pages tested | 37 live URLs verified · retest after directory expansion | Stable route and privacy contract |
| 8 · H | Portfolio | Demo, architecture and case study on dev | Refresh evidence after releases | Collect evidence with every release |
| 9 · I | Additional leagues | Domestic coverage report and KBO evidence checks on dev | Collect prospective moves and audit playing-time selection | E audits, reuse rights and identity checks |

**First release sequence.** Finish A3 with the minimum E checks. Start B1 and C1 from the same dated player and transaction definitions. Ship B2 after the comparison pools pass review. Run C2 privately while completing A4 and D. A failed prediction experiment should never block a useful descriptive feature. Keep the roadmap and portfolio evidence current throughout.

## First delivery: the daily briefing

**Example walkthrough.** A fan follows a team that just added a starter. On the next published day, the fan sees the move, the previous and current rotation workload estimates, and a shortcut to available starters. If a saved pitcher is affected, show the change in his public ranking separately. The display should still make sense if rotation need increases or stays flat.

### A1 · Establish the comparison

- [x] Read [daily.js](preview/daily.js), [fans.js](preview/fans.js), [the briefing checks](research/check_briefing.cjs) and [the archive rules](docs/prospective.md). Trace which fields are frozen, calculated on demand or stored only on this device. Record a baseline screenshot and initial transfer size.
- [x] Build a small synthetic fixture with two clubs, two dates, a signing, a trade, a newly available player and a watched player. Include a repeated transaction, missing salary, an unscored prospect and a player with a prior-season performance line.
- [x] Keep one comparison per club and published date. Compare canonical unfiltered values before applying display filters. Record observation dates, metric definition and roster level. Never compare unlike versions or silently interpret missing data as zero.
- [x] Prove that a same-day reload, tab switch, sorting change or older cached snapshot cannot consume the previous visit. Verify first visit, skipped days, disabled storage, two followed teams, corrected roster data and a season boundary.

**Verified December 15, 2026.** The [two-date trace](docs/observations.md) exposed late transaction reports. A December 10 signing first appeared on December 14. A1 now checks 30 days of previously observed IDs within the prior scope. A new club, season or formula starts a new comparison. Old unversioned history resets once. The first-screen design must distinguish reported date, actual transaction date and a change in data coverage.

**Exit check.** The fixture yields the expected direction and magnitude for each supported change, exactly once. A missing baseline shows a dated current summary without a fabricated change. A transaction and a simultaneous ranking move can be linked by time without claiming causation.

### A2 · Make the first screen useful

- [x] Extend the existing My team briefing. Start with up to three concise updates, then offer Show more. Each update needs a team or player, a verb, a date, one meaningful number if available and one relevant action.
- [x] Label newly observed records separately from verified status changes. Never call an older transaction a move made today.
- [x] Prioritize confirmed moves involving watched players, then changes to the followed club, newly eligible fits and emerging targets. Deduplicate overlapping stories by stable event and player IDs. Use date and stable ID for deterministic ties.
- [x] Give new visitors a neutral league summary and a team picker. For returning fans, offer an opt-in start on My team. Keep existing bookmarks, the market landing route and local watchlists intact.
- [x] Give each empty state a distinct message. Differentiate no changes, unavailable data, insufficient history, stale refresh and filters hiding all rows. Show the actual publication date and last comparison date.

**Verified December 15, 2026.** [Daily highlights](docs/observations.md#daily-highlights) uses the existing briefing and startup preference. A bare My team visit without a selected or followed club starts with league stories. The explicit league route survives reloads even after following a club. New listings with older source dates cannot establish a new release. Test the empty comparison as well as the busy one.

### A3 · Connect the next action

| Update | Qualification | Destination and state to preserve |
|---|---|---|
| Newly available fit | Verified status transition and a valid score for this club | Free agents with target club, MLB/MiLB market, role and selected player |
| Emerging trade target | Rostered outside the club and newly entering a defined shortlist under comparable settings | Trade watch with source, target and selected player. Offer simulator handoff. |
| Changed need | Comparable position workload or depth observations | Team needs at that position with both dated values and coverage |
| Market mover | A tracked player's public destination changed under the same model and return setting | Prediction history with correct player, date and model |
| Confirmed transaction | Dated signing, waiver or trade with valid parties | Matching transaction detail and club context |

- [x] Preserve back navigation, scroll, focus and filters. On a phone, show the selected detail and an obvious path back. If a player leaves the pool between visits, show the dated move instead of selecting an unrelated player.
- [x] Test all 30 team handoffs, both roster markets and combined pitchers. Check a cold load, rapid repeated activation and a failed optional study request. Extend [the journey test](research/check_journey.cjs).

**Release gate.** A first-time visitor and a returning fan can identify a change and reach evidence without reselecting a team. The page remains useful without saved state, and no new heavy data file is required to load Free agents.

### A4 · Expand to the league

- [x] December 17 · dev. Moved Start here beside Follow team, retained explicit routes and kept following independent from the startup choice. Verified denied storage, reset, five viewport widths and 60 touch captures in three engines. The pinned dashboard still skips the prediction files. The live startup retry check also recovered from a deliberately interrupted data request.

- [x] **December 17 · dev.** Home → All teams now switches between seven-day moves and best available fits. Filter by followed clubs, saved players and MLB (default), MiLB or both. One destination per free agent, at least 100 PA or BF and ten shared metrics with three contributors each. Scores describe similarity, with no signing probabilities. Move filters use current level. Older moves without profiles remain in the combined view. Full lists are unchanged.
  - Verified a 189-file split build in Chrome across five widths. Covered empty filters, rapid switching, following Seattle, expanding results and keyboard return to the fourth card. The club, score and metric count matched the full market. Scoring runs in batches and cancels on filter changes. The 75-sort, 30-destination and 23-page replay passed.
- [x] **December 17 · dev.** Audited the existing [private signing scenario](docs/competition.md#december-16-scenario-audit). Reproduced 90 frozen forecasts in both models, reversed 75 agreements independently and measured 41,847 shifts. Only five reached 0.50 pp. No public change.
- [x] Replayed all three archived dates (December 14–16), verifying 90 candidate distributions per model per date. All 875 comparable shifts ≥0.10 pp retained direction on each subsequent date, 859 still cleared 0.10 pp on December 16.
- [ ] Evaluate eventual moves against frozen controls. Review stability across more active markets and privacy before considering aggregate publication.
- [ ] Review the first screen with a new fan, a returning fan and an analyst. Ask each to find a relevant event and explain the number. Record confusion, clicks and elapsed time. Revise labels before adding more cards.

## B · Organizational fingerprints

**Decision to support.** Does a club acquire players with a particular trait more often than comparable organizations, and has that changed?

- [x] **B1 · Define the cohort.** Build on [Team tendencies](docs/tendencies.md) and [leadership dates](docs/leadership.md). Keep rosters, signings, trades and drafts separate. Use pre-move stats and club assignment at the event. Deduplicate player events and record missing coverage by role, level and season.
- [x] Compare against eligible contemporaries of similar position, level and opportunity. When only completed movers are available, label the comparison accordingly. Keep draft comparisons within draft class and selection range. Avoid pooling incomparable tracking systems.
- [x] **B2 · Estimate differences.** Start with extension, release angle, fastball shape and pitch mix for pitchers, and chase, contact, airborne pull, speed and defense for hitters. Show club and reference values, percentile difference, sample, seasons and uncertainty. Shrink sparse estimates toward league norms. Choose minimum evidence rules using stability tests before ranking clubs.
  - [x] [First stability screen](docs/research-baseline.md#b2--first-stability-screen) across eleven traits. Only 44 of 95 estimates with eight players and three seasons kept their direction across year omissions. The follow-up screen requires eight players, three seasons, stable signs under player and season omissions and wider matching, and a maximum-statistic adjusted p ≤ .05. [Zero of 558 passed](docs/acquisition-preferences.md). Keep rankings closed.
- [x] **B3 · December 17 · dev.** Team tendencies explains why none of 558 estimates qualified. Descriptive comparisons default to club name with optional adjusted-gap sorting. All 14 acquisition traits open editable MLB percentile searches. Four-seam extension and spin and actual ISO are labelled related measurements. Chrome verified all shortcuts, five widths, draft and trading controls. Private trace reproduced all 558 estimates and prints each eligible player and reference.
- [ ] Defer ranked summaries, individual inclusion lists and finer position splits pending evidence and permissions. Keep the existing windows, role, acquisition type and fit methods.
- [x] **B4 · December 17 · dev.** [Persistence audit](docs/acquisition-preferences.md#persistence-and-transaction-sensitivity) removed whole transactions and excluded repeat players across adjacent windows. Omission disrupted direction or coverage in 47 of 95. Just 16 of 32 repeated direction across the latest periods at a four-player minimum. None reached eight players on both sides. Boston extension and Baltimore arm angle remain unconfirmed. Retain the earlier 499-shuffle screen.

**Exit check.** Every club has a supported summary or a transparent insufficient-data state. An analyst can reproduce one displayed trait from its eligible players. A candidate never contributes to the profile used to evaluate his own move.

## C · Advanced prediction research

### C1 · Lock the evaluation before tuning

The four-winter replay covers **460 free agents who changed teams**. The rolling model picked 25 first, Changes picked 26, and competition plus Changes picked 28. The last comparison gained two hits in the first two winters and none in the last two. The combined player-preference experiment picked 24. These are retrospective comparisons on the same moves. See [vacancies](docs/vacancies.md), [competition](docs/competition.md) and [preferences](docs/preferences.md).

- [x] Maintain separate targets for re-signing, destination conditional on leaving, full destination including return, probability of being traded and trade destination given a trade. Split deadline and winter deals. Never compare hit rates across different candidate sets as though they were equivalent.
- [x] Keep a register of model version, input cutoff, eligible pool, training winters, missing-data policy, weights, primary metric and fallback. Freeze daily predictions before outcomes. Preserve the original snapshot when a source revises history.
- [x] Evaluate the same moves and dates for every comparator. Report eligible and excluded counts, top 1/5/10, mean rank, log loss, calibration and concentration by club. Use Brier score and reliability plots for binary outcomes. Include paired gains and losses and uncertainty accounting for repeat players and winter effects.
- [x] Use earlier winters for tuning and rolling tests. Treat already inspected winters as exploratory. Reserve new prospective outcomes for confirmation. Compare with uniform choice, prior frequencies, the best simple baseline and the public incumbent.

**C1 complete.** [Locked benchmarks](docs/research-baseline.md) cover three signing and four trade decisions. Replay denominators are 552 signings, 5,231 winter player observations and 6,623 deadline observations. The [forecast archive](docs/prospective.md) tracks future model releases separately. Confirmation awaits fresh outcomes. Public rankings remain unchanged.

### C2 · Experiment queue

| Order | Question | Proposed experiment | Main failure to guard against |
|---|---|---|---|
| 1 | Does a club's acquisition history add information? | Add B traits to the rolling model one group at a time | The eventual acquisition influencing its own fit |
| 2 | Is a real opening more useful than prior workload? | Compare dated projected playing time, incumbents, options, departures and internal replacements | Modern charts substituted into historical seasons |
| 3 | Can a club afford the likely deal? | Compare guaranteed payroll, arbitration estimates, tax headroom, spending history and projected term | Using the final contract or treating payroll as a hard cap |
| 4 | Do remaining alternatives change the favorite? | Compare substitution effects by role, projected price and signing order | Using future signers to define the unsigned pool |
| 5 | Do relationships or similar historical moves help? | Test prior affiliations, agent ties if licensed, geography and nearest historical signings | Inferring personal intent or relying on sparse records |
| 6 | Can nonlinear ranking improve ordering? | Compare regularized conditional regression, shallow boosted trees, learning to rank and calibrated blends | Random row splits across the same player's destinations |
| 7 | Does reported interest add incremental value? | Separate timestamped, attributable reports from the stats-only model | Backdated articles, duplicate reports, rights and rumor amplification |

- [x] Start with one feature group and a frozen baseline. Group alternatives by player and market date. Fit calibration and ensemble weights only on prior out-of-sample predictions. Track training cost, daily runtime and model size.
  - [x] [Acquisition history replay](docs/acquisition-preferences.md) across seven matched comparisons. Combined lost four departure picks. Winter Control & payroll gained one, a result readily reproduced by shuffling club profiles. No daily challenger added.
- [x] [Test reconstructed openings](docs/playing-time.md). Lock the primary comparison to a +0.10 logit adjustment for one standard deviation of projected room, updated before signing day. Compare repeated workload, projected incumbents, reduced coverage and prior-fold-only weighting. Score playing time, trade risk and buyer selection separately. Retain every C1 fallback case.
- [x] Audit dates and collect historical playing-time data. The cache now includes 330 team-specific MLB workload files and 30 first-half minor league files. Check both markets on the locked C1 decisions.
- [x] Recover small samples, multi-club players and older measurements. Usable trade preference scores rose from 375 to 567 of 786. Separate trade risk from destination accuracy.
- [x] [Test affordability](docs/affordability.md) on the same rolling switches with and without updated openings. Primary adjustment adds 0.10 logit per standardized unit of payroll room after estimated arbitration and commitments, scaled by projected price and blended across projected term. Compare guarantees, spending tendencies and annual-only alternatives. Keep missing price cases. Validate contract projections separately.
- [x] [Test candidate-specific competition](docs/market-competition.md) on all 460 switches and 552 signings. Primary comparison adds +0.10 logits per standard deviation of unmet demand (similar departures less signings and buyer-weighted remaining supply) to openings. Freeze same-day moves out. Test spending, price, recency and supply separately.
- [x] [Test prior MLB ties](docs/connections.md) (1.5× odds for a former club in the previous eight completed seasons), repeat acquisitions (+0.10 logit per standardized excess among the ten closest same-market, same-role movers) and their sum on openings. Hold out each decision year, exclude the subject from peers and preserve the original team's probability. Separate switches, all signings, winter trades and deadline trades. Compare role volume, dated organizational ties and prior roster overlap.
- [x] [Experiment 6](docs/ranking.md) compared a probability blend of the openings control, regularized conditional choice, pairwise ranking and shallow gradient-boosted trees to openings. Use the prior C2 results to define a second, market-specific hurdle (spending habits for switches, directional deals plus spending for winter, roster overlap at the deadline). Score first choice first, then top five and log loss, including equal-weight trades. Hold original-club probability fixed for all signings. Keep 2022 as cold start, report 2023 onward separately, calibrate only on earlier out-of-sample forecasts. No public promotion on reused winters.
- [ ] Validate the winter probability blend and compact deadline regression against simpler rules on fresh moves. The primary blend lost first-choice accuracy versus those rules. No daily or public ranking change.
- [ ] Freeze and validate directional trade counts for winter, roster overlap for July and the raw-neighbor blend on new deals. Keep package-weighted scores. Agent ties and geographic preference remain untested.
- [ ] Validate multiyear spending and prior dollars on fresh decisions. Add timestamped arbitration, tax payroll and option information before interpreting financial capacity literally.
- [ ] Score dated primary and shared positions as signings resolve. Audit dated option decisions and internal replacements before attributing gaps to external demand. The 2022 query returned a 2026 load date, so historical results use reconstructed workloads.
- [ ] For trades, add standings and playoff odds as observed at the cutoff, control years, salary, positional gaps, seller needs and buyer return assets. Evaluate the likelihood of moving separately from the buyer ranking. Keep deadline and offseason results visible.
- [x] [Experiment 7](docs/reported-interest.md) tested manually reviewed links separately. Only 6 of 23 signings had usable evidence. No July 1 links in the limited review. Do not infer a trade effect.
- [ ] Treat rumors as an optional separate forecast. Require dated sources and reuse permission before collection. Exclude post-agreement reports. Preserve a comparable forecast that uses public baseball data alone.

### C3 · Public release decision

- [x] Set the prospective rule before new results. Start with dated openings versus rolling for free agents changing clubs. Lock model revisions before enrollment. Use the same last common forecast strictly before the first known agreement or transaction, external clubs only. Start after registration. Require at least 200 distinct switches across at least two completed winters, reviewed once at winter end. A scoring revision restarts enrollment.
- [x] Implement a [private read-only report](research/release_review.py). Count all eligible baseline cases and require ≥95% paired coverage. Report missing inputs, role and winter splits. Require a positive lower bound for the paired 95% bootstrap interval on first-choice credit, positive gain in two winters, top-five decline ≤1 percentage point, log loss increase ≤0.01 and top-share calibration error increase ≤1 percentage point using existing bands. No automatic promotion. Register trade experiments separately by market and cluster by deal.
- [x] Register and test [winter and deadline buyer comparisons](docs/prospective.md#c3-trade-buyer-trials). Beginning in 2027 freeze the exact November 1 and July 1 boards. Compare package to control, weight connected transactions equally and keep scores hidden until each market has 150 matched deal groups across at least two closed seasons. Verify official dates privately.
- [x] Verify the first paired daily capture. December 16 had 90 matched free agents, all 30 clubs per ranking and identical return shares. Checksums passed. Zero eligible outcomes so far. The December 15 archive had 90 rolling forecasts and no saved dated batch. A read-only dry run produced 90 challenger records. No backfill. Registration 1 compares shared slots to rolling, including the partial first winter. Audit manually supplied agreement dates before review.
- [ ] Keep a challenger private if the gain is driven by a single winter, uncertainty remains large, calibration worsens materially or a common missing field breaks coverage. Record negative results. Continue the existing private daily process without a second scheduler.
- [ ] Before promotion, document matched prospective results, subgroup checks, changed player examples and a rollback version. Version any published score change and mark the break in history. Never rewrite older predictions.

**Exit check.** A reviewer can reproduce the comparison from the named fixtures and distinguish a forecast made before a move from a historical replay. Private weights, the shadow database and individual experimental predictions stay out of the site export.

## D · Player and organization pages

- [x] **Player overview.** Lead with identity, current organization or verified availability, position, season, sample, age and contract context. Explain injury gaps and prior-year fallback. Keep historical club membership tied to the selected date.
- [x] Place fit, predicted destination and potential development side by side with distinct units. Let users open percentile and raw comparisons, chart styles, career trends, closest players, contract value, spray and park fit, and forecast history. Load large studies on demand.
- [x] **Club overview · December 17 · dev.** Team tools now opens club-specific development evidence with a shareable filter URL. A thin sample keeps the selected club with an explanation and a way to widen filters. Historical rosters omit the current shortcut. Existing depth, payroll, control, acquisitions, draft, market, targets and system comparisons remain available.
- [x] **Navigation checks.** A local history panel shadowed browser history and the roster render cleared return state. Renamed the panel and retained the history entry. Verified Back after a full development reload, all 30 clubs across five widths and all 14 acquisition searches. Missing growth and park IDs have explicit recovery actions.
- [x] **D complete · December 17 · dev.** [Navigation replay](research/check_navigation.cjs) opens a changed-club player on the September 27 roster, selects Stats, compares two same-name candidates by organization and restores the dated comparison and filtered roster through Back and Forward. Global lookup opens the current club. Checked accent folding, dual roles, unavailable profiles, fallback samples, club handoffs and shared comparison dates on the December 13 split fixture. The date picker is now visible in Compare. The latest 60 board visits stay in tab memory and clear on reload. Share links remain explicit.

**Verified on dev.** [Profile browser checks](research/check_profile.cjs) exercise single and two-way IDs, unavailable records, prior-season explanations, exact destination and development values, Back, widths 320–1440 and all 30 club handoffs. Profile actions passed on a temporary split export. Historical rosters suppress current outlook cards. The local fixture is December 13. Full-season contract and acquisition context stays in the detail tabs.

**Exit check.** Starting from search, a user can explain a fit, compare two players and return to the same filtered list. A club search reaches its best available fits without a second club selection.

## E · Reliability and data quality

- [x] December 19 · morning checks. Include advisory coverage and affiliate counts with the existing read-only diagnostic. A December 18 replay showed 9,203 discoverable player-role profiles including 8,487 with stats. All 201 affiliates had season participants. Thirty-seven identities appeared on two parent roster feeds but all had exactly one current club in the directory. Preserve the distinction in subsequent audits. No coverage trend claim until at least three prior comparable reports exist.

- [x] December 17. [Release #46](https://github.com/TeranUpchurch/BaseballTrends/pull/46) deployed from da02daa to Cloudflare. Matched the public index and date marker, checked headers, private paths and 20 data chunks, then passed the desktop and mobile live smoke test. Today’s refresh contains 615 domestic and 13 international free agents. The frozen snapshot has 758 overseas profiles. The refreshed KBO candidate had 765 and passed 12 browser suites. Fetched the official approval notice and attachment into temporary storage. All 22 approvals matched the rehearsal. December 18 refresh included the KBO approval source and 765 international profiles.
- [x] Audited the existing December 17 archive with 90 signing and 662 trade forecasts. Rehearsed a same-day supplemental board in temporary storage with 7,820 rows. All 118 historical packages lack eligible prior boards. Never count them as failed guesses.

Start these controls with the first feature. Expand them into a private dashboard once the definitions are stable.

| Check | Response |
|---|---|
| Refresh dates, expected 30 clubs, matching season and source versions | Block an inconsistent release and retain the last verified public build. |
| Duplicate identities, conflicting status, impossible transfers or missing club references | Isolate suspect records, preserve the audit trail and block if core roster integrity fails. |
| Player and metric coverage by level, role, source and date | Report eligible, observed, missing and fallback counts. Flag unusual changes against recent successful days. |
| Partial optional data or an outdated source | Show a dated limited-coverage state and retry. Keep unrelated sections usable. |
| Forecast archive integrity and shadow capture | Verify checksums, idempotent retries and strictly prior eligibility. A private experiment failure must not break public refresh. |
| Performance, accessibility and presentation | Measure cold and repeat transfer, time to usable results, layout shifts and interaction latency on a consistent fixture. Compare before and after. |

- [x] Add fixtures for opening day, season rollover, a missing feed, stale roster, injury return, signing followed by trade, retirement and a player changing levels. Test DSL through Triple-A explicitly.
- [x] [Rehearse a failed refresh and a rollback](docs/coverage.md) offline. Both stale dates and unexpected fields were rejected. The same browser opened the prior, replacement and restored market and player pages.  Keep the public export allowlisted. Test private paths and ensure logs contain no credentials, search text or watchlists.
- [x] **December 17 · dev.** [Cross-browser QA](docs/qa-december.md#december-17--cross-browser-regression-checks) added a reproducible local split-build runner for Chrome, Firefox and WebKit. Verified 48 captures at four viewport sizes with system light/dark and reduced motion. Fixed pointer dismissal, keyboard visibility and redundant history writes. Follow-up reduced standard club visits from seven history writes to five. All three engines passed the single-tab 30-club tour with 156 writes each including setup. WebKit uses pacing in the test only.
- [x] **December 17 · dev.** December 16 publisher rehearsal validated the archive and generated 198 public assets. All four candidate checks passed in Chrome, Firefox and WebKit. Traced four genuine forecast dates per selected signing and trade profile. Missing version metadata now displays as unversioned, and the dashboard explains skipped market or model comparisons. No public ranking changes.
- [x] December 17. Verified all 37 deployed directory pages in Chrome without JavaScript. Tested 23 local routes in desktop light and mobile dark mode, including expanded market filters. No automated axe violations across 46 states. Contrast, links in text and prohibited ARIA attributes had incomplete checks. Keyboard tests verified the skip target is visible at 320 and 1440 pixels.
- [x] December 17. [Daily health verifier](docs/launch.md#check-a-completed-day) matched the exact live timestamp to the source stage, database and private forecast archive. Verified 30 clubs, six private model captures, 90 free agents, 662 trade forecasts, 7,820 offer profiles, 118 packages and ten arrivals. Added regression cases for missing private runs, missing boards and ledgers, and a public timestamp mismatch.
- [x] December 17 · dev. [Startup payload audit](docs/refinement.md#december-17-specialist-tables) deferred mechanics, deadline, positioning and model-only studies. Local gzip estimate dropped from 4,177,632 to 3,923,023 bytes on the same dated fixture. Recheck encoded transfer and first results on a future production release.
- [x] December 17 · dev. [Storage recovery and contrast](docs/qa-december.md#dashboard-recovery-and-contrast) preserved valid preferences and identified invalid contracts in three browsers. Checked all 30 team banner colors. Lowest simulated shortcut contrast was 4.92 to 1. Repeated 46 accessibility scans with zero automatic violations. Only contrast had incomplete items. The December 17 candidate passed the remaining browser checks after aligning the simulated 30-day move index and synthetic model version with the fixture dates. The corrected highlights replay also passed on December 13.
- [ ] Confirm physical touch and screen reader behavior, repeat against the public HTTPS host after release and track unusually rapid history writes.
- [x] Measure initial payload against a fixed dated release before setting a new reduction goal. Prefer cached indexes and optional data chunks over duplicating player records. A reused browser session must not combine mismatched snapshots.

**Exit check.** A maintainer can see what failed, which cohorts are affected, the last good release and the safe recovery command without inspecting raw feeds.

## F · Trade simulator

**F1–F4 first pass live.** [Package search, coverage audit and winter replay](docs/trades.md#build-a-return). A target plus a buyer can produce three kinds of editable returns. Existing players are locked. Salary retention applies to discounted fixed pay. Manual terms supersede it. Testing covers undo, saving, missing players and restricted contracts. Proxy replay retrieved 9 of 206 covered directions versus 16 for a nearest-value list. Keep both exploratory. [Dated input capture and replay](docs/trades.md#prospective-offer-replay) implemented on dev. A December 16 dry run validated 7,819 trade rows and 117 historical deal packages. All three engines exercised package creation, retention, undo, sharing and saving. First private capture verified December 17 with 7,820 profiles and 118 historical packages. December 18 automatic capture verified. Audit earlier agreements and test actual return retrieval. Do not proceed to F5 yet.

- [x] December 17 · dev. [Matched list replay](docs/trades.md#equal-length-return-lists) gave each method 626 name slots across 206 directions. Nearest value won eight deals, packages won four and 91 tied. Keep the public ranking unchanged. Added earlier agreement cutoffs for both directions. Neither private signing nor trade review had an eligible outcome by December 17. Next audit new agreements before scoring.

1. **Establish value ranges.** Audit control years, options, guarantees, salary retention, arbitration, aging, prospect levels and risk. Separate reported contract facts from estimates. Never equate missing salary with zero.
2. **Generate two-team packages.** Start with a target and acquiring club. Use [team needs and trade value](docs/trades.md) to shortlist feasible returns. Reject duplicates, ineligible players and impossible ownership. Limit search size and offer distinct prospect-heavy, immediate-help and balanced alternatives.
3. **Explain and edit.** Show both sides' projected value ranges, roster changes, payroll impact and unmet constraints. Allow locked players, counteroffers, retention changes and a one-action return to the manual simulator.
4. **Evaluate.** Replay real trades from pre-deal inputs. Measure actual return-player retrieval, overlap, plausible value ranges and constraint violations. Separate multi-party transactions and missing valuations. Treat synthetic alternatives as unlabeled.
5. **Extend after validation.** Add three-team packages and changes in projected wins or playoff odds only after the two-team accounting and team projections are independently reliable.

**Exit check.** Generated proposals balance player ownership and retained obligations, survive manual edits and clearly explain why no proposal qualifies. Avoid acceptance percentages without credible offer and rejection data.

## G · Discovery and sharing

- [x] Define stable player, team, comparison, search and trade URLs. Preserve old hash links. Round-trip selected season, role, weights and filters. Handle missing IDs, changed clubs and unavailable dates explicitly.
- [x] Pilot indexable team pages and a small player sample. Verify canonical URLs, metadata, sitemap, keyboard access and deployment size before scaling. Keep [the existing free host](docs/launch.md) until a separate domain decision.
- [x] Create accessible downloadable comparison cards with a date, sample, metric definitions, attribution and a link back. Make sharing explicit. Exclude private lists, browsing history and local identifiers.
- [x] December 17 · dev. Clean-browser comparison links reproduce the pair, historical date, club, weighted mix, custom metric and SVG destination in Chrome, Firefox and WebKit. Invalidate stale addresses on edit. Unavailable dates, IDs and invalid weights recover to a new comparison.
- [ ] Start with usability tests. If analytics are enabled later, measure aggregate briefing opens, evidence clicks, completed comparisons and failed loads. Do not infer individual retention from raw page views.

**Exit check.** Open a shared link in a clean browser and reproduce the intended public state. Confirm malformed links have safe fallbacks and private data never appears in the URL or preview.

## H · Portfolio and technical documentation

**December 16 · dev.** [Engineering walkthrough](docs/engineering.md) connects the demo, test fixtures and 259 winter buyer outcomes. Local Chrome passed 23 pages at five widths, 75 sorts and 30 club handoffs. Added a phone regression for Back visibility, Compare by keyboard, retained destination and second-player focus. Recheck screenshots and timings after release.

- [x] Keep a short demo path in the README. Start at a club change, inspect the trait evidence, compare alternatives, construct a trade and inspect historical accuracy.
- [x] Diagram collection, normalization, the local database, immutable archive, private experiments, static export and browser state. Include a data dictionary with units and effective dates.
- [x] Publish one reproducible case study with a motivating question, baseline, method, holdout, error analysis, negative result and next decision. Include a small synthetic example runnable without private data.
- [x] Maintain real screenshots, accessibility findings, before-and-after performance measurements, release notes and test commands. Describe individual contributions and limitations accurately.

**Exit check.** A recruiter can understand the product in a minute. An engineer can trace one score to its source and run a representative test from a clean checkout.

## I · International, amateur and minor-league coverage

**December 16 · dev.** [Roster audit](docs/coverage.md#international-roster-replay) preserved all 758 profiles and 13 pending free agents. Corrected two KBO destinations, kept signed players out of free agency and required evidence for shared names. Local Chrome verified both moves on the rebuilt base export. The full 23-page suite passed separately on the study-enabled development fixture. NPB review found 27 unmatched index names, one ambiguous name and nine other active domestic name overlaps. See the [identity evidence and seven-player replay](docs/international.md).

**December 16 · Phase I follow-up on dev.** The updated replay has 429 NPB and 334 KBO profiles. Five reviewed NPB links restored three alternate spellings, one ambiguous name and one domestic namesake. Wick retained his current affiliation and recovered his 2025 line. Twenty-four older records still lack active-index matches. Leave availability unverified. Verified alias search, same-season MLB comparisons and prior-year pitching. The hitter comparison passed layout checks at five widths. In four NPB starters carrying ranks forward lost to the midpoint on all three metrics. Keep descriptive comparisons. The follow-up below resolves the outstanding historical links.

**December 16 · Multi-year replay.** [Projection study](docs/transition-study.md) linked 98 distinct next-year MLB players across 2019–26. Of 57 qualifying players, 37 were available for development and 20 for later evaluation. Ridge reduced scaled error from 1.1177 to 1.0590, winning 9 of 20. The paired interval includes zero. KBO results were slightly worse than baseline. Keep the public comparison descriptive. All 24 older [NPB identities](docs/international.md) now have historical links. Only Kai and Minei had current reserve evidence. Verified both in local Chrome with 2025 lines, current clubs and no free-agent flag. Directory total 765.

- [x] **December 17 · dev.** [Domestic audit](docs/coverage.md#affiliate-and-season-coverage) found 201 populated affiliate feeds and no missing IDs among 7,778 parent-roster IDs. Seventy-five IDs had a different status or club after reconciliation. Roster filters separate percentiles, raw lines and no season line. Unmeasured profiles open to Stats or Bio & pay. Verified in Chrome at five widths.
- [x] **December 17 · dev.** [KBO evidence and cross-league comparisons](docs/international.md) matched 22 of 22 approved players to the tracker, including nine agreements and 13 pending. Verified both links, NPB→KBO and NPB→MLB selection, aliases and a 2025 pitching fallback in Chrome at five widths. Eligibility and signing evidence remain distinct.
- [ ] Reconcile NPB and KBO identities, transliterations, league-relative percentiles, eligibility and verified free-agent status. Display league and season beside every comparison.
- [ ] Pilot one underserved cohort at a time. Review source permissions, historical availability, update cadence, cost and missingness. Consider college and additional international leagues after validating the existing pipeline.
- [x] Pilot direct percentile carryover against a neutral benchmark for observed 2025–26 movers.
- [x] Test translations on players who moved between leagues. Keep direct percentile comparisons labeled until a translation model demonstrates out-of-sample value.

- [x] Freeze 2027 projections before outcomes. [Version 1](docs/transition-study.md#forward-check--2027) verified 718 profiles, including 387 NPB and 331 KBO. Tested overwrite prevention, checksum rejection, duplicate identity safeguards and zero-appearance accounting with synthetic records. Private archive only.
- [x] **December 17 · dev.** [Signing ledger and opportunity study](docs/arrival-study.md). Verified ten December 16 entries against MLB records, including three minor league deals. One overlap excluded. Rebuilt the checked forecast bundle twice with identical hashes. Of 51 evaluation signings, 18 never appeared. The full model reduced qualification Brier error from .2334 to .1680. Conditional role accuracy of 18/26 beat always guessing relief by one. Keep private. Daily capture requires release and the private archives.
- [x] **December 17 · dev.** [Private publisher handoff](docs/arrival-study.md#publisher-handoff) verified six frozen inputs and replayed December 14–16 twice per day. Ten earlier entries stayed pending until their December 16 review. Added a missing-input warning and conflict tests.
- [x] December 17. Verified six baseline files after installation on main and captured ten arrivals. No pending, removed or unresolved entries. December 18 automation wrote the expected ledger with no pending, missing or unresolved entries.
- [ ] Review later signings and corrections, audit missed arrivals, and score the reviewed March 24 ledger against final 2027 regular-season data. No 2027 results yet.

**Exit check.** New cohorts can be searched and filtered without duplicate players, false availability or misleading cross-league precision.

## How to use this plan

**At the start of a session** read this file, [AGENTS.md](AGENTS.md) and the linked guide for the next task. Check current branch, working tree and last merged PR. Verify the feature is still missing. Reuse existing code and document any changed assumptions.

**Before a release**

1. Develop in the separate dev checkout. Keep generated data, databases, credentials and deployment files out of Git. Use synthetic tests for CI and the smallest relevant local browser suite.
2. Run `python -B research/check.py` before pushing. For UI changes, follow [development instructions](docs/development.md) and run targeted Chrome checks against both preview and split-data builds. For model changes, compare identical cohorts and verify private capture isolation.
3. Record the tested scenario, before/after evidence, open risks and rollback. Use a dev-to-main PR and retain dev. Follow the [launch guide](docs/launch.md) for a public release. Keep the publishing checkout on main.
4. Update this file in the same PR. Mark only verified work complete, link the change and evidence, and replace the next-task line. Keep detailed experiment results in their own guides.

**Decisions to revisit when evidence is available**

| Decision | Working default | Evidence that would change it |
|---|---|---|
| First destination for visitors | Keep the market route and offer personal start as opt-in | Usability tests show a league summary improves discovery without slowing market access. |
| Public model change | Keep existing rankings and run challengers privately | A predeclared matched evaluation passes C3. |
| Accounts or cross-device sync | Device-local preferences | Demonstrated demand and a separately reviewed privacy, security and cost plan. |
| Paid feeds or custom domain | Free sources and existing Pages host | A specific coverage gap or launch requirement and explicit budget approval. |

### Progress log

| Date | Milestone | Evidence | Next |
|---|---|---|---|
| 2026-12-18 | Constrained market test | 390 px, 4× CPU slowdown and 10 Mbps down. All six ranking digests matched release 50. Median reload 6.61 s with zero data-script transfer. | Separate post-download costs in local tests. |
| 2026-12-18 | [Release #52](https://github.com/TeranUpchurch/BaseballTrends/pull/52) live | Production marker, private-path and archive checks passed. All six live digests matched release 50. Recovery, desktop, mobile and three club switches passed. | Verify the next actual wake and refresh. Profile the first custom club ranking. |
| 2026-12-18 | [Confirmed package review](docs/trades.md#confirmed-package-review) on dev | Daily marker, six private versions and ten signing entries verified. Two offer boards. All 118 packages lack an eligible prior board. No pending eligible agreement or scored deal. | Record verified dates for the first eligible moves and rerun the confirmed report. |
| 2026-12-18 | Local refresh timing on dev | Windows sleep spanned 07:00. Dispatch occurred at 11:09:29. Tested a 06:50 local wake definition, hold/release and dry run without registration. | Review the optional task and observe an actual overnight cycle. |
| 2026-12-18 | Release 51 merged at `96b1b6b` | Publisher fast-forwarded. Existing Codex automation unchanged. Registered the reviewed 06:50 wake-only task without unsupported Confirm parameter. Task Scheduler reported Ready. | Check actual wake, dispatch, capture and publication separately next morning. |
| 2026-12-18 | Lossless decimal packing | Browser decoder strictly reproduced all 16,004 fixture rows. Dec 18 local gzip estimate moved from 3,921,072 to 3,845,391 bytes including leader lookup. | Repeat on mobile hardware before attributing any additional timing gain. |
| 2026-12-18 | Mobile profiling | Dec 13 constrained local fixture spent 4,262 ms median fresh in scoring. Initial default leader experiment adds 2,209 gzip bytes. | All 24 paired digests matched. Three engines passed CSV and setting checks. Dec 18 candidate passed including 46 accessibility states. |
| 2026-12-18 | [Release #50](https://github.com/TeranUpchurch/BaseballTrends/pull/50) live | Chrome, Firefox and WebKit verified recovery and directory traversal on local and public builds. Live park history passed. Market digest matched release 49. Daily marker and signing and package archives verified. | Recheck the next scheduled publication and review new eligible outcomes. |
| 2026-12-18 | [Release #48](https://github.com/TeranUpchurch/BaseballTrends/pull/48) live | All seven commits deployed. Verified 37 directory pages, desktop and mobile, public headers and publisher timestamp. Automated job completed at 11:15 Pacific with 10 signing records, 7,829 trade profiles and 118 older packages. Two archived boards, no eligible deals yet. | Monitor refresh timing and prospective coverage. |
| 2026-12-18 | [Startup and keyboard recovery](docs/qa-december.md#december-18--startup-and-fallback-navigation) | Three engines passed paused downloads at 320 px, missing-script recovery and Tab order on 37 directory pages. A direct link uses its destination heading before data arrives. | Public checks passed in release 50. |
| 2026-12-18 | Ballpark history | Chrome, Firefox and WebKit restored Boston, direction and launch angle across Judge and Raleigh, Back, Forward and reload. | Verified live in release 50. |
| 2026-12-18 | [Paired replay](docs/refinement.md#paired-cpu-replay) | All 48 default market digests matched. Median paired savings 106 ms fresh and 86 ms reload at native speed, 358 and 447 ms with 4× CPU slowdown. | Reduce time to first useful content on slower devices. |
| 2026-12-18 | [Release #49](https://github.com/TeranUpchurch/BaseballTrends/pull/49) live | Public marker, all 19 data scripts, private captures and 37 directory pages verified. Live park checks and mobile Judge to Raleigh with the Dodgers, Stats and season ranking passed. | Continue collecting future outcomes. |
| 2026-12-18 | [Market startup](docs/refinement.md#percentile-lookup-experiment) | Indexed cohort reads. Same ordered results in two dated replays. Dec 13 local medians 1,746 to 1,270 ms fresh and 1,476 to 1,132 ms reload. | Paired desktop and 4× CPU runs complete. Validate on real mobile hardware. |
| 2026-12-18 | Player comparison continuity | Three engines verified switching hitters with a chosen club and Stats open, re-ranking, Follow #1, a pitcher role reset and Back. [Market timing](docs/refinement.md#december-18-market-timing) measured release 48. | Verified live at 390 px. See paired CPU timing. |
| 2026-12-18 | Ballpark and study preferences | Chrome, Firefox and WebKit verified HR and TB/100 switching, Boston held across Judge and Raleigh, filters, reload, Follow #1 and receiving-club handoff. | Verified live and extended to player profiles. |
| 2026-12-17 | Live release and archive activation | PRs #46 and #47. Publisher time, 37 public pages, six model captures, ten signing entries and one private offer board verified. | Verify the next automatic captures before grading outcomes. |
| 2026-12-17 | Dev quality and load time | New dashboard startup toggle, comparison edit safeguards, daily health verifier and deferred study data. Nine Chrome suites passed on the December 17 candidate. | Repeat release checks before deployment. |
| 2026-12-16 | C3 first matched capture · G directory | Verified 90 pairs on publisher revision 0a7795a. 37 script-free pages passed local checks at four widths. No live deployment. | Continue collecting outcomes and start H |
| 2026-12-16 | G · [explicit comparison and trade sharing](docs/using-baseball-trends.md#share-a-comparison-or-trade) | Clean Chrome contexts restored comparison scores, custom weights and retained pay. Invalid dates and settings failed safely. SVG parsed without scripts. Passed together with all 30 club handoffs on the split export. | Pilot static club and player pages |
| 2026-12-16 | F · private offer archive | Matched 7,782 player-role estimates and 270 position summaries on December 13. Four synthetic checks cover prior-only replay, missing boards, privacy, revision and salary inputs. | G explicit comparison sharing while awaiting future captures |
| 2026-12-16 | F · [two-team return builder](docs/trades.md#build-a-return) | Browser scenario, fan, exchange and lab checks passed. 145 historical packages, 206 covered directions. Weak return retrieval. | Archive reproducible package inputs before broadening |
| 2026-12-15 | E · [coverage and recovery](docs/coverage.md) | Tested Dec 13 and 15 snapshots, three unlabeled Rookie profiles, two simulated bad refreshes, one offline rollback. No live deployment. | Accumulate three comparable days and test mobile accessibility |
| 2026-12-15 | D · player and club overview | Profile, UI and flow checks passed. Five widths, 30 club handoffs, 75 sorts and 23 views. | Historical navigation and E coverage checks |
| 2026-12-15 | C3 · [trade reviews](research/trade_review.py) | Six synthetic checks cover calendar, source matching, missing legs, revision changes, multi-club clusters and review timing. No prospective trade results yet. | D player overview while prospective evidence accrues |
| 2026-12-15 | C3 · [registered private review](docs/prospective.md#c3-private-release-review) | Read-only publisher check, synthetic cutoff, missing coverage, integrity and decision tests. No eligible cases before enrollment. | Verify first paired capture and design separate deal-level gates |
| 2026-12-15 | C2 experiment 7 · [reported interest](docs/reported-interest.md) | 4 → 5 first choices, 12 top five unchanged. Sensitivity checks lost the gain. No usable July 1 links. | C3 private matched comparison under fixed criteria |
| 2026-12-15 | C2 experiment 6 · [grouped ranking methods](docs/ranking.md) | Trained years only. Blend vs openings gained five winter and two deadline trade picks, tied switches and lost one overall signing. Simpler rules won first choice. | Keep challengers offline and audit timestamped reports |
| 2026-12-15 | C2 experiment 5 · [prior affiliations and comparable players](docs/connections.md) | Former-club weighting lost nine switch picks. Directional deal history raised winter buyer hits from 18 to 25. Deadline overlap raised 21 to 27. | Validate exploratory gains on new trades and compare ranking methods |
| 2026-12-15 | C2 experiment 4 · [market competition](docs/market-competition.md) and [MiLB spray](docs/minor-spray.md) | First choices declined 29 to 24, top-five hits rose 116 to 125. Added a private daily needs breakdown and MLB, MiLB and Both chart controls. | Hold rankings fixed and test prior affiliations |
| 2026-12-15 | C2 experiment 3 · [payroll and term](docs/affordability.md) | 28 vs 29 departure picks with average room, 31 with spending habits. Updated 30 park outlines and added TB/100 sorting. | Keep experiments private and test remaining alternatives |
| 2026-12-15 | C2 experiment 2 · historical replay complete | [Rolling departures gained four first choices, trade results mixed](docs/playing-time.md) | Score live charts privately and test affordability |
| 2026-12-15 | B2 complete · C2 experiment 1 complete | [Stability and destination replay](docs/acquisition-preferences.md) | Audit dated depth charts and missing trade traits |
| 2026-12-15 | C1 complete · B2 started | [Trade replay and stability](docs/research-baseline.md) · [Version tracking](docs/prospective.md) | B2 evidence thresholds and C2 coverage |
| 2026-12-15 | B1 research cohort complete · C1 signing replay run | [Methods, coverage and evaluation](docs/research-baseline.md) | C1 trade replay and B2 stability tests |
| 2026-12-15 | A3 complete · exact destinations and return navigation | [Handoff checks](docs/observations.md#briefing-handoffs) · 30 clubs, both markets, retry and forecast replay | B1 and C1 · cohort and evaluation rules |
| 2026-12-15 | A2 complete · league and team highlights | [Browser checks](research/check_highlights.cjs), [priority tests](research/test_highlights.cjs) | A3 · exact destinations and return state |
| 2026-12-15 | A1 complete · comparison and late-report checks | [Two-date replay](docs/observations.md), [synthetic tests](research/test_observations.cjs) | A2 · first-screen summary |
| 2026-12-15 | Planning baseline | [QA](docs/qa-december.md), [daily forecast archive](docs/prospective.md), [latest private study](docs/preferences.md) | A1 · two-date fixture and comparison audit |
