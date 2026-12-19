# Product review · December 13, 2026

The first task is choosing a team, finding an available player and seeing the evidence behind his fit. Keep the general market neutral. Give returning fans a direct path from My team. Preserve player search, saved lists and specialist tools.

## First release

- The dashboard and free agent market use all measured metrics with the same role, club and overall system defaults. In the market, ranking choices remain editable.
- Open a fit category from either summary card. Category scores average gaps for the metrics in that category. The shortcuts compare categories with at least three measured metrics. The full score weights individual metrics, including those from smaller categories. A close match can describe a shared weakness.
- Compare a player and club in their original units or in percentiles. Nearest-player gaps average individual distances. Sorting gaps across unlike units still uses percentile distance.
- On small screens the role selector stays visible. Expand ranking and position filters to see the shortcut buttons. This follows the [progressive disclosure guidance](https://www.nngroup.com/articles/progressive-disclosure/) to keep frequent tasks available up front.
- As in [web.dev's loading guidance](https://web.dev/articles/reduce-javascript-payloads-with-code-splitting), keep heavy specialist work off the startup path. The Pages export includes eligibility indexes and loads the ballpark and pitcher projection studies on demand. The single-file local preview intentionally loads everything. The December 12 fixture moves 5.88 MB of uncompressed study data off the initial path before index overhead. This is not a network transfer or latency measurement.

## Next decisions and checks

1. **How quickly can fans see a useful result?** Measure cold and warm starts on a throttled mobile connection. The remaining player records dominate startup. Compare a compact representation against a small initial board followed by full hydration. Keep full precision and test score parity for every team, role and missing-data case. Avoid a separately refreshed leaderboard that could drift from interactive scores.
2. **What makes a fan return?** Test a browser-local changes feed against the current dashboard. Prefer new signings, changes to watched players and newly available fits. Keep all teams available without an account. Check with actual fans before making a personalized home the default.
3. **Which forecast deserves promotion?** Keep similarity, destination share and projected development separate. Preserve fixed, date-stamped forecasts before trades happen. Compare held-out winters and deadlines separately, including top one, top five and calibration, with uncertainty grouped by deal. Require evidence on future moves before promoting exploratory results.
4. **Can fewer menus serve the same tasks?** Compare the current grouped navigation against a task-first prototype using player search, trade simulation and team needs. Measure first click, completion and wrong turns. Do not remove an existing route without a working replacement.

Release references are the Git tags `baseline-2026-12-13` and `baseline-dev-2026-12-13`. These capture source code only. Use the [publishing guide](launch.md) for rollback and [development guide](development.md) for checks.

## Published measurements · December 13

Compared three new Chrome contexts per release and one reload each on the same machine and public market URL, at 390 × 844 with the same December 13 snapshot. The medians below are observations from a small sample, with no network throttling. A mobile viewport does not reproduce a phone's processor or connection.

| Measure | PR 26 | PR 27 |
| --- | ---: | ---: |
| Encoded startup data files | 8.49 MB | 4.05 MB |
| Initial resource transfer including scripts and styles, excluding HTML | 8.66 MB | 4.23 MB |
| First ranked row, new context | 4.26 s | 2.29 s |
| First ranked row, reload | 2.93 s | 1.46 s |

Sum Resource Timing encodedBodySize for data-prefixed files on the first navigation. Use transferSize separately for downloaded bytes. Observe body.ready and the first list row together before recording elapsed time. Opening specialist tools makes additional requests. Player and team names, profile search and default rankings remain available without forecast tables.

## December 17 specialist tables

The December 13 fixture now starts with 18 data scripts. The comparison uses the same public exporter, Python gzip level 6 per file and no app or stylesheet bytes. These sizes measure payload reduction locally. They do not estimate a CDN compression ratio or live elapsed time.

| Startup data | Before | After | Reduction |
|---|---:|---:|---:|
| Raw bytes | 16,822,499 | 15,954,773 | 5.2% |
| Gzip bytes | 4,177,632 | 3,923,023 | 6.1% |

Field positioning travels with MLB contact. Mechanics and deadline views fetch their own verified assets. The development page keeps the first available mechanics metric per eligible player for direct links. Club strategy and trade replay arrive with the model data. The archive remains unchanged. The complete local export grew by 14,535 bytes, mostly eligibility metadata. First use of a specialist tool can now require a network round trip.

Run `python -B research/qa_site.py --suite lab --browser chrome --browser firefox --browser webkit` with the local fixture. The runner prints the startup size. The lab suite rejects a corrupt mechanics response, retries, and checks projections, Boston park output, fielder positioning, mechanics filters, replay and trade links. Compare a future release with the same roster and device before claiming a speed improvement.

## December 18 market timing

With the local browser tools installed, run `node research/check_timing.cjs --live` for production or `python -B research/qa_site.py --suite timing` for a dated local fixture. Use Chrome at 1366 × 850 without network throttling. Three isolated contexts each open the market and reload it once. Time starts at navigation and ends two animation frames after the first laid-out result in the ready app. This approximates first results, not a paint measurement or a real-user percentile.

Production release 48, December 18 snapshot, three-run medians

| Visit | First results | Encoded data | Transferred data |
|---|---:|---:|---:|
| Fresh | 3,428 ms | 3,802,334 B | 3,808,034 B |
| Reload | 1,955 ms | 3,802,334 B | 0 B |

Resource Timing totals cover the 19 same-origin data scripts only, 16,119,694 decoded bytes. The reload reused cached responses. A zero transfer does not eliminate parsing, model setup or rendering. Other tests were running on the workstation. Repeat under controlled conditions before attributing differences to a change.

Release 49 on the same December 18 snapshot measured 2,099 ms fresh and 1,335 ms on reload. Fresh data transferred 3,808,546 bytes, reload transferred zero. A second run measured 1,916 and 1,253 ms. These releases changed interaction behavior and did not change the roster payload. Use the variation as a warning against treating one timing delta as a speed guarantee.

### Percentile lookup experiment

A Chrome CPU sample showed repeated rank lookups and club aggregation during the first market render. The dev build indexes role and level cohorts once per population, partitions performance by season, and resolves each stat reader once per club column. Physical measurements still pool years. Players copied for acquisitions reuse the underlying league distribution. A direct-count test checks ties, missing observations, source ranks and roster copies.

| Chrome loopback · Dec 13 fixture | Fresh median | Reload median | Ordered result digest |
|---|---:|---:|---|
| Released code | 1,746 ms | 1,476 ms | `c76b201e00f25c8e599d` |
| Indexed | 1,270 ms | 1,132 ms | `c76b201e00f25c8e599d` |

All six loads per build matched. On December 18 data, the live release and local candidate also matched across six loads each (`dc9abcc230ac79c59a71`). The digest covers player keys, chosen clubs, unrounded scores, column keys, averages, gaps and counts for the default board. The runner calculates it after the timing mark. Cross-date comparisons require separate baselines. The loopback server uses uncompressed bodies and may report zero decoded bytes on a conditional reload. Keep production and loopback times separate.

Before making a performance claim, alternate the two builds over more runs on the same hardware and check slower devices. Neither payload nor prediction weights changed.

### Paired CPU replay

Compare a trusted commit's `metrics.js` and `wide.js` with the working checkout using one disposable export. Other files are identical. Use the local December 13 fixture. Each pair uses independent contexts, alternating which code runs first. The runner checks the ordered result digest across all 24 visits per setting. Positive savings mean less waiting for the candidate.

```powershell
python -B research/qa_site.py --suite timing --rank-baseline f87b423
$env:BT_CPU_RATE = "4"
python -B research/qa_site.py --suite timing --rank-baseline f87b423
Remove-Item Env:BT_CPU_RATE
```

| Chrome CPU | Visit | Baseline median ms | Indexed median ms | Median paired saving ms | Faster pairs |
|---|---|---:|---:|---:|---:|
| Native | Fresh | 1,447 | 1,344.5 | 106 | 5/6 |
| Native | Reload | 1,274.5 | 1,179.5 | 86 | 5/6 |
| 4× slowdown | Fresh | 6,907 | 6,527.5 | 358 | 6/6 |
| 4× slowdown | Reload | 6,347.5 | 5,846 | 447 | 6/6 |

Use the paired results in preference to the sequential pilot. Medians of differences can differ from differences of medians. All 48 loads produced `c76b201e00f25c8e599d`. CPU slowdown approximates a constrained processor in desktop Chrome. It does not measure mobile hardware or network latency. The 6.5 second simulated first result still warrants work.

### Constrained market replay

Run `node research/check_timing.cjs --live --constrained` with the optional local Chrome tools. This is a read-only simulation at 390 × 844, 4× CPU slowdown, 10 Mbps down, 2 Mbps up and 100 ms latency. Use the live host for its actual compressed responses. No test code ships to visitors.

| December 18 release 50 | Last data response | First results | Data transfer |
|---|---:|---:|---:|
| Fresh | 3,795 ms | 9,869 ms | 3,808,223 B |
| Reload | 326 ms | 6,606 ms | 0 B |

Medians of three independent contexts. All six rankings matched the existing `dc9abcc230ac79c59a71` reference. Last response is the maximum Resource Timing response end among the 19 startup data scripts. It excludes supplemental files and does not say when the browser finished parsing. The interval after download also includes other scripts, layout and scheduling. Do not attribute all of it to scoring.

Next, instrument data unpacking, percentile lookup, board scoring and first render separately in the disposable test runner. Compare on the same snapshot with the same CPU settings. Require ordered score and gap parity, no premature partial results and a working Retry before adopting a different startup path. Check a physical phone separately.
