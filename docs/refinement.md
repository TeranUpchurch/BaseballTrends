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

### Mobile startup and default market leaders

**Status** · Shipped in release 52, December 18. This change speeds up the free-agent market's default board. A user opening a custom team or another tool still gets live calculations.

The local profiling runner instruments a disposable Pages export. It serves gzip-compressed data scripts with cache headers and adds performance marks around data unpacking, route setup, controls, scoring, rendering and the two-frame layout estimate. The measurement ends before checks expand every row. The December 13 fixture took a median 4,262 ms to score on a fresh simulated mobile visit, versus 808 ms for unpacking. A slower connection still has to transfer the player data.

**Approach** · The exporter runs the browser's metric readers, cohort logic and WideFit code in Node. It computes the winning club once per eligible available MLB player from the same snapshot used to render the site. It stores only the player array offset, club ID and full-precision score. There is no separate published list to refresh. The browser still sorts and filters the complete player pool and expands a player's actual comparisons on demand, including for CSV. A different scope, club, weight, roster date, acquisition basis or previous-club preference uses the existing browser calculation. Files without leaders use that path too.

Tradeoff: the Pages build now invokes Node for up to 90 seconds to generate scores and fails on invalid output. Review in the usual disposable rehearsal before publication. No change to private model forecasts. The December 13 sample adds 2,209 gzip bytes and the December 18 candidate adds 2,160. All scripts must still finish successfully before results appear.

| December 13 local Chrome | Recompute | Use exported leaders | Median paired saving | Faster pairs |
|---|---:|---:|---:|---:|
| Fresh | 10,083 ms | 6,079 ms | 3,921.5 ms | 6/6 |
| Reload | 6,221 ms | 2,168.5 ms | 3,929 ms | 5/6 |

The comparison alternates order and uses identical data bytes on both sides, disabling only the leader lookup in the baseline. It isolates browser work and does not estimate the transfer cost of the additional 2 KB. All 24 ordered digests matched `c76b201e00f25c8e599d`. Simulated 390 × 844 viewport, 4× CPU slowdown, 10 Mbps down, 2 Mbps up and 100 ms latency. Local desktop results and earlier public timings are separate experiments.

```powershell
$env:BT_LOCAL_PROFILE = '1'
try {
    python -B research/qa_site.py --suite timing --rank-baseline uncached
} finally {
    Remove-Item Env:BT_LOCAL_PROFILE
}
python -B research/qa_site.py --suite leaders --browser chrome --browser firefox --browser webkit
```

The three engines reproduced all 155 leaders, comparison gaps, peer counts, IDs and CSV bytes, then tested changes to team, scope, acquisition basis and weights. The December 18 candidate had 152 leaders and matched the public digest `dc9abcc230ac79c59a71` across six Chrome loads. It passed startup recovery, dashboard, 75 sort combinations and 46 desktop/mobile accessibility states. These runs do not cover physical phones or assistive technology.

### Lossless decimal packing

The December 13 domestic player chunks occupied 3,308,702 gzip bytes before the encoding experiment. Compressing individual packed columns separately identified FanGraphs fields (1,176,690 bytes) and tracking (1,035,568) as the largest contributors. These estimates omit shared compression and should not be summed. Both are used for comparisons and search.

The existing packer represents a numeric column as integers with a shared decimal scale only if every value round-trips exactly. Adding the missing powers of ten lets common tenths and finer decimals use shorter integers. The existing decoder requires no change. A full local strict comparison through the browser decoder reproduced 10,135 domestic rows, 758 international rows and 5,111 transactions from the December 13 fixture. Compressed player and transaction chunks decreased by 78,122 bytes. Unit tests cover the new scales and values that must remain unscaled.

| December 18 local export | Decoded data scripts | Local gzip estimate |
|---|---:|---:|
| Before startup changes | 16,119,694 | 3,921,072 |
| With leader lookup | 16,123,962 | 3,923,232 |
| With lookup and shorter exact integers | 15,430,379 | 3,845,391 |

The paired mobile study above isolated the leader lookup before this encoding change. No additional speed gain is inferred from bytes alone. Next, measure on physical hardware with a constrained connection and check first interaction after changing club or basis. Preserve full precision, atomic startup, working deep links and cold CSV export. The original calculation remains available by omitting `marketLeaders` from the export.

### Release 52 public timing

Same December 18 data, same public host and constrained Chrome settings described above. Three fresh contexts with one reload each, using `node research/check_timing.cjs --live --constrained`. The earlier and later samples were taken at different times. Use the paired local experiment to isolate browser scoring cost.

| Median | Release 50 | Release 52 |
|---|---:|---:|
| Fresh results | 9,869 ms | 5,907 ms |
| Reload results | 6,606 ms | 2,458 ms |
| Fresh data transfer | 3,808,223 B | 3,738,011 B |
| Last fresh data response | 3,795 ms | 3,729 ms |

All six release 52 loads reproduced `dc9abcc230ac79c59a71` and 152 market leaders. Retry after blocking one data script, navigation, palette and scrolling passed. No hardware-specific claim follows from a desktop simulation.

In separate fresh contexts at 390 × 844 and 4× CPU slowdown, time from the target selector change through two animation frames was 1,638 ms for Boston, 1,600 ms for Milwaukee and 1,755 ms for the Dodgers. Returning to all clubs took 167, 141 and 164 ms respectively. Each case returned all 152 players without horizontal overflow. Next compare the cost of a compact per-club score index with on-demand calculation. Require faster selection without a material regression to the initial market or changes to custom profile calculations.

A read-only sizing experiment on the December 18 publisher snapshot reused WideFit with the latest organization membership and all metrics. For each of 152 eligible players, compare the highest full-precision score across the 30 clubs with the default winner. Every maximum agreed. Standalone Node gzip of JSON containing club order and the 152 rows of player offsets and 30 scores was 38,578 bytes (82,409 raw). The winners-only array measured 1,867 gzip bytes by the same method. These are isolated data sizes, not network timings. No matrix was shipped. Prototype a content-addressed optional download only on first club selection and benchmark against local scoring, including offline recovery and stale-request races.

## On-demand club rankings

The daily export uses the same WideFit scorer for the default best club and every individual club. Only the small leader list and the asset reference ship at startup. Selecting a market club requests one hash-checked file shared by subsequent selections. A newer selection supersedes a pending one. Missing, corrupt or slow responses fall back to direct scoring after at most 850 ms of network wait under normal foreground conditions.

Only eligible MLB free agents on the current unweighted full-system profile use the shortcut. Other players and custom comparisons still use direct scoring. Expanded reports and CSVs calculate full underlying evidence on demand. No private forecasts enter the index.

Run research/qa_site.py with --suite clubfits for exact comparisons and failure injection, --suite leaders for downloadable CSV checks and --suite clubtime for paired Chrome timing. On the December 13 fixture, Chrome, Firefox and WebKit each matched 4,650 rows across 30 clubs, including gaps and peer counts. No index request preceded club selection.

### December 18 candidate

A 39,133-byte gzip transfer (82,420 raw bytes) covers 152 players and 30 clubs. Six alternating direct/indexed pairs in fresh 390 x 844 Chrome contexts used 4x CPU slowdown, 100 ms latency and 10/2 Mbps after the neutral market loaded. Measured from the change event through two animation frames after rendering. First club median fell from 1,722 to 354 ms (79%), second from 498 to 170 ms (66%). All 12 selections improved with identical player order and scores. These are local simulated interaction measurements, separate from startup and real device timings. The neutral and Boston CSV downloads each matched direct scoring byte for byte.

### Release 53 public checks

On December 18 the public export matched c4a5d83. The public club file passed checksum and dimension checks. The public timestamp matched the archive, with six private model versions, 90 free-agent forecasts, 662 trade forecasts, 7,829 offer profiles and 10 verified arrivals. Security headers and private-path denials passed.

Three fresh 390 x 844 Chrome sessions at 4x CPU slowdown on the actual network started on the neutral market. No club file was requested before selection. First selection took 425 ms (Boston), 276 ms (Milwaukee) and 329 ms (Los Angeles Dodgers). Switching to Seattle took 357, 389 and 352 ms. Clearing took 154, 144 and 148 ms. Each session fetched the file once, used all 152 indexed rows, and showed no overflow or page exceptions. This small smoke sample uses different network conditions and clubs from the paired candidate benchmark.

## Combined market and mobile startup

December 18 candidate using the release 53 snapshot. Default rankings now include every eligible domestic free agent. Separate content-addressed MLB and other domestic files (39,133 and 105,917 gzip bytes) load concurrently for the combined market. Only the requested league loads for single-market searches. No scores download on the neutral board beyond the small leader summaries. Failed segments fall back independently to direct calculation. International players and custom settings still score locally.

- 609 domestic free agents, 568 indexed (152 MLB plus 416 others). Keep all rows, including missing scores. All 18,270 team/player rows matched direct calculation in Chrome, Firefox and WebKit. Combined Boston CSV matched byte for byte. Chrome also confirmed identical mixed-market leaders with no club selected. The team page test now waits for the results panel to leave its busy state before validating each level.
- Six alternating Chrome pairs after selecting MLB + MiLB on the neutral board. First club median 1,835.5 to 464.5 ms, second 658.5 to 176 ms. Each of 12 changes improved. This isolates the club index with the same leader list in both arms.
- Local startup medians from three fresh contexts and reloads per build (390 x 844, CPU 4x, 10/2 Mbps, 100 ms latency). Release 53 baseline 6,208 / 2,116 ms. Experimental smaller data files with JSON parsing 6,154 / 2,095 ms but 95,835 extra compressed bytes. Reverted. Indexed loops and postponing the offscreen mobile report reached 5,480 / 1,994 ms, with the same ranking digest dc9abcc230ac79c59a71. Mobile report construction moves to scrolling near the report, focus, selection or a wider layout. Measure list readiness separately from opening the first profile. These are small simulated samples.
- Startup data increased from 3,845,421 to 3,851,171 gzip bytes. Last data response at 4,154 ms still dominates. Next evaluate lossless compression and report interaction cost on a device before revisiting the data architecture.

Reproduce with the publisher candidate and QA approvals using research/qa_site.py. Run --suite clubtime for combined switches or set BT_LOCAL_PROFILE=1 only for --suite timing. Run --suite startup --suite leaders --suite clubfits separately without profiling.

### Release 54 public checks

December 18, merge 92318d1. Three fresh 390 x 844 Chrome sessions with CPU slowdown selected MLB + MiLB, switched teams, then cleared the team. Each displayed 609 players, 568 scored, and two successful index fetches with none before selection. Separate constrained live timing runs reached list readiness in 5,286 / 5,378 / 5,421 ms. Median reload 2,135 ms. The median final startup data response was 3,740 ms with 3,737,469 compressed bytes. Ranking digest unchanged. These simulations do not measure real handset interactions.

Immediately after release the forced revalidation saw current HTML while an ordinary check reported just the MLB file. Repeating the ordinary check verified both files, the security headers and private path denials. The follow-up publisher check retries when ordinary HTML or either generated market file differs from the candidate. This samples a single connection and cannot guarantee propagation to every edge location.

A read-only run matched the complete candidate HTML and both club files against production. Live Chrome checks passed 75 sort combinations, 30 destinations and 23 pages at five widths, plus startup fault recovery and report opening by scroll, focus, selection and resize. The follow-up only affects publication verification and requires no asset upload.

## Mobile market peer data

The December 18 export keeps all free agents intact. For other domestic players it separates four already reviewed fields (FanGraphs, tracking, custom ranks and Statcast splits) into five content-addressed JSON files. Phones up to 850 CSS pixels opening the neutral market or a team market can browse with exported scores. Existing rankings still come from WideFit. The first report, CSV, custom calculation or other section loads the comparison records. Desktop and other entry routes request those files alongside the roster. Only complete validated data can update the player objects. Retry reuses successful files.

| December 18 local Chrome | Release 54 | Split export |
| --- | ---: | ---: |
| Startup data, gzip bytes | 3,851,171 | 1,694,475 |
| Startup data scripts | 19 | 17 |
| First market list | 5,480 ms | 3,707 ms |
| Reloaded list | 1,994 ms | 1,636 ms |
| Last startup data response | 4,154 ms | 2,419 ms |

Three fresh contexts and reloads per build, same snapshot and timing harness, 390 x 844, CPU 4x, 10/2 Mbps and 100 ms latency. Results are separate runs, not a paired trial. The ordered score and evidence digest remained dc9abcc230ac79c59a71. The 2,187,219 gzip bytes of deferred data took a median 2,429 ms cold or 674 ms cached to load and apply after list readiness. This excludes report rendering. Full usage transfers slightly more bytes than before. Next test fetching only the subject role if all comparison cohorts and similarity calculations remain exact.

Run the existing constrained timing command, then --suite peers --suite startup --suite clubfits --suite leaders without profiling. Test a corrupted response, retry, rapid selection changes, profile opening by focus and scroll, and team rankings before and after loading peers. The export unit test also checks late-batch failure and missing fields.

### Release 56 public checks

Merge bc75f12, December 18 snapshot. Publisher matched both HTML responses, both ranking files and the refresh marker. Live Chrome simulation on the same settings as release 54, three fresh contexts plus reloads.

| Market | Release 54 | Release 56 |
| --- | ---: | ---: |
| Median compressed startup data | 3,737,469 bytes | 1,649,198 bytes |
| Cold list | 5,378 ms | 3,334 ms |
| Reload | 2,135 ms | 1,695 ms |
| Last startup data response | 3,740 ms | 2,037 ms |

Running research/check_timing.cjs --live --constrained separately measured five peer files at 2,111,537 bytes median, 2,499 ms cold and 769 ms cached to load and apply. In three additional fresh contexts click the second row, wait for the correct name, populated report tabs and two animation frames, then click the fourth row. The three first clicks took 2,973 / 1,425 / 1,618 ms and the subsequent clicks took 86 / 73 / 93 ms. Each session fetched five files once. These are distinct experiments and should not be added. The change favors browsing. A full comparison still transfers about 3.76 MB of data in total.

Chrome, Firefox and WebKit matched all 18,270 mixed-market rows before and after loading peers and against direct scoring. A corrupt response left peer records untouched. Retrying fetched only the failed file. Public checks covered 75 sorts, 30 teams, 23 views at five widths, blocked-file recovery and report access by selection, scroll, focus and resize.

#### Next experiment

An isolated sizing pass on the December 18 local preview retained player offsets and ran split_metrics with gzip level 6. All peer fields together took 2,173,869 bytes. Hitter-only took 740,223, starter-only 606,402 and reliever-only 806,590. This preview experiment is distinct from the published export. The percentile cohorts and WideFit similarity filter by role, making this worth testing. Compare single-role reports against fully loaded profiles for metric ranks, order, raw values, gaps, counts, contributors and similar players. Test two-way players, changing selections before a response, navigation to all-role views, retries and full CSV. Keep a full-data path wherever the dependencies cross roles.

## Role-specific player reports

December 19 development using the completed December 18 snapshot. On mobile the market, player lookup and unambiguous player links can load only the selected role. The visible name, basic stats, fit and shortlist control use the selected market row while waiting. The old report is cleared immediately. Unrelated results cannot replace a newer selection. Organization pages, mixed exports and custom calculations still load all remaining roles.

Each pack carries original player offsets and a hash-bound URL. Before applying a batch, validate the role, index, field list, duplicate entries and absence of free agents. Keep player object references stable. Share in-flight downloads across requests and retry only failed files. A full load ignores roles already applied while it was waiting.

| Role | All roles, first | One role, first | One role gzip | Repeat all / one |
| --- | ---: | ---: | ---: | ---: |
| Hitter | 2,798 ms | 1,375 ms | 753,804 B | 83 / 96 ms |
| Starter | 2,899 ms | 1,343 ms | 606,402 B | 74 / 102 ms |
| Reliever | 2,944 ms | 1,619 ms | 806,590 B | 154 / 179 ms |

Six alternating pairs for each role with the same files, fresh 390 x 844 Chrome sessions, CPU 4x, 10/2 Mbps and 100 ms latency. The control loads all four packs (2,166,796 bytes with gzip). Start at the already loaded market with all rows shown and stop two animation frames after the correct tabs appear. The role path won 18 of 18 first clicks. Second clicks were 13 to 28 ms slower at the median. This test predates the immediate preview and deep-link shortcut. These local measurements do not establish handset performance or a public speed guarantee.

Use research/qa_site.py --suite reporttime for timing and --suite roles for isolated full versus partial comparisons. The latter matched 250 hitters, 80 starters and 279 relievers for the ordered similarity results, metric values, percentiles, fit scores, contributors and gaps. It compared visible tab content for one example per role. Use --suite peers --suite profileload --suite leaders for recovery, quick selection, profile navigation and CSV. Selectors and failure injection stay outside the live app.

For three runs of the role-only click path use BT_REPORT_SMOKE=1 with --suite reporttime locally or run `node research/check_reporttime.cjs --live` after release. The live option never applies the forced full-batch control. It waits until the initial MLB list is available, includes all rows, and applies throttling before the first click. Preview measures two animation frames after click and verifies the actual name, fit and quick stats. The complete measurement waits for the selected report tabs. Repeated clicks target a different player with the same role.

## December 19 public reports

Release 59, December 19 data. Chrome at 390 × 844, 4× CPU slowdown, 100 ms latency, 10 Mbps down and 2 Mbps up. Three independent runs per role. From a ready list, click a player, confirm the summary in two animation frames, then wait for the complete report. Select another player of that role for the repeat measurement. Times below are medians in milliseconds. Bytes count only the requested comparison files.

| Role | Summary | Complete | Repeat | Encoded bytes | Files |
| --- | ---: | ---: | ---: | ---: | ---: |
| Hitter | 126 | 1,408 | 96 | 752,821 | 2 |
| Starter | 89 | 1,400 | 104 | 588,886 | 1 |
| Reliever | 95 | 1,641 | 179 | 774,043 | 1 |

The slowest summary took 765 ms. These small samples describe a simulation, not a phone or a percentile guarantee. A separate three-context constrained startup check measured 1,644,364 encoded bytes (1,649,464 transfer), 3,221 ms cold list readiness and 1,599 ms on reload with zero startup data transfer. Fetching all roles together later took about 2.12 MB. The role split saves 63–72% of that follow-up payload for the first report. Startup itself was already deferred in release 56.

## On-demand report panels

Stats and Bio & pay now build once per selected report when first opened. Returning to them preserves search and expansion state. The initial Fit still needs the selected role's full evidence. The trade simulator test now waits for the visible team picker before examining valuation inputs. A completed document load could precede the comparison files.

For a loopback replay, set BT_PANEL_REFERENCE to ea914f2 and run research/qa_site.py with the completed publisher candidate and --suite panels --suite reporttouch. Omit the reference to test panel reuse without loading an earlier explorer. On December 19 all 601 domestic free agents (245 hitters, 80 starters, 276 relievers) matched the released markup for Fit, Stats and Bio & pay in Chrome, Firefox and WebKit. Emulated touch exercised all three roles at five sizes in each engine with standard and reduced motion, including focus return. The synchronous selection median in one full-list pass changed from 28.7 to 25.4 ms in Chrome, 6 to 6 ms in Firefox and 10 to 9 ms in WebKit. This excludes network time and paint. Scrolling took most CPU samples in a separate scripted Chrome trace. Keep focus and scrolling intact.

The six-pair local test per role repeated with December 19 data. The variable is loading one role versus all roles, with both paths using on-demand panels. Every first report was faster with one role. Succeeding taps on a different player of the same role were 13 to 38.5 ms slower at the median. One hitter preview took 774 ms. Investigate repeat reliever rendering and the first preview on an actual handset before drawing conclusions about tail latency.

| Role | All roles first ms | One role first ms | All repeat ms | One repeat ms |
| --- | ---: | ---: | ---: | ---: |
| Hitter | 2,791.5 | 1,341.5 | 78 | 97.5 |
| Starter | 2,870 | 1,331 | 76 | 89 |
| Reliever | 2,900.5 | 1,571 | 141.5 | 180 |

## Release 60 and cold launch checks

Published 44ad4f7 on the same December 19 snapshot. The expanded checks passed for all 17 startup and four comparison files. Live constrained startup measured 1,644,685 encoded bytes, 3,232 ms fresh and 1,681 ms on reload. The three-run live report check measured these medians in ms.

| Role | Preview | Complete | Repeat |
| --- | ---: | ---: | ---: |
| Hitter | 90 | 1,437 | 103 |
| Starter | 87 | 1,349 | 85 |
| Reliever | 89 | 1,624 | 178 |

Exploratory loopback runs used 2 Mbps down, 180 ms latency and 6× CPU slowdown. Six alternating pairs per role gave median first completions of 4.25, 3.77 and 4.80 seconds respectively versus 10.36, 10.54 and 10.63 seconds with every role. Hitters used the default list. Pitchers used all rows because the default list lacked two starters.

To isolate the slow preview, repeat the role-only timing trial twice in separate contexts per fresh Chrome process with all rows. Across six launches per role the first trial took 646–837 ms to show the summary and the second 129–203 ms. Repeating with a 1.5 second pause before input gave first previews of 110–160 ms. Moving throttling before navigation, using gzip for startup and comparison data, and removing that pause gave 159–646 ms in 18 fresh launches. These are ranges across exploratory tests. Browser startup and the timing of input affect this measurement. No deliberate delay was added to the site. Confirm cold performance on hardware.

## Mobile selection and repeat reports

An early name update could finish while the browser was still scrolling through hundreds of rows. On a 390 × 844 viewport one jump finished with the name 355 pixels above the screen. In WebKit a tap on a starter hit the next row after new row heights replaced estimates. A separate issue appeared near the end of the default list. The previous 600 px preload margin fetched hitter data as a reader approached a pitcher.

The list now jumps directly below the measured header and returns focus to the selected result. Lists of up to 1,000 rows keep their actual heights. Longer lists still render offscreen rows on demand. A short-lived resize observer follows the initial correction until another input or 1.2 seconds. Clicks and focus initiate immediate reports. Passive scrolling waits for at least a quarter of the report to be visible.

The export reuses the interactive category breakdown for a free agent's leading club. Show the strongest and weakest groups only when both have three or more measured metrics and different displayed scores. A filtered club never inherits another club's labels. This cost 4,977 additional gzip bytes on December 19 and matched all 545 qualifying rows. While someone reads, browsers with idle callbacks can prepare existing measurements for at most two upcoming players of the same role on the same page. This work makes no network requests. It stops on navigation, a new selection, a hidden document or the bounded work budget. The scoring cache now distinguishes separate measured lines with the same player ID.

### Reproduce the switch test

Use the development checkout, local browser dependencies and an approved publisher candidate per the QA guide. The harness serves the current snapshot on loopback and substitutes only the previous explorer, scorer and styles in the reference. It never sends data to the reference commit. Run one timing suite at a time.

```powershell
$env:BT_PANEL_REFERENCE = "44ad4f7"
$env:BT_SWITCH_ROUNDS = "8"
$env:BT_READ_MS = "1200"
$env:BT_FIRST_PAGE = "1"
$env:BT_SLOW = "0"
python -B research/qa_site.py --candidate D:/BaseballTrends --browser chrome --suite switchtime
```

Set BT_FIRST_PAGE to 0 to expand to All after the first selection and test ten other players per role. The default ten rows had six hitters, one starter and three relievers. Only hitters and relievers have repeated default-page measurements. BT_SLOW selects 6× CPU, 2 Mbps down and 180 ms latency instead of 4× CPU, 10 Mbps down and 100 ms. Each trial launches a new Chrome process with throttling before navigation. Trials alternate control order per role and check player identity and score. A separate reporttouch suite uses emulated touch events across five viewport sizes, both motion preferences, both domestic markets and organization targets.

Preview time starts with a programmatic row click and requires two frames plus a hit test at the correct name. Visibility failures count at the 1.8 s cutoff. Complete additionally requires report tabs. Repeat measures name visibility on another player of the same role after 1.2 s reading time. These medians exclude startup and the time to reach the row. They are simulated interactions on a fixed roster, not a sample of real user traffic. Release 60 could start downloading the default hitter before a click, so it had a head start for hitters and wasted two requests for a pitcher. Keep the full-report tradeoff visible.

### Switching results on December 19

Release 60 → candidate, median milliseconds. The first player is always selected on the default ten. The board size indicates where subsequent selections occurred. The two runs at 10 Mbps are independent samples.

| Network · repeat board | Role | First visible | Full report | Repeat visible | Repeat p90 |
| --- | --- | ---: | ---: | ---: | ---: |
| 10 Mbps · 10 | Hitter | 388 → 74 | 845 → 1,232 | 160 → 67 | 455 → 306 |
| 10 Mbps · 10 | Reliever | 374 → 92 | 1,707 → 1,434 | 114 → 77 | 144 → 116 |
| 10 Mbps · All | Hitter | 383 → 78 | 834 → 1,236 | 1,053 → 75 | 1,365 → 131 |
| 10 Mbps · All | Starter | 369 → 98 | 1,442 → 1,152 | 1,002 → 71 | 1,076 → 94 |
| 10 Mbps · All | Reliever | 370 → 104 | 1,707 → 1,437 | 1,027 → 69 | 1,071 → 108 |
| 2 Mbps · 10 | Hitter | 410 → 128 | 3,711 → 4,095 | 220 → 110 | 728 → 629 |
| 2 Mbps · 10 | Reliever | 406 → 446 | 7,333 → 4,694 | 192 → 190 | 251 → 239 |
| 2 Mbps · All | Hitter | 403 → 144 | 3,695 → 4,129 | 1,143 → 143 | 1,628 → 236 |
| 2 Mbps · All | Starter | 404 → 428 | 6,022 → 3,558 | 1,073 → 125 | 1,187 → 170 |
| 2 Mbps · All | Reliever | 398 → 142 | 7,232 → 4,652 | 1,111 → 123 | 1,190 → 206 |

The default board used eight paired launches per role at 10 Mbps (40 hitter and 16 reliever repeats per version) and ten at 2 Mbps (50 and 20). The slow default reliever preview took 40 ms longer, with little change in repeat medians. All used 12 pairs per role at 10 Mbps and seven pairs at 2 Mbps, with ten repeat selections each. Across the two All runs, 31 control observations reached the visibility cutoff and none did on the candidate. A late control request still in flight at the end of a trial may be absent from resource timing. Treat percentiles on small samples as descriptive.

The long-list gains primarily reflect getting the correct player into view without animating through the whole list. Median synchronous reliever selection on All fell from 67 to 45 ms at 10 Mbps. The slower network's starter preview regressed by 24 ms even though the tabs arrived much sooner. The old default hitter prefetch traded worse pitcher downloads for earlier hitter tabs. A future test should aim to reduce first-role work while preserving the zero unrelated requests check. Confirm on real hardware before making a handset speed claim.

### Release 61 public checks

Release ecd9b61 used the verified December 19 snapshot. Anonymous checks verified 17 startup assets, four comparison assets, both team indexes, security headers and the public marker. Three fresh simulated Chrome sessions measured median startup at 3,456 ms with 1,649,744 encoded bytes. Cached data transfer was zero and reload took 1,777 ms. The role-only public check measured first completions of 1,371 / 1,363 / 1,641 ms and repeats of 88 / 91 / 150 ms for hitters, starters and relievers. This test clicks directly after list setup and waits for the tabs. Use the separate paired benchmark above to assess actual name visibility.

### Next experiment · first dense hitter cohort

The largest remaining repeat delay in the slow default-board replay occurred on the first detailed 2026 hitter after three much sparser 2025 profiles. In a diagnostic run, 447 rank reads took 464 ms out of a 629 ms synchronous selection. This is a trace with instrumentation overhead. A disposable 500 ms idle budget with up to 120 slices did not consistently outperform the 100 ms budget and 30 slices. Keep the original budget.

A second disposable experiment replaced map/filter/Float64Array.from with a single typed buffer and a sorted subarray. Six paired launches at 2 Mbps with 1.2 s between selections gave 30 hitter repeats per version. Median / p90 changed from 127 / 647 to 106 / 579 ms. The prototype kept unused backing storage on sparse columns. Dev trims the allocation before caching. These measurements do not establish the performance of the trimmed version. Compare against ecd9b61, including metrics.js in reference substitutions. Chrome, Firefox and WebKit each matched 601 domestic panel digests, 545 qualifying highlight pairs and 18,030 club scores. Verify memory and paired timings before release.

### Full hitter reports and percentile memory

On December 19 the first hitters on the mobile free agent board had no FanGraphs measurements. Their comparisons still fetched a FanGraphs table covering other hitters. The complete profile enumerates the selected player's finite metric keys. Every club, gap and similarity calculation for those keys can run with the remaining peer data. This is a property of the selected report, independent of the player's season or name.

The exporter keeps all free agent fields at startup. For non-free hitters, it separates FanGraphs measurements into a hash-verified file inside the normal hitter manifest. The default market can omit that file when the selected hitter has no such keys. A direct profile, changed scoring method, head-to-head comparison or CSV still requests all required evidence. An idle callback may prepare the table if one of the next two hitters needs it and the browser does not signal data saver. The user can always request it directly. A background failure leaves the current report intact.

Requests share promises by filename. A response is applied only once, with every row validated before mutation. Disjoint fields may update the same player. Repeated fields fail without applying a partial batch. Loading the FanGraphs table invalidates acquisition groups that contain shallow copies. A failed click can be retried and a stale callback cannot replace the current selection. Compare waits for the data before changing ranking controls or focusing the second player.

#### Percentile experiment

The December 19 publisher snapshot produced the same ordered SHA-256 digest for 727,529 percentile results against release 61. The 1,706 sorted columns retained 3,781,704 bytes in both cases with zero unused capacity. Sampling Node heap plus array buffers at every sixteenth column gave the following median growth over the post-parse baseline in three fresh process pairs.

| Builder | Reference | Candidate |
| --- | ---: | ---: |
| Single pass with iterator | 36.74 MB | 38.92 MB |
| Single pass with indexed loop | 36.84 MB | 38.11 MB |
| Shared work buffer | 36.93 MB | 38.19 MB |

The shared buffer also retained 7,728 additional bytes. Keep the indexed loop. The sampled high water mark depends on garbage collection and excludes allocations between samples. This is a Node diagnostic, not a browser memory guarantee.

Six alternating pairs on a 10 Mbps link compared the original trimmed iterator on dev with ecd9b61. Median first completions in milliseconds were 1,214 to 1,216 for hitters, 1,239 to 1,131 for starters and 1,445 to 1,439 for relievers. Other local QA overlapped some of these runs. Four pairs at 2 Mbps held the split data and UI constant and changed only metrics.js to isolate the indexed loop. Median first completions were 1,718 to 1,679, 3,531 to 3,498 and 4,473 to 4,380 respectively. The first subsequent hitter with FanGraphs measurements took 612 to 575 ms. Across 40 hitter switches per version median time to usable tabs moved from 133 to 135 ms. Evidence for a general repeat speedup from the loop alone is weak.

#### Paired full report results

Local Chrome at 390 by 844, fresh process per trial, four pairs per role, alternating reference order. Both versions use the same consolidated export. The reference loads the entire hitter manifest using the ecd9b61 UI and scorer. It transfers 759,765 bytes compared with the previous unsplit export's 754,570 bytes. The candidate can open these hitters with 246,705 bytes, about 67% less than either baseline. Opening a hitter with FanGraphs metrics still requires both files. These bytes exclude startup assets.

Each pair starts on the default list and expands to ten subsequent same-role selections with a 1.2 second pause. Values below are median milliseconds from tap to usable tabs, reference then candidate. The first rich switch is the first subsequent player with FanGraphs measurements. It is part of the repeat sample.

| Downlink | Role | First report | First rich switch | All repeat taps |
| --- | --- | ---: | ---: | ---: |
| 2 Mbps | Hitter | 3,965 to 1,693 | 541 to 569 | 131 to 140 |
| 2 Mbps | Starter | 3,464 to 3,459 | 174 to 175 | 105 to 112 |
| 2 Mbps | Reliever | 4,494 to 4,436 | 223 to 222 | 118 to 111 |
| 10 Mbps | Hitter | 1,170 to 617 | 291 to 290 | 64 to 71 |
| 10 Mbps | Starter | 1,111 to 1,103 | 84 to 88 | 63 to 62 |
| 10 Mbps | Reliever | 1,426 to 1,416 | 129 to 134 | 63 to 63 |

Across these 48 browser launches, the selected name was always visible within the cutoff and the browser never loaded an unrelated role. Affected hitters reached their first full report 57% sooner at 2 Mbps and 47% sooner at 10 Mbps. These are small, local simulations. Immediate switching or a browser without idle callbacks may move the remaining network delay to the next hitter with FanGraphs fields.

A subsequent adjustment resumes bounded column preparation after the supplemental file arrives, provided the user still has the same report open. Four additional 2 Mbps pairs on the default ten-row list compared this version to ecd9b61. The first complete hitter report took 1,690 ms versus 3,991. Among 20 subsequent hitter selections per version, the first rich switch fell from 543 to 508 ms and the repeat p90 fell from 528 to 502 ms. Median repeat time rose from 88 to 104 ms. Relievers took 4,474 ms versus 4,515 for the initial report and 143 versus 152 ms for eight repeats. The single starter on that list prevented a repeat sample. These pairs use a different player sequence from the expanded board and cannot isolate the effect of idle preparation.

#### Failure and correctness checks

The candidate round trip matched all fields in 10,144 domestic player records, 765 international records and 4,533 transactions, including deferred study and park files. Comparing against the unenriched current.js would use different forecast inputs. The harness now passes the actual pre-export snapshot to the decoder and reports only the first mismatched field.

In WebKit an immediate corrupt response sometimes failed twice before the retry button was pressed. The original test allowed one selection to finish failing before the next began. The revised test holds that response until a second selection has been triggered. This checks the in-flight sharing contract deterministically. Two runs per engine verified one request for the failed file before Retry, one retry and no repeated successful requests. A separate test blocks the hitter supplement, switches back to a lighter report, restores the connection and checks the complete tabs and comparison search focus.

#### Rapid switching and release decision

**Hold on dev.** The first report improves for hitters without FanGraphs fields. The cost of loading those fields can still become visible on a later tap. At 2 Mbps with zero reading pause, an initial four-pair test measured 358 to 2,636 ms for the first subsequent hitter with FanGraphs measurements. A rerun timed the sequence directly, including the intervening row positioning. Each endpoint below is a median across four fresh pairs.

| Default six-hitter sequence | Release 61 scripts | Dev |
| --- | ---: | ---: |
| First report without FanGraphs | 3,943 ms | 1,693 ms |
| First later report with FanGraphs, from its own tap | 487 ms | 2,661 ms |
| Elapsed through that report, from the first tap | 4,806 ms | 4,823 ms |
| Elapsed through all six reports | 4,979 ms | 5,239 ms |

A separate four-pair run opened the first hitter with FanGraphs measurements directly. Both versions fetched 759,765 comparison bytes. First completion took 4,316 ms on the reference and 4,459 ms on dev. That case has no network saving. No unrelated role or missed name visibility was recorded in these tests.

A disposable test against dev commit 2a89b86 started the supplement at low fetch priority as soon as the first report opened if a later hitter on the same page needed it. Four additional rapid 2 Mbps pairs moved the first detailed tap from 2,845 to 2,570 ms and the six-player sequence from 5,265 to 5,071 ms. Initial readiness slowed from 1,672 to 1,713 ms. The extra 513,060 bytes could be fetched even for a single light report. Discard this approach. It leaves most of the later wait in place.

Next, test a smaller lossless FanGraphs encoding, holding the two-row policy fixed. Include data saver, hidden documents, browsers without idle callbacks and immediate switching. Measure single-report bytes, first light and first detailed taps, and elapsed time through six players. Require full score and panel parity before promotion.

### Compact hitter comparisons

The December 19 file includes 426 FanGraphs fields and 194 distinct record shapes. Repeated record shapes already compress well. Numeric columns accounted for 504,116 of the original file's 513,060 gzip bytes when compressed separately. The exporter now stores each eligible integer as its distance above the column minimum using the smallest fixed bit width for that column. The original decimal scale is applied after decoding. Signed zero, non-integral values, mixed columns, columns under 64 values and ranges wider than 32 bits keep their ordinary representation. This affects only the supplemental comparison file. No free agent, percentile or model inputs were removed.

The uncompressed JSON fell from 1,416,396 to 870,613 bytes. With gzip level 6 it fell from 513,060 to 409,874 bytes. For a hitter with FanGraphs measurements that brings the full comparison transfer to 656,579 bytes from 759,765. The 246,705-byte path for a hitter without those fields is unchanged. The two exports use identical startup data. These are local transfer sizes and may differ from edge compression.

An initial arithmetic decoder reduced the slow-network rapid switch from 2,888 to 2,652 ms in four pairs but increased the 10 Mbps first detailed report from 1,419 to 1,487 ms. A local Node replay compared ordinary columns and three implementations using the actual file. The final decoder preserves overflow bits from the last byte and uses unsigned 32-bit offsets. Three batches of 20 parse-and-decode trials produced batch medians of 28 to 31 ms for that version versus 40 to 53 ms for the first decoder. [Reproduction steps](development.md#compare-hitter-encodings).

Four alternating pairs per scenario used a fresh simulated phone for each of 32 launches. With no reading pause, each run opened six hitters on the default page. The numbers below are median milliseconds, ordinary columns followed by compact offsets. The first detailed report is timed from the click on that hitter. Sequence time starts with the first click and includes positioning the later rows.

| Downlink | First selected hitter | First report | First detailed report | Six selections |
| --- | --- | ---: | ---: | ---: |
| 2 Mbps | Without FanGraphs | 1,571 to 1,641 | 2,876 to 2,473 | 5,274 to 4,856 |
| 2 Mbps | With FanGraphs | 3,915 to 3,870 | 3,915 to 3,870 | 4,493 to 4,599 |
| 10 Mbps | Without FanGraphs | 595 to 576 | 871 to 878 | 1,959 to 1,919 |
| 10 Mbps | With FanGraphs | 1,525 to 1,510 | 1,525 to 1,510 | 2,049 to 2,091 |

Both encodings transferred the same bytes for the first report without FanGraphs data. Variation on that path helps judge timing noise. The clearest benefit was a 403 ms reduction for the later detailed hitter on 2 Mbps. The two sequences starting with detailed hitters were slightly slower overall. No trial missed the player name or downloaded another role. Keep the smaller file on dev. These results do not establish a general latency improvement.

A separate four-run diagnostic with the final file, zero reading pause and a 2 Mbps link measured a 2,515 ms median for the first detailed switch. Resource Timing showed 1,707 ms from that click to the end of the FanGraphs response and 808 ms from response completion to usable tabs. This last interval includes scheduling, integrity verification, JSON decoding, metric work and presentation. It is not a CPU profile. The next experiment should time each step independently.

Chrome, Firefox and WebKit each passed the role comparison, panel replay, all 18,030 club scores, highlight and CSV checks, profile links, corrupt response recovery and startup tests. The deterministic idle queue verified no speculative request under simulated Data Saver or a hidden document, and no stale callback after changing players. A physical handset and the next unattended refresh remain separate checks.

### Reading hitter percentiles from columns

The first compact decoder converted every field into a player object. The scorer then scanned those objects to recreate each column for ranking. The new reader keeps numeric columns available for percentile calculations and assembles ordinary player objects on first access. It uses the same score formulas and the same 409,874-byte supplemental file.

**Cohort boundaries**

A column can contain multiple seasons, leagues, levels and unrated rows. For each group already defined by the ranker, the reader indexes only that group's unexpanded records. It skips observations belonging to everyone else and reads free agents and previously expanded players from their own objects. When most rows would have to be skipped, it falls back to the row reader. The original path also handles innings conversion and tables with mixed value types. The last expanded record releases the cached column views. Successful validation of the full batch precedes any change to a player.

**Diagnostics**

In four traced switches on commit 97fbc04, hash verification and parsing took 23 to 27 ms together. Applying data took 249 to 289 ms, including 120 to 151 ms decoding offsets. Preparing comparison groups took 321 to 490 ms. These are instrumented measurements, with overlapping stages. A direct numeric shortcut and a separate cache of row references produced little benefit. Both were discarded. Reading existing columns instead reduced a four-run diagnostic median after delivery to 567 ms.

**Paired timing**

The following uninstrumented trials compare dev with 97fbc04 using the same compact data. Four alternating pairs per scenario ran on simulated mobile Chrome with zero reading pause. The reference and candidate changed the loader and ranker together. Each cell shows median milliseconds before and after the change. For a first tap without FanGraphs fields, processing refers to the later selection that needed the supplemental file.

| Downlink | First hitter | After file delivery | First detailed report from its tap | Through all six selections |
| --- | --- | ---: | ---: | ---: |
| 2 Mbps | Without FanGraphs | 980 to 500 | 2,710 to 2,216 | 5,321 to 4,625 |
| 2 Mbps | With FanGraphs | 1,021 to 979 | 4,223 to 3,927 | 4,923 to 4,857 |
| 10 Mbps | Without FanGraphs | 543 to 477 | 901 to 847 | 2,056 to 1,964 |
| 10 Mbps | With FanGraphs | 722 to 605 | 1,482 to 1,322 | 2,005 to 1,910 |

One 2 Mbps reference first report took 9,127 ms and one 10 Mbps candidate took 2,267 ms. Both remain in the sample. After adding cleanup on full expansion, six more 10 Mbps pairs started on the detailed hitter. The candidate opened the first report faster in five pairs. Median processing fell from 724 to 634 ms, first completion from 1,482 to 1,350 ms and the six-player sequence from 2,195 to 1,924 ms. Sequence p90 rose from 2,576 to 2,627 ms. Median subsequent tap time was 65 versus 67 ms. The evidence supports a median gain, with uncertainty about the slowest runs. The original 808 ms diagnostic was a different sample.

**Memory and accuracy**

In a fresh Node process per version, the first free agent's percentile pass retained 5.20 MB of additional heap versus 13.45 MB. Before cleanup the exhaustive replay kept roughly 4 MB of redundant data. After cleanup the replay retained 14.59 MB versus 14.51 MB. Sampled peak growth including array buffers rose from 50.13 to 54.97 MB during the exhaustive run. This replay forces all records to expand. Garbage collection timing affects the peak. Both implementations produced the same ordered digest of 727,529 rank values and retained 3,781,704 bytes in 1,706 sorted buffers.

#### Follow-up comparisons after cleanup

To check the original 10 Mbps regression directly, six more alternating pairs used the same snapshot with ordinary scaled columns on one side and the compact file with the new reader on the other. The first detailed report opened faster in all six compact trials. Median completion improved from 1,371 to 1,223 ms and p90 from 1,440 to 1,260 ms. Median six-player time improved from 1,939 to 1,786 ms. The 30 later taps per version had a median of 71 versus 65 ms, while p90 rose from 107 to 113 ms. These are local simulated phone results. They do not prove a gain on every device or for every later tap.

Each of Chrome, Firefox and WebKit replayed the same data through the original row reconstruction path in a separate context, including all 245 scored hitter reports and similar-player results. All 601 domestic panels matched the release 61 reference. The 18,030 club scores per engine, market highlights, CSV downloads, data saver, offline retry, deep links and navigation handoffs passed. A mixed fixture covers missing observations, season and level boundaries, ties, previously expanded records, signed zero in the offset tests and corrupt input before any mutation.

A final six-pair check of the original 2 Mbps rapid switch after cleanup compared the two readers on identical compact files. Median time after delivery fell from 901 to 559 ms (38%). Outstanding network time was similar at 1,784 versus 1,778 ms. The detailed tap fell from 2,674 to 2,344 ms and its p90 from 2,787 to 2,599 ms. The full six-player sequence fell from 5,066 to 4,801 ms, with p90 increasing from 5,441 to 5,529 ms. Median readiness across all later taps increased from 97 to 109 ms. The next target is the slower repeat tail and the remaining network cost. No additional speculative fetch was introduced.

## Lossless hitter rates and indexed lookups

December 20, 2026. Used the same roster for both builds against release 62 (33d725d on dev). The 426-field supplemental file went from 870,613 to 825,881 bytes before compression and from 409,874 to 384,990 with local gzip level 6. Separating high bits in a prototype increased compressed size and was discarded.

The exporter recognized 22 aligned rates. It checks identical membership for every input, reconstructs the rounded rate from integer counts and stores any different source values explicitly. Missing rows, non-integer inputs or too many exceptions keep the ordinary column. These are storage hints only. Corrections preserve even signed zero. Round-trip tests include equal-length columns with different missing players and an invalid correction. Startup data and fetch eligibility stay unchanged.

The reader now indexes measured fields by player and column. Reading a single field or enumerating a profile no longer allocates every property of that player's record. Shared acquisition groups retain the original player reference under each relevant team. Direct access to an entire record still expands it.

Run `BT_PACKED_RANKS=1 node research/check_rankmemory.cjs <snapshot> 33d725d` with the variable set in the shell. Fresh Node processes reproduced 727,529 ordered values, 1,706 sorted buffers and 3,781,704 sorted bytes. First-pass incremental heap plus array buffers fell from 6.65 to 5.82 MB. The exhaustive percentile traversal retained 18.37 versus 9.25 MB after collection. Sampled peak growth at sort boundaries was 55.77 versus 42.21 MB. This measures the ranking workload. An explicit serialization can still materialize every record. Browser process memory and garbage collection vary.

A second pass then forced every raw hitter record open and hashed it. Both the raw and rank digests matched. Ranking peaks were 54.73 and 42.20 MB. Expansion alone peaked at 25.37 and 39.54 MB respectively, since the old reader had already paid for expansion during ranking. After full expansion the totals converged at 18.34 and 18.53 MB. Consumers that require the entire raw table still pay for it.

### December 20 switch timing

Set `BT_RATE_REFERENCE=1`, `BT_PANEL_REFERENCE=33d725d`, `BT_HITTER_MATRIX=1`, `BT_FIRST_PAGE=1`, `BT_READ_MS=0`, `BT_SWITCH_ROUNDS=3` and run `python -B research/qa_site.py --candidate <publisher> --browser chrome --check-packing --suite switchtime`. Both versions use the same local HTTP server, gzip and throttling. An earlier exploratory run intercepted only reference scripts and showed inconsistent preview times. Use these symmetric results for comparison.

Medians in milliseconds, release 62 → candidate. Each cell represents three alternating pairs of fresh Chrome sessions at 390 × 844, six hitters per session. CPU slowdown was 6× at 2 Mbps, 4× at 10 Mbps. Other browser correctness checks ran on the same host, so small differences may reflect contention.

| Connection and opening | Remaining download at first detailed tap | After delivery | Detailed tap to complete | Six reports | Later taps without outstanding supplemental download, median / p90 |
|---|---:|---:|---:|---:|---:|
| 2 Mbps, light first | 1706 → 1652 | 665 → 537 | 2371 → 2119 | 4646 → 4317 | 102 / 165 → 102 / 145 |
| 2 Mbps, detailed first | 2864 → 2758 | 1021 → 831 | 3866 → 3583 | 4804 → 4554 | 122 / 176 → 119 / 184 |
| 10 Mbps, light first | 360 → 338 | 389 → 331 | 735 → 670 | 1770 → 1753 | 65 / 82 → 74 / 85 |
| 10 Mbps, detailed first | 682 → 655 | 585 → 457 | 1261 → 1111 | 1814 → 1623 | 60 / 105 → 58 / 94 |

The earlier 1,778 ms measurement was from another run. Use 1,706 ms as this run's baseline. A detailed opening also needs the base file. Medians are calculated independently. No missed selections, duplicate requests or unrelated roles. The first light report at 10 Mbps rose from 555 to 569 ms. Repeat this case in isolation and on real hardware. Treat tail numbers from these small samples as diagnostics.

A follow-up with no concurrent suites set `BT_HITTER_FIRST=light`, `BT_SLOW=0` and `BT_SWITCH_ROUNDS=6`. The 10 Mbps light report completed in 546 versus 561 ms and the detailed tap in 656 versus 777 ms. Median six-player time fell from 1,807 to 1,664 ms. Across 30 later taps per version, the median dropped from 70 to 67 ms. With no outstanding download the median / p90 fell from 69 / 93 to 63 / 88 ms. The initial preview rose from 77 to 94 ms, with p90 increasing from 93 to 99 ms. No missed selections. Keep the first frames under review.

## Exact mobile hitter reports

### Why another file

A single free-agent Fit panel was waiting for the entire league's comparisons. The daily export already scores every team. It can retain the exact evidence from the winning calculation, including the recent 180-day comparison, without sending another copy of the roster. This is a delivery change. The scorer, cohort definition and eligibility rules are unchanged.

The mobile default market uses the report only for a rated MLB hitter at the winning team with standard settings. A different acquisition window, signing audit, custom weight or different destination keeps the full scorer. The exported fields include the player's ranked metric keys, category, club averages, comparison counts, raw ranges, contributor IDs and team scores. Raw player values still come from the same dated roster. Fit, the top ten, Stat comparisons and Bio & pay are interactive without a second fetch. All metrics and Trends request the full role data. A failed advanced request can be retried or dismissed by returning to Fit. The full data is also available through the existing CSV and custom analysis paths.

One file per detailed hitter made the first switch much faster, but the 2 Mbps median of later taps rose from 123 to 275 ms. The first grouped test used three consecutive winners by descending score and included light hitters. The revised exporter groups up to six, reducing each batch to fit 165,000 uncompressed bytes unless a single report alone exceeds that target. The December 20 candidate adds 19 files for 62 hitters. The 17 startup data scripts increased by 348 gzip bytes in total. There is no additional speculative request. A single selection can transfer evidence for up to five unused players. At most three batches are retained in the report cache. The browser checks the content hash, snapshot index, destination and winning score, and ignores stale selections. A missing or corrupt file falls back to the existing peer loader. A full comparison after a report is more expensive than loading the full comparison directly. The final six-hitter run used 50,061 bytes. Opening advanced comparisons afterwards adds up to 631,695 bytes, for 681,756 gzip bytes excluding headers.

### Timing and acceptance

On a December 20 candidate use `BT_REPORT_PAIR=1`, `BT_HITTER_MATRIX=1`, `BT_FIRST_PAGE=1`, `BT_READ_MS=0`, `BT_SWITCH_ROUNDS=3` and `python -B research/qa_site.py --candidate <publisher> --browser chrome --check-packing --suite switchtime`. Reference sessions disable only the report pointers. The same browser, files and network throttling are used for both. The table shows the initial three-per-file trial. These are medians in ms across three alternating pairs per condition, with other QA activity on the host. The workload is six distinct hitters on the first screen of the default market. Later taps include network misses. A separate run checks the advanced controls and error paths.

| Start | First complete Fit | First detailed hitter | Six hitters | Later taps |
|---|---:|---:|---:|---:|
| 2 Mbps light | 1596 → 412 | 2101 → 450 | 4421 → 1656 | 124 → 115 |
| 2 Mbps detailed | 3553 → 453 | 3553 → 453 | 4372 → 1461 | 98 → 113 |
| 10 Mbps light | 537 → 343 | 645 → 186 | 1581 → 989 | 72 → 66 |
| 10 Mbps detailed | 1086 → 385 | 1086 → 385 | 1539 → 1003 | 57 → 65 |

The six taps transferred 50,217 versus 631,695 bytes of comparison data. The outstanding response at the 2 Mbps detailed switch fell from 1,651 to 392 ms. These numbers precede the final change that skips preview construction for cached selections. Measure cache hits separately from crossing file boundaries. For sorted and filtered lists the next requested hitter may be in any file. A physical handset remains a separate check.

Run `python -B research/qa_site.py --candidate <publisher> --check-packing --browser chrome --browser firefox --browser webkit --suite reports --suite hitterload --suite peers`. The report suite compares the rendered percentile and raw tables, graph, club ranking, contributors, acquisition comparison, statistics and biography before and after loading the full roster. It also checks stale requests, corrupt responses, a failed advanced tab and cached revisits. The full role tests explicitly bypass winner files so the fallback continues to be exercised.

### Bounded batches and cached selections

A follow-up with synchronous cache hits but three reports per file opened the first detailed hitter in 357 ms versus 1,016 ms. Median later taps still rose from 21 to 64 ms. With a six-report limit and the byte target above, all six opening hitters shared one 50,061-byte download. This depends on the day's rankings. No background request is needed to load neighboring files.

For the final replay use the same paired settings above. Set `BT_HITTER_FIRST=rich`, `BT_SLOW=0`, `BT_SWITCH_ROUNDS=4` for the 10 Mbps comparison. Use `BT_HITTER_FIRST=light`, `BT_SLOW=1`, `BT_SWITCH_ROUNDS=2` for the 2 Mbps check. No concurrent QA suites. Each comparison controls for the same snapshot by removing report references in the baseline browser only. Compare within each run. Host timing varied between experiments.

| Median in ms | Full role data | Bounded reports |
|---|---:|---:|
| 10 Mbps first detailed report | 832 | 333 |
| 10 Mbps later taps | 21 | 24 |
| 10 Mbps six selections | 1,063 | 590 |
| 2 Mbps first light report | 1,323 | 444 |
| 2 Mbps outstanding download at detailed tap | 1,763 | 0 |
| 2 Mbps six selections | 4,426 | 635 |

The 2 Mbps result is a small smoke sample with a slow baseline observation. The zero is the remaining wait at a later tap. The first selection already paid for the file. A different sort can still need a new file for each tap. No physical-phone results are implied.

The delay test now uses a fresh browser context and waits for the specific cold file with a deadline. Previously, a restored page could have the report already available and the test waited indefinitely. A Firefox prediction-filter click and a WebKit reload timed out under concurrent load. Independent runs passed without increasing the click timeout or changing prediction behavior.

## Pitcher reports and market browsing

On December 20 the mobile market gained role-specific files for starters and relievers. Each role has its own system and 180-day acquisition index. The exporter uses the same ordered contributor list and metric readers as the interactive comparison. It resolves the two readers once per column and accumulates the count, sum and raw bounds in one pass. This avoids several temporary arrays per metric. The browser still uses full evidence for a non-winning team, a custom scoring profile or historical analysis. The comparison files are optional.

The original market code loaded the whole peer dataset for any sort other than Fit. Every supported domestic sort reads fields on the free agents themselves. Removing that loading condition lets Name, WAR, age, contract, plate appearances, pitching and other orderings work on the same exact winners. The list still requests complete evidence for unsupported pools or scoring settings.

Run `python -B research/qa_site.py --candidate <publisher> --browser chrome --suite browse`. In a 390 × 844 browser, the test records sorted boards and a player-name filter, replays a seeded shuffle, reverses it, then repeats it. It requires the selected name and score to agree, no unrequested role downloads and at most three retained batches. Finally it opens All metrics for each role and compares every ordered list against the full scorer with the shortcuts disabled.

| December 20 test | Observed result |
|---|---:|
| Sorted and filtered lists identical | 20 |
| Shuffled selections | 3 × 147 |
| Report bytes after each pass | 1,895,855 |
| Full comparison bytes before All metrics | 0 |
| Extra bytes for starter / reliever / hitter advanced evidence | 606,434 / 810,423 / 631,695 |
| Collected JS heap plus backing storage after each pass | 40.30 / 31.73 / 31.60 MB |

The browser reused files across evictions from the three-batch application cache. The memory figures use Chrome DevTools garbage collection between passes. They measure retained JS memory. Peak process memory is a separate measurement. This test opened every report and then loaded all three roles, costing 3,944,407 comparison bytes in total. Power users who already know they need the advanced model benefit from starting there. Recheck cold cache misses, other roster dates and less predictable browsing on physical devices.

### Pitcher switch timing

The first experiment reused the 165,000-byte hitter target. It improved the first starter report from 764 to 347 ms, but ten consecutive starter selections took 1,221 versus 1,140 ms with the full file. The revised setting groups up to five pitchers in a role and targets 280,000 raw bytes per file. Hitters retain the smaller byte budget. Both formats allow a single oversized report without splitting a player.

For the second experiment, set `BT_REPORT_PAIR=1`, `BT_PITCHER_PAIR=1`, `BT_FIRST_PAGE=1`, `BT_SLOW=0`, `BT_READ_MS=0`, `BT_SWITCH_ROUNDS=3` and run `python -B research/qa_site.py --candidate <publisher> --browser chrome --suite switchtime`. The test applies the role filter on mobile and alternates the order of three fresh pairs per role. The reference disables only report references. Each session opens ten distinct players. No unrelated downloads or obscured names were observed.

| December 20 median, 10 Mbps | Starter full → grouped | Reliever full → grouped |
|---|---:|---:|
| First complete Fit, ms | 765 → 422 | 1,139 → 391 |
| First visible preview, ms | 24 → 130 | 54 → 81 |
| Later taps, ms | 23 → 30 | 32 → 40 |
| Ten selections, ms | 1,129 → 1,016 | 1,516 → 1,105 |
| First transfer, bytes | 606,434 → 41,334 | 810,423 → 72,596 |
| Ten selections, bytes | 606,434 → 121,654 | 810,423 → 130,061 |

Median total completion improved. Preview latency varied significantly, including one grouped starter preview at 676 ms. Crossing a file boundary also costs another round trip. Later tap p90s rose from 52 to 110 ms and from 60 to 102 ms respectively. Treat these as small-sample diagnostics on a simulated mobile browser. Avoid generalizing this result to physical devices, arbitrary sort orders or every new roster.

With `BT_SLOW=1` and `BT_SWITCH_ROUNDS=2` on the same day, the 2 Mbps median first completed report fell from 2,991 to 594 ms for a starter and 4,176 to 647 ms for a reliever. Ten-player times fell from 3,809 to 2,022 ms and 5,163 to 2,133 ms. First previews changed from 77 to 46 ms and 166 to 120 ms. Later tap p90 rose from 115 to 365 ms and from 181 to 251 ms. Waits at file boundaries remain open. These short runs on a busy host are directional. Use the byte counts for repeatable comparisons.

Chrome, Firefox and WebKit each matched all 147 eligible winner panels, including raw comparisons, the acquisition score, top-ten chart and failed download handling. The same three engines passed 75 sort combinations and 23 pages at five widths. No production data or forecast model was changed by the tests.

## Advanced comparisons on the market

Release 64 is the production baseline for this experiment. All metrics used to request the entire role even when the user stayed with the winning team. Its ranked season cohort differs from the contributors used by Fit, so copying the Fit averages into that table would silently change some of the comparisons.

The exporter and browser now share the same evidence routine. Each report carries extra entries for missing fields, changed cohort counts and different means. Where only the raw mean differs, an optional numeric correction is used only if adding it restores the exact source number. The initial uncompressed representation of the differences increased full-market gzip transfers by 17.8%. Most differences were small changes in summation order. Storing the verified correction directly on its metric brought the extra transfer to 5.9%. The ordinary fallback is still required for another destination, historical comparisons, signed-player audits or non-default scoring. A user who changes clubs will pay the extra report bytes as well as the role file.

On the December 20 snapshot the 35 files went from 1,895,855 to 2,008,130 gzip bytes across all 147 reports, with 11 more gzip bytes in the startup data. The Chrome browsing replay transferred the same total after three full passes. Collected heap plus backing buffers measured 40.36, 40.68 and 40.51 MB after the three passes. Different collection timing affects these values. This replay covers Fit browsing, with advanced tabs opened afterwards. Opening the current club's All metrics needed zero additional comparison bytes. Changing the destination then used 606,434 starter, 810,423 reliever or 631,695 hitter comparison bytes.

The report suite hashes both unrounded evidence and rendered raw and percentile tables for every player. It also verifies the behavior of sparse statistics, clearing the club, restoring the winner and switching to another team. Run the report and browse suites described above on a candidate export.

### Reading across a file boundary

After two successive taps on adjacent rows from one loaded file, the market can request the next visible same-role file during idle time. It requires Fit order, an available network preference API and idle callback, and an active visible page with Data Saver off. A superseded selection cancels queued work. The cache remains bounded to three batches and a failed early request can be retried by a selection.

Set `BT_WARM_PAIR=1` alongside the pitcher comparison settings above, with `BT_SLOW=1`, `BT_SWITCH_ROUNDS=2` and `BT_READ_MS=350`. Both versions use the same new report files. The reference disables only the early request. The median of the longest later tap in each ten-player session fell from 554 to 201 ms for starters and 481 to 122 ms for relievers. Median later taps moved from 21 to 28 ms and 25 to 17 ms respectively. Both versions fetched 131,963 bytes for the ten starters and 137,944 bytes for the ten relievers. These runs finish the whole page. Someone who stops reading just before crossing a boundary may download one unused file. The small simulated sample cannot establish how frequently that happens.

### December 21 repeat browsing

On a 390 by 844 Chrome viewport, the December 21 roster included 10,144 domestic profiles, 765 international profiles and 4,264 transactions. The independent scorer matched raw and percentile reports for 62 hitters, 26 starters and 59 relievers. All 20 filtered and sorted boards matched full scoring.

| Local gzip bytes | December 20 | December 21 |
| --- | ---: | ---: |
| Startup data | 1,693,926 | 1,687,555 |
| Entire market report set | 2,008,130 | 2,008,048 |

Run the Chrome browse suite against the dated publisher candidate. The check compares the exact multiset of transferred paths after each pass to the unique report files on the board. A duplicate transfer fails even if another file was skipped. Across 441 selections (seeded shuffle, reverse, replay), each of 37 files transferred once. Post-collection JS heap plus backing storage was 40.37, 40.68 and 40.51 MB. These are samples after collection, not peak process memory. Winning-club All metrics added zero comparison bytes. Switching clubs added 606,433 bytes for starters, 810,423 for relievers and 631,695 for hitters. Loopback cache reuse cannot establish real phone frame times or how often readers abandon the next file.

### Mobile All metrics layout

The first prototype reused row nodes across searches and sorts. In a 390 by 844 Chrome viewport at 4x CPU slowdown, median synchronous sorting fell from 42 to 19 ms. Two-frame sorting still took 228 ms versus 263 ms. This suggested that rebuilding elements was only part of the cost.

Two offscreen layout experiments were rejected. One split the table into 24-row groups but skipped no groups in Chrome. A block layout did skip rendering, yet only 73 of 481 rows appeared in the Chrome accessibility tree on an isolated reproduction. Explicit ARIA roles still exposed only 97. Keep a single native table. A native moveBefore prototype cut sorting work but did not improve two-frame sorting (228 to 236 ms), so it was dropped too.

The candidate keeps a single native table and reuses normalized search strings and at most one rendered row per metric. Changing clubs discards rows. Changing units updates the text in visible cells, and filtered rows update when they reappear. Sorting reorders existing nodes. Adjacent cells use zero spacing with separate borders. No scoring or download policy changes.

To reproduce, set `BT_PANEL_REFERENCE=fd8ce64` and run `python -B research/qa_site.py --candidate <publisher> --browser chrome --suite metricstime` from dev. The loopback test serves the previous metrics script and stylesheet against the same snapshot in base, candidate, candidate, base order. It chooses three large reports per role. It compares full panel markup, including the empty result, raw values and reversed sorts. It checks clearing and restoring the club separately. Timings begin after the Fit report is ready and end after two animation frames. They exclude network latency, device input delay and first-page startup.

December 21 results on a shared host, in ms. Each cell gives the median and 90th percentile across all three roles. These are short simulations with background load, so small changes can be noise.

| Action | Observations per build | #66 | Candidate |
| --- | ---: | ---: | ---: |
| Open All metrics | 18 | 272 / 362 | 287 / 342 |
| Type in search | 72 | 39 / 257 | 41 / 64 |
| Clear search | 18 | 215 / 263 | 194 / 214 |
| Sort | 90 | 236 / 305 | 222 / 285 |
| Switch units | 36 | 262 / 303 | 211 / 244 |

The largest reports had 473 to 577 metrics. All paired markup matched. Chrome exposed 474 accessible rows including the header for the final 473-stat report in each pass. A real screen reader and a physical phone remain separate checks. Median initial opening and typing were slightly slower in this run. Avoid claiming faster first paint. Check the next dated roster before release.

Isolated repeat with no concurrent project tests. Same roster, throttling and paired order.

| Action | #66 median / p90 (ms) | Candidate median / p90 (ms) |
| --- | ---: | ---: |
| Open All metrics | 315 / 382 | 300 / 380 |
| Type in search | 42 / 285 | 39 / 72 |
| Clear search | 243 / 264 | 215 / 284 |
| Sort | 264 / 326 | 243 / 310 |
| Switch units | 271 / 383 | 236 / 331 |

Only the slower search keystrokes showed a large consistent gain. Median clear, sort and unit changes improved in both runs. Clear p90 worsened on repeat. The sign of the small opening and typing median changes reversed. Treat these as diagnostic observations on this snapshot.

The reports and reporttouch suites passed in Chrome, Firefox and WebKit. All 147 reports matched full scoring. The 577-row report preserved its original markup after filtering, changing units, clearing and sorting. Sampled rows near the top, middle and end aligned with their headers at 320, 390, 768 and 1,280 px. Touch cases included portrait, landscape, reduced motion, combined pools and team targets.

### Cold market report downloads

Release 67 reused the December 21 archive. A second December 21 export is a same-day replication, not an independent roster date. The publisher's next scheduled snapshot is December 22.

**Hypothesis.** Grouping adjacent winners saves round trips, but the first tap can bring down a half page of unused reports. Test splitting the highest-ranked file for each role into two ordered parts only when the original file contains at least four reports and is at least 100,000 bytes before compression. This size guard is an experimental choice. Both parts retain at least two reports so existing sequential reading can work. Keep later batches, role separation, the three-file memory bound, Data Saver policy, scores and fallback behavior unchanged.

Set `BT_OPENING_PAIR=1`, `BT_FIRST_PAGE=1`, `BT_SWITCH_ROUNDS=2` and `BT_READ_MS=350`. Run `python -B research/qa_site.py --candidate <publisher> --browser chrome --suite switchtime`. Both exports use the same roster. The control disables only the first-file split. Every indexed report must agree before browsing. Each pair opens the same ten players with a role filter applied, alternating order. Chrome runs at 390 by 844, 6x CPU slowdown with 2 Mbps and 180 ms latency, then 4x at 10 Mbps and 100 ms. For a separate ready-board test set `BT_READY_BOARD=1` to apply throttling after page load and allow 500 ms settling time. Each trial still opens a cold report. Neither test represents physical phone data.

| First role file | #67 gzip bytes | Split gzip bytes | Players before / after |
| --- | ---: | ---: | ---: |
| Hitter | 52,251 | 6,379 | 6 / 3 |
| Starter | 48,410 | 11,372 | 5 / 2 |
| Reliever | 76,974 | 27,035 | 5 / 2 |

All 147 reports matched. First-file savings depend on the order in the current roster. The first three hitters have particularly light reports. Across all 441 shuffled selections, 37 files became 40, local gzip transfer increased from 2,008,048 to 2,009,390 bytes and repeat passes added no transfers. Startup data increased 25 gzip bytes. The paired comparison measures tapping the leading players, not arbitrary searches.

**Skill filter regression.** On the live market, select a target and Starters, clear budget filters, then pick Power bats and immediately compare against the header's free agent barrels query. The test sometimes captured an empty list during a comparison request. An empty array passed the predicate. Wait for a populated board without aria-busy before comparing. Domestic free agents already carry raw tracking and FanGraphs values. Removing the redundant skill-only load gave identical ordered IDs, clubs and scores for ten presets across the best club and a specific club with no peer requests on mobile. Signed, international, custom and unindexed pools retain their existing safeguards.

**Cold page.** Two matched pairs per role and speed. Median ms from tapping the first visible player until Fit tabs appear. The ten-player total includes reading intervals and returning to the list. Other verification tasks shared this host, so these small samples are noisy.

| Mbps | Role | First #67 / split | Ten #67 / split | Repeat p90 #67 / split |
| --- | --- | ---: | ---: | ---: |
| 2 | Hitter | 633 / 490 | 9,499 / 9,042 | 230 / 160 |
| 2 | Starter | 472 / 687 | 9,404 / 7,329 | 166 / 132 |
| 2 | Reliever | 638 / 521 | 7,933 / 7,133 | 123 / 145 |
| 10 | Hitter | 416 / 554 | 6,658 / 6,291 | 54 / 57 |
| 10 | Starter | 394 / 391 | 6,356 / 6,299 | 60 / 59 |
| 10 | Reliever | 408 / 478 | 6,476 / 5,973 | 59 / 50 |

No extra role downloads or obscured names. A shorter transfer did not guarantee a faster first report. For example, at 2 Mbps the starter file finished 133 ms earlier at the median but the time from response to completed report grew by 347 ms. The two split runs took 947 and 426 ms overall. That difference warrants a separate test after startup.

**Ready board.** Three fresh pairs per role and speed with `BT_SWITCH_ROUNDS=3` and `BT_READY_BOARD=1`. The role-filtered board was already present. Times below are ms. No obscured names or unrelated role requests.

| Mbps | Role | First #67 / split | Ten #67 / split | Repeat p90 #67 / split |
| --- | --- | ---: | ---: | ---: |
| 2 | Hitter | 535 / 390 | 8,753 / 8,448 | 112 / 136 |
| 2 | Starter | 545 / 412 | 8,793 / 8,404 | 165 / 158 |
| 2 | Reliever | 644 / 505 | 9,166 / 8,069 | 121 / 123 |
| 10 | Hitter | 422 / 397 | 7,075 / 6,167 | 51 / 56 |
| 10 | Starter | 402 / 385 | 6,411 / 6,267 | 53 / 58 |
| 10 | Reliever | 370 / 540 | 6,439 / 6,080 | 51 / 70 |

**Decision.** Keep the split exclusively in the loopback QA exporter. Despite better ten-player medians and much smaller first files, both tests regressed the 10 Mbps reliever first tap. Even when settled, that file finished 26 ms earlier but response-to-ready time increased from 186 to 393 ms. These are small paired trials. Use `BT_TRACE_REPORT=1` for a diagnostic pass to distinguish delay before hashing, hash, parsing, individual report decoding, rendering and the wait for a frame. Spans can overlap. Do not add them or interpret them as exclusive CPU usage. The ordinary exporter and browser cache policy remain unchanged.

**Trace follow-up.** One additional ready-board pair for each role and speed reproduced a long delay with the split reliever at 2 Mbps. In that trial 376 ms elapsed after response, including 17 ms of report decoding and 41 ms of synchronous detail rendering. The remaining interval after the render function returned was 295 ms, versus 1 ms for the control. At 10 Mbps the two reliever completions were nearly tied (351 vs 354 ms). The post-render intervals were 88 and 154 ms respectively. This measurement includes the harness waiting for animation frames, checking the name is visible and observing tab readiness. It is not paint time. Next capture separate DOM mutation, layout, frame and visibility timestamps, including a physical device when available, before changing the exporter or focus handling.

### Mobile report frames

Release 68 uses the existing 37 files and 147 players on December 21. Rebuilding with the same date cannot answer whether the next roster changed first-report performance. The mobile trace uses a local export and no visitor data. It compares the development explorer with the released script in fresh 390 by 844 touch contexts, Chrome, role-filtered boards and alternating order.

Set `BT_PANEL_REFERENCE=1fbc7a7` and `BT_SWITCH_ROUNDS=2` for a paired run. Use `python -B research/qa_site.py --candidate <publisher> --browser chrome --suite reportframes`. Omitting the reference checks only the candidate. The loaded roster gets a half-second settle period. Report requests start cold at 10 Mbps and 100 ms latency with 4x CPU throttling, or 2 Mbps and 180 ms with 6x. Each run checks for exactly one expected report transfer, a visible player name, matching score and no page exceptions.

- The click starts the clock. Sync is the time until the handler returns. Visible is the first animation callback where the name passes a hit test. Stop reading geometry once the name is visible. Reading the bounding box on every later callback forced synchronous layout in an early prototype.
- Download uses Resource Timing. DOM is when the mutation observer sees tabs. Ready also waits for two callbacks and the name check. Next records one additional animation callback. Paint is the first main-thread Paint event following tab insertion within the trace window, when present. This can include unrelated painted content. None of these observations directly measure pixels reaching the display.
- Layout measures Chrome layout event durations in the marked interval. The CPU field measures elapsed time inside report decoding. Diagnostic spans can overlap. Browser tracing and throttling affect these figures. Compare matched runs and avoid interpreting changes of a few milliseconds as reliable.

The old handler prepared five pitcher reports or six hitter reports on the first selection. The candidate validates the downloaded hash, identities, clubs and scores immediately. It validates and converts the selected report's metrics on first use, replacing its raw entry. An invalid entry falls back to the role scorer. Previously decoded neighbors remain available. A stale response cannot replace a newer selection. The preview link is usable during loading and remains focused after completion.

In a 36-open exploratory run with on-demand decoding and earlier request initiation, median decode duration fell from 3 to 1 ms at 10 Mbps and from 4 to 1 ms at 2 Mbps. The following frame did not consistently arrive sooner. Swapping grid for block layout and containment tests also gave mixed results, so the released layout remains. A subsequent version kept the profile heading and link stable. Across the first 24 paired opens, median next-frame time changed from 727 to 604 ms at 2 Mbps and 330 to 354 ms at 10 Mbps. These are small samples on a shared machine.

**December 21 decision.** Prebuilding a complete heading below the initial mobile list did not consistently improve name visibility. Removed that prototype. For the final version, use `BT_SWITCH_ROUNDS=5` for 60 cold opens (15 per version per speed, five of each role). Each number below is a median in ms. The last column is the first Chrome main-thread paint event after tab insertion. These markers use different clocks within the interaction and their medians are not additive.

| Connection | Version | Decode | Visible name | Response end | Tabs inserted | Response to tabs | Layout | Paint |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 Mbps | #68 | 10 | 62 | 231 | 270 | 35 | 77 | 328 |
| 10 Mbps | Dev | 4 | 82 | 245 | 281 | 37 | 112 | 365 |
| 2 Mbps | #68 | 32 | 125 | 530 | 643 | 111 | 245 | 862 |
| 2 Mbps | Dev | 9 | 159 | 565 | 652 | 85 | 243 | 842 |

Decoding work fell on both profiles. Visible name latency rose on both in this run. A smaller separate 24-open trace had paint medians of 374 to 362 ms at 10 Mbps and 784 to 817 ms at 2 Mbps, reversing the sign of both paint effects. Do not release on a decoding number alone. Next separate earlier request initiation from link creation in the preview, compare layout durations and collect input-to-presentation evidence on a physical device.

Chrome, Firefox and WebKit matched 147 complete reports. Tests check that the name link keeps keyboard focus, a second selection decodes from the same file synchronously, a revisit reuses the object and a malformed adjacent report falls back without losing the valid one. The first Chrome assertion incorrectly required every role asset during fallback. The corrected test checks only required assets, the selected name, score and tabs. It passed on rerun. Mobile touch cases passed across engines. Chrome's 441 shuffled selections still used 37 file transfers and zero peer bytes for the default reports.

### Reusing the market preview

A mobile market already has the initial player's summary and fit highlights in the board data. Render them once when the board selects that row. On a tap, scroll or focus, reuse the same nodes only when the selected row is still the same object. A new board, sort, filter or player invalidates that reference. Detailed reports still load on demand. A different selection builds its own preview immediately. Requests that finish after another selection cannot replace its report or reveal an old loading notice.

The December 21 paired Chrome test used the same local roster, a 390 by 844 touch viewport, alternating order and revision `1fbc7a7` (#68). The benchmark varies the tapped position with `BT_ROW` (zero-based, default 0). Select 1 for a cold tap on a different player. It checks one report request and the correct name and score. Timings include the first visible name and the first main-thread paint event after tab insertion. They exclude startup and do not measure a physical display.

The first trial used three pairs per role and speed at each position, 72 opens in total. The notice appeared after 300 ms for pending reports. All times below are medians in ms, ordered as #68 then trial.

| Position | Mbps | Name | Layout | Paint |
| --- | ---: | ---: | ---: | ---: |
| First | 10 | 23 / 7 | 49 / 27 | 301 / 235 |
| First | 2 | 28 / 9 | 51 / 31 | 521 / 506 |
| Second | 10 | 22 / 15 | 39 / 31 | 276 / 240 |
| Second | 2 | 25 / 17 | 47 / 36 | 524 / 561 |

The second-player result on the slower link prompted a separate test with a 600 ms notice. Keep the preview visible from the start and show status for requests still outstanding. Hash validation, data transfer policy, Data Saver behavior and scorer fallback are unchanged.

**600 ms notice.** Same roster, alternating order. First player had six pairs per role and speed, second player had four. One earlier second-player run stopped on a report assertion before recording a usable diagnosis. The repeated run included mismatch details and passed all 48 opens. The comparison still used intercepted scripts and the underlying loopback server for report files.

| Position | Mbps | Name | Layout | Paint | Following frame, p90 |
| --- | --- | ---: | ---: | ---: | ---: |
| First | 10 | 18.5 / 9.5 | 41.5 / 26 | 264.5 / 254.5 | 369 / 321 |
| First | 2 | 24.5 / 9 | 60 / 23.5 | 586 / 501 | 897 / 633 |
| Second | 10 | 20.5 / 14 | 39.5 / 29.5 | 272.5 / 249 | 299 / 517 |
| Second | 2 | 37.5 / 16.5 | 53 / 28 | 580 / 589.5 | 738 / 710 |

The fast second-player tail included a 1,084 ms response followed by tab insertion 11 ms later, and a different 517 ms run with 135 ms of layout. Do not attribute the entire tail to rendering. To reduce differences between the two builds, the final harness supplies both explorer scripts from memory at page startup, removes interception before the timed transfer and reports response p90 separately.

### Release 69 mobile comparison

On the December 21 roster, preview reuse alone in the final harness reduced median name latency from 24 to 12.5 ms at 10 Mbps, while median report paint was effectively flat (237.5 to 239.5 ms). The following paired test includes the smaller opening downloads. Both revisions use the same roster. #68 uses its original file boundaries and explorer script. Each cell covers 24 cold opens per build, evenly split between the first two rows and three roles. The p90 uses nearest rank. Paint is the first Chrome paint event after tab insertion, not physical screen presentation.

| Simulated link | Name median, ms | Layout median, ms | Response median, ms | Paint median, ms | Paint p90, ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| 10 Mbps, 100 ms, 4x CPU | 26 to 10 | 56.5 to 33.5 | 181 to 143.5 | 244.5 to 204 | 355 to 252 |
| 2 Mbps, 180 ms, 6x CPU | 23.5 to 12 | 44.5 to 31 | 436 to 282 | 543 to 357 | 742 to 410 |

Median paint improved for hitters, starters and relievers at both speeds. Relievers went from 274.5 to 212 ms on the faster link and 595 to 391 ms on the slower one. The 10 Mbps layout p90 rose from 71 to 76 ms. Recheck on another roster and physical hardware before generalizing.

The exporter halves the first batch for each role only when it contains at least four reports and 100,000 uncompressed bytes. Subsequent batches keep their boundaries. First downloads fell from 52,251 to 6,379 gzip bytes for hitters, 48,410 to 11,372 for starters and 76,974 to 27,035 for relievers. This adds 25 gzip bytes to the startup data and 1,342 across all reports (37 to 40 files). All 147 decoded reports agreed. Crossing the new boundary can cost one additional request per role.

To reproduce the paired trace, set `BT_OPENING_PAIR=1`, `BT_PANEL_REFERENCE=1fbc7a7` and `BT_SWITCH_ROUNDS=4` for the Chrome reportframes suite. Run once each with `BT_ROW=0` and `BT_ROW=1`. For the switchtime suite unset the reference and row, set `BT_FIRST_PAGE=1`, `BT_READY_BOARD=1` and `BT_READ_MS=350`. This compares only the two layouts on the current UI.

#### Repeat selections and timeout recovery

The layout-only test used two ten-player sessions per role and link for each layout. At 2 Mbps the smaller files shortened median ten-player sessions for every role. Repeat p90 increased from 54 to 74 ms for hitters and 90 to 143 ms for starters. At 10 Mbps the smaller files alone did not improve every journey. One reliever run had excess transfer and a multi-second wait. The original trace did not establish its cause.

A foreground tap can share an expiring background request. On timeout the selected player now retries the small file once before falling back to full scoring. A changed selection suppresses retries. Forced timeout recovery passed in Chrome, Firefox and WebKit. Invalid evidence still takes the original fallback path. The opening comparison now fails on unexpected full-role downloads.

For the focused rerun set `BT_OPENING_ROLE=Reliever` in the switchtime test above (10 Mbps by default, `BT_SLOW=1` for 2 Mbps). Four pairs using the same UI gave 277 to 316 ms for first completion with smaller files alone. To compare the full change, the loopback control also used #68 explorer.js from 1fbc7a7. Keep `BT_PANEL_REFERENCE=1fbc7a7` set for switchtime to reproduce this comparison automatically. Both builds use the current roster and serve scripts directly from loopback. No unexpected peer downloads occurred across either full comparison below.

| Paired ten-player sessions at 10 Mbps | First completion median | Repeat median / p90 | Session median |
| --- | ---: | ---: | ---: |
| Four | 386 to 329 ms | 39 / 48 to 24 / 50 ms | 6.87 to 6.10 s |
| Six | 351 to 270 ms | 17 / 30 to 17 / 53 ms | 6.06 to 5.67 s |

This test checks visibility after two animation frames. Its median in the six-pair run fell from 45 to 16 ms, but p90 rose from 48 to 168 ms. These small samples support the combined change for first completion. They do not establish consistently faster repeat tails or physical-device latency.

### Progressive metric tables

Use the December 21 roster and `BT_PANEL_REFERENCE=a8397be` with the metricstime suite. Results below use a 390 by 844 Chrome viewport with 4x CPU slowdown. Each pair covers 18 openings and 18 clears across nine of the largest reports, 473 to 577 rows. The initial measure waits two frames. The completion measure includes an additional frame after the final batch so that its layout is counted. This correction matters especially for a single large append. The longest frame column reports p90 of the longest observed interval per action. Values are ms, with the #69 baseline first.

| Strategy | Action | First screen | Complete | Longest frame p90 |
| --- | --- | ---: | ---: | ---: |
| One remaining batch | Open | 200 to 69 | 215 to 272 | 279 to 237 |
| One remaining batch | Clear | 159 to 32 | 160 to 190 | 192 to 200 |
| Up to 288 per frame | Open | 258 to 46 | 258 to 194 | 524 to 149 |
| Up to 288 per frame | Clear | 187 to 35 | 188 to 217 | 308 to 134 |

A preliminary 288-row run showed slower full completion (279 to 335 ms opening and 199 to 242 ms clearing). Treat total completion as variable. Smaller 96-row appends kept frames short but added substantially more total time. Retain native row and column semantics throughout. For more than 120 metrics on a narrow screen, show 24 rows immediately when the preceding results were empty or small. Larger existing tables keep their full height during sorting and unit changes. A new filter replaces pending work. Leaving the panel pauses it and reopening completes the current filter. No rows are excluded from the finished table.

### Dashboard role changes

On a 390 px Seattle dashboard with Chrome at 4x CPU slowdown, alternate #69 and dev in ABBA order. Each page starts with Team tools open. Select relievers, hitters, starters, all pitchers and all roles, then repeat in a different order. Compare each ordered list, `document.activeElement`, the tools disclosure and calls to `Storage.setItem`. Across 20 changes per build all names and scores agreed. The baseline lost focus and wrote storage 20 times. Dev retained focus and the open disclosure with zero writes. The filter only reuses the existing board within the current dashboard. Switching teams or saving players still rebuilds the appropriate state.

**Focus and link checks.** Rapid Firefox replay occasionally left focus on a shortcut or missed opening Dashboard settings. Isolated clicks did not reproduce it reliably. Using instant alignment for these focus transfers passed five full Firefox dashboard replays. The daily test checks the heading of the focused card. The journey suite compares all 30 dashboard handoffs at six widths with the market and checks the return position. All three engines passed.

On Compare, the selected name inherited the surrounding text color and lacked a visible link cue. On narrow screens the center of a wrapped label could hit its parent. The link now fills a continuous underlined rectangle. The access suite checks the two longest names at five widths. Chrome reported no automatic violations in 50 states. Axe could not determine every contrast ratio, including dropdowns with SVG arrows. Separate computed color tests covered 303 control appearances (minimum 6.69:1) plus the brightest end of all 30 team banners (minimum 4.92:1 for headers and shortcuts). These are targeted checks, not accessibility certification.

### Pinned team startup

A visitor who has picked a starting team or opens a team dashboard directly needs three things: available player fits, roster depth and comparisons for saved players. The existing MLB and minor league club indexes contain every scored domestic free agent. The exporter writes an optional content-addressed list of player offsets and WAR values from the same reviewed MLB records. The dashboard uses those values for depth and trade estimates without attaching incomplete FanGraphs objects to players. Saved rostered and international players request comparison data by role. If all roles are required, use the full scorer directly. A missing index or failed validation falls back to the ordinary calculation.

On the December 21 export the depth list contained 845 values and cost 5,348 gzip bytes. The two club files were 38,560 and 104,407 bytes. The extra asset pointer added 18 gzip bytes to general startup. Comparison transfers were 148,315 bytes for a team with no tracked players or with a saved free agent, 754,748 for one saved starter, 958,738 for a reliever and 780,010 for a hitter. The complete path used 2,048,551 bytes. A failed optional request can cost more than the complete path alone.

Cold loopback measurements on Chrome at 390 by 844, with Seattle pinned, fresh browser contexts and the same roster, used full, indexed, indexed, full order. The timing endpoint was two animation frames after the first dashboard fit appeared in a ready page. The control used 4a00826. Each pair below lists individual observations in ms.

| Conditions | Full | Indexed |
| --- | ---: | ---: |
| 2 Mbps, 180 ms, 6x CPU | 19,509 / 20,365 | 11,501 / 11,507 |
| 10 Mbps, 100 ms, 4x CPU | 4,788 / 5,109 | 2,981 / 2,883 |

Total encoded resource bytes fell from about 4.39 MB to 2.50 MB. This is a small simulation, not a production speed guarantee. The slower minor index took up to 800 ms, near the original 850 ms timeout. The dashboard now allows three seconds. The ordinary market keeps 850 ms. Repeat on the next roster, especially when watchlist downloads compete for bandwidth.

Run `python -B research/qa_site.py --candidate D:/BaseballTrends --check-packing --suite dashboard --suite daily --suite journey` from dev. The packing test compares every WAR pair. The dashboard test uses disposable browser storage, forces full scoring by omitting the depth pointer, and compares per-club history and rendered sections. A synthetic prior visit with no free agents exercises the entire available list. Failed integrity checks on the depth file or a club index exercise fallback. No test changes a real visit or forecast archive.

### Cold briefing navigation

Reproduction on the December 21 export: open a fresh browser at `#home/136`, select Needs and explore a position. Previously the shortcut looked for a destination panel while the full player data was still in flight. The browser logged a null element error. The needs page appeared without the observation or Back to briefing. Visiting a full-data page first masked this problem.

Complete the data dependency before saving the return point. On retry, recheck that the action still belongs to the visible dashboard. A saved forecast needs only its player's role. Market actions can use both club indexes already present. Trade watch also needs its model, which retains its existing cancel and retry behavior.

Use `python -B research/qa_site.py --candidate D:/BaseballTrends --browser chrome --suite briefinglinks --suite briefing --suite highlights`. The first suite starts each action in a new context. The second tests dated visits, market changes, the SP need and prefilled trade. The third opens a specific transaction and checks historical destinations in synthetic browser storage. No archive records are changed.

### Watchlist startup matrix

Run `python -B research/qa_site.py --candidate D:/BaseballTrends --check-packing --browser chrome --suite dashboardtime` without concurrent browser tests. The default is two pairs per scenario in alternating order. Set `BT_SWITCH_ROUNDS` from 1 to 10 to adjust the sample. The browser receives the same build with the depth pointer removed for the full-scoring control. Each fresh browser context starts with Seattle pinned. Zero roles means no saved players, two means a starter and reliever, and three adds a hitter. The test checks the complete dashboard markup and stored visit, with timing ending two animation frames after the first ready dashboard score.

December 21 roster, final three-second index timeout, 390 by 844 Chrome. Seconds are means of two observations per build. Bytes below include only the three types of comparison resources.

| Saved roles | 2 Mbps full / dev | 10 Mbps full / dev | Dev comparison bytes |
| --- | ---: | ---: | ---: |
| None | 19.69 / 12.13 | 5.62 / 3.33 | 148,315 |
| Two | 20.61 / 18.18 | 6.37 / 5.44 | 1,565,171 |
| Three | 20.06 / 20.24 | 6.40 / 6.82 | 2,048,551 |

An experiment started saved roles as soon as the domestic roster script finished. With all three roles at 10 Mbps it took 6.94 s versus 6.68 s for the full control. The last response still finished later. Moving the preference parser also left saved trade validation without a required team validator. Dropped the experiment. Storage denial, older invalid trades, exact briefing links, interrupted navigation and the forecast replay passed in all three engines after restoration. Do not infer other devices or days from these small samples.

### Long watchlists

For this separate case set `BT_RADAR=1` and `BT_SWITCH_ROUNDS=3` for the Chrome dashboardtime command below. Clear both variables before running the normal matrix. The functional and timing tests share the eight-player fixture. It deliberately places the six scored hitters before a starter and a reliever in roster order. Opening Watchlists must still restore all eight.

December 21 export, 390 by 844 viewport. Median seconds to two frames after the ready dashboard score, three pairs per speed. The control uses full scoring without the depth pointer.

| Network and CPU slowdown | Full | Visible roles | Difference |
| --- | ---: | ---: | ---: |
| 2 Mbps, 6x | 19.320 | 14.237 | 5.083 s |
| 10 Mbps, 4x | 6.174 | 5.094 | 1.080 s |

Comparison transfers fell from 2,048,551 to 780,010 encoded bytes. All 12 opens matched dashboard markup and saved observations. The faster-link candidate ranged from 4.430 to 6.099 s. This small simulation isolates a best case for longer lists. It does not resolve the three-visible-role slowdown above.

## Dated browser rehearsal

Check the latest scheduled publication from the publisher checkout with `python -B research/verify_daily.py --live --coverage --wake`. Before 07:00 Pacific only, `--before-dispatch` permits a clearly labeled check of the previous day. Record the date and completion time. If the expected morning publication is missing, investigate the scheduler and publisher before benchmarking.

Run from dev with the intended day explicit. Change the date for each rehearsal. The optional guard stops before recomputing a stale candidate. The completed source, preview and database must also agree on the run. This does not publish or capture forecasts.

```powershell
python -B research/qa_site.py --candidate D:/BaseballTrends --expect-date 2026-12-22 --check-packing --browser chrome --browser firefox --browser webkit --suite dashboard --suite briefinglinks
python -B research/qa_site.py --candidate D:/BaseballTrends --expect-date 2026-12-22 --browser chrome --suite dashboardtime
```

Run the timing command separately after functional checks finish. Compare against the full-scoring control from that same day.

### December 22 cold reports

Replayed the Release 69 paired trace on December 22 data from dev at 89a52c1. Use the reportframes commands above with `--expect-date 2026-12-22`. The control uses the #68 comparison scripts and file boundaries. Both versions use the new roster. Four alternating pairs for each of three roles at each speed and position give 12 observations per build per row below. Each candidate opened one report with no peer files and checked the selected name and score.

Times in milliseconds from tap, control to dev. Visible measures the player heading. Next measures the frame after the report tabs and heading are ready. The last column isolates time from tab insertion to that frame. Medians of independent intervals do not add up to the total median.

| Result | Mbps | Visible | Next | Next p90 | After tabs |
| --- | ---: | ---: | ---: | ---: | ---: |
| First | 10 | 78.5 to 31.5 | 358.5 to 304.5 | 423 to 324 | 122 to 120 |
| Second | 10 | 78.5 to 43.5 | 358.5 to 281.5 | 418 to 300 | 126.5 to 102 |
| First | 2 | 114.5 to 48.5 | 672.5 to 523.5 | 833 to 642 | 175 to 197.5 |
| Second | 2 | 129 to 70 | 674 to 457 | 820 to 579 | 168 to 147.5 |

The first result at 2 Mbps improved overall despite a longer final interval. Its median response arrived at 272 ms versus 431.5 ms for the control. Keep inspecting starter and reliever final layout. These are small throttled Chrome samples. Touch and actual screen presentation on physical phones remain unverified.

### December 22 pinned dashboards

Same dashboardtime settings as the December 21 matrix, with the date pinned to December 22. Seconds to the first ready score in mobile Chrome. Each of the first three rows uses the mean of two paired observations per build and speed. The last uses the median of three per build and speed, as in the earlier long-watchlist test. All 36 opens matched full scoring for markup and visit history.

| Saved lineup | 2 Mbps full to dev | 10 Mbps full to dev | Dev comparison bytes |
| --- | ---: | ---: | ---: |
| None | 21.87 to 11.84 | 6.46 to 3.75 | 147,924 |
| Starter and reliever | 22.85 to 19.76 | 6.17 to 5.41 | 1,567,104 |
| All three visible roles | 21.76 to 22.87 | 6.24 to 6.67 | 2,050,889 |
| Six hitters visible, two pitchers below | 22.56 to 16.75 | 6.70 to 5.08 | 779,633 |

The three-role path bypasses the extra indexes. It fetches the same four comparison resources as the control but determines the required roles later. At 10 Mbps the last comparison response arrived at 4.77 and 4.80 s versus 4.08 and 4.05 s. An earlier attempt at reading preferences sooner did not solve this reliably. Preserve the lower transfer paths while investigating.

### Fit panel construction

Construct Fit directly in its tab container and leave the active row pressed if it is already selected. Previously the report first inserted the Fit sections into the live detail area and then moved each one to the tab. The change leaves the heading, score and keyboard targets intact. For the isolated comparison use the same December 22 reportframes command with `BT_OPENING_PAIR` unset, `BT_PANEL_REFERENCE=89a52c1`, `BT_ROW=0` and `BT_SWITCH_ROUNDS=4`. Only explorer.js changes. Each pair uses the same roster, report layout, CSS and browser engine.

| Speed | Next frame median (ms) | Next frame p90 (ms) | After tabs median (ms) |
| --- | ---: | ---: | ---: |
| 10 Mbps | 230 to 231 | 386 to 300 | 30.5 to 29 |
| 2 Mbps | 410 to 388.5 | 599 to 452 | 45 to 35 |

Twelve cold opens per build per speed. Absolute host timing changed significantly from the earlier #68 comparison. Compare within the same run only. The 10 Mbps median was flat and p90 is sensitive to individual outliers. The immediate benefit is simpler panel construction and fewer live mutations. Actual mobile rendering still needs physical-device verification.

### Cross-browser transfer check

Run `python -B research/qa_site.py --candidate D:/BaseballTrends --expect-date 2026-12-22 --browser chrome --browser firefox --browser webkit --suite browse` with the appropriate day. The loopback server adds a unique response identifier to comparison and report files. A cached read keeps that identifier, so the test can count transfers independently of each engine's Resource Timing implementation. Identifiers exist only in local QA. The production server and site do not generate or record them. Only Chrome supplies heap samples.

The December 22 replay passed 438 selections per browser. The same row must be selected across the list, heading and score. Each browser transferred 39 report files totaling 1,990,298 encoded bytes, with zero peer files until a different comparison club was requested. All 20 skill boards and 20 sorted or filtered boards matched full scoring. Each engine separately passed 14 touch scenarios, 23 keyboard destinations and profile actions across five widths.

Playwright's private WebKit context initially produced duplicate responses on the first pass. A standalone loopback probe requesting a single gzip asset four times yielded four responses even with force-cache. A temporary non-private WebKit profile fetched it once. The browse test uses a fresh disposable WebKit profile for cache checks only, leaving independent skill pages and the other suites in private contexts. No production cache settings changed. Avoid generalizing this behavior to physical iPhones.

### Saved-player card scores

The previous dashboard waited for roster assembly to identify up to six visible players. Three visible roles then required every comparison file. Starting downloads sooner could save part of the delay, but would still transfer over 2 MB. The dashboard now asks for the number it displays.

The existing market export calls WideFit.match with the same current memberships, self-exclusion, minimum three peers and unit weights as an all-metrics dashboard. The score-only branch skips building report details. The optional content-addressed file holds a club order and rows in domestic then international roster order. Each cell stores the displayed score in integer tenths or null. Domestic free agents use the existing club indexes. The file is the same for every fan. Saved player IDs stay in the browser. This file is for card labels only. Ranking, player detail and other precision-sensitive calculations still use the existing paths.

Older exports can load by role as before. A missing or damaged score response falls back to full scoring. The local packing check recomputes scores using the detailed path on the reassembled roster. It checks current teams and rotating alternatives, plus every team for the first player in each role and level combination. December 22 matched 17,291 comparisons. The release verifier checks the content hash, team set, dimensions and allowed score range.

The first trial with `BT_ALL_ROLES=1` and two rounds compared against full scoring. Mean cold start fell from 21.18 to 13.47 s at 2 Mbps and 6.04 to 3.75 s at 10 Mbps. This is a 390 by 844 simulated Chrome viewport. Treat timing as directional. The transfer reduction is directly measurable.

#### Comparison with the previous dashboard

Set `BT_RADAR_REFERENCE=1` and `BT_SWITCH_ROUNDS=2`. Unset `BT_RADAR` and `BT_ALL_ROLES`. Run `python -B research/qa_site.py --candidate D:/BaseballTrends --expect-date 2026-12-22 --browser chrome --suite dashboardtime` alone. The previous path deletes just the radar pointer. Both builds keep the same free-agent and WAR indexes. Two alternating pairs per row per speed verified markup and visit history. Times are means in seconds to two frames after a ready score. These are simulated phone conditions.

| Visible saved players | 2 Mbps previous to new | 10 Mbps previous to new | Comparison bytes previous to new |
| --- | ---: | ---: | ---: |
| None | 12.40 to 12.72 | 3.77 to 3.90 | 147,924 to 147,924 |
| Starter | 15.58 to 14.73 | 5.02 to 4.30 | 756,958 to 428,574 |
| Starter and reliever | 19.20 to 13.84 | 5.90 to 4.23 | 1,567,104 to 428,574 |
| All three roles | 22.33 to 13.35 | 7.21 to 4.19 | 2,050,889 to 428,574 |
| Six hitters, two pitchers below | 15.96 to 13.81 | 5.16 to 4.16 | 779,633 to 428,574 |

The empty case is a negative control. Neither variant fetched the radar file. Its timing drift illustrates the uncertainty in these small samples. For three visible roles, the new dashboard removed four role downloads in exchange for one 280,650-byte file. The comparison byte totals exclude shared startup scripts.

Watchlists can open with just the directory and moves. The cross-browser dashboard test follows eight saved players, reloads Watchlists directly, checks for zero comparison requests, opens one player, returns and ranks the shortlist. The role and full-scoring handoffs remain separate.

#### Publisher overhead

Separately replayed market_index on the publisher's December 22 preview without writing any publisher files. Four builds in off/on/on/off order preserved all previous market outputs and report files byte for byte. The market build averaged 19.14 s without the score file and 27.74 s with it. The two enabled Node jobs took 26.99 and 25.52 s against the existing 90 s timeout. These measurements cover only the market build. The publisher preview produced 862,438 raw bytes and 280,685 compressed bytes for radar. The rebuilt dev candidate above produced 280,650 compressed bytes. These figures come from separate inputs. Recheck headroom on a busier market day.

#### First save and return

With no players saved, team startup skips the score file. On the next dashboard draw after a save, the browser checks the visible players again. The card request is shared while in flight. On failure it requests the required roles. The same request status and navigation safeguards used by player reports prevent late completion from reopening a page. Returning through browser history after a full Watchlists reload rebuilds the missing dashboard indexes.

The dashboard suite exercises a real first save via player search, a separate browser tab updating the shortlist, Back, a direct Watchlists reload and another Back. It compares the restored card with a fully scored reference and checks that all three role files remain deferred. The reports suite separately verifies the comparison loading and retry behavior shared with this path.

### Nonblocking saved fits

The old Back path changed the route but left Watchlists on screen while it fetched scores. A delayed request reproduced this at 320 px. A delayed cold launch also kept the player link hidden. The dashboard now renders each link immediately with a pending score. A shared request starts alongside team inputs on cold startup. Missing scores fall back to the required roles only. Each role fills in independently so one stalled response cannot delay the rest. Retry updates those slots in place, returns focus to the player and leaves the daily observation intact. A detached card cannot start a fallback or update the next view.

Run the loopback candidate with `--suite watchreturn` for a stalled card, interrupted downloads, successful role fallback, keyboard retry and navigation away. Browser routing disables HTTP caching. For timings use Chrome with `BT_RETURN_TIMING=1`. The December 22 snapshot compared with `8284594` at 390 by 844, two pairs per speed, timed Back from popstate through two frames with the player link and briefing present. These are simulated browser timings, not physical screen measurements.

| Mbps / CPU slowdown / latency | Previous card ms | New card ms | Score ready ms |
| --- | --- | --- | --- |
| 2 / 6x / 180 ms | 1595, 1461 | 53, 64 | 1427, 1426 |
| 10 / 4x / 100 ms | 474, 492 | 28, 30 | 418, 410 |

After also overlapping cold card requests, `--suite dashboardtime` with `BT_PANEL_REFERENCE=8284594`, `BT_ALL_ROLES=1` and `BT_SWITCH_ROUNDS=3` measured the following medians. All twelve starts used 428,574 comparison bytes, no role downloads and identical final markup and visit history. Script routing changes transfer accounting, so compare comparison assets separately. A small difference at 10 Mbps needs more runs before drawing conclusions.

| Mbps | Previous complete ms | Briefing ready ms | Complete ms |
| --- | --- | --- | --- |
| 2 | 13239 | 12442 | 12522 |
| 10 | 4176 | 4055 | 4102 |

### Comparison player lists

A closed Comparison players section previously scanned the roster, sorted the matches and built ten buttons on every switch. The report now shares one lookup between the expanded list and any raw comparison that needs the individuals. Indexed reports include raw bounds already. Show all appends to the existing list and moves focus to the first extra player.

The first timing pass against `431b59f` used the December 22 data and mobile Chrome at 10 Mbps, with `BT_PANEL_REFERENCE=431b59f`, `BT_FIRST_PAGE=1`, `BT_READ_MS=350`, `BT_SWITCH_ROUNDS=4` and the switchtime suite. This isolates deferral before changing Show all. Times below are median / p90 in ms. There were four first opens for each role and version, 20 repeat hitter switches and eight repeat reliever switches per version.

| Role | First complete before | First complete after | Repeat visible before | Repeat visible after | Repeat synchronous before | Repeat synchronous after |
| --- | --- | --- | --- | --- | --- | --- |
| Hitter | 375 / 378 | 380 / 386 | 50 / 52 | 44 / 57 | 36 / 41 | 32 / 40 |
| Reliever | 372 / 378 | 376 / 387 | 50 / 57 | 40 / 56 | 37 / 45 | 27 / 38 |

No misses or unexpected transfers. This sample supports reduced synchronous work. First completion and hitter repeat tails were mixed. The reports suite opens the comparison list, checks every expanded list against full scoring and checks focus and button identity after Show all.

Repeat with `BT_SLOW=1` after the Show all change, 2 Mbps and 6x CPU slowdown, same sample sizes.

| Role | First complete before | First complete after | Repeat visible before | Repeat visible after | Repeat complete before | Repeat complete after |
| --- | --- | --- | --- | --- | --- | --- |
| Hitter | 350 / 374 | 298 / 369 | 79 / 99 | 80 / 106 | 86 / 469 | 85 / 460 |
| Reliever | 440 / 449 | 435 / 456 | 69 / 95 | 70 / 95 | 299 / 504 | 287 / 484 |

No misses or extra transfers. First reliever name visibility ranged from 96 to 362 ms in the candidate. With four observations, startup timing could dominate that comparison. Keep the list change for reduced work on the default path and keyboard continuity. A consistent improvement to first-open speed has not been established.

### Mobile Fit typography and layout

The first reliever tap sometimes waited several frames. The default-board timing diagnostic in the reportframes suite (`BT_PAUSE_PAIR=1`, `BT_OPENING_ROLE=Reliever`, `BT_SLOW=1`, four rounds) keeps throttling through startup and compares immediate selection with a one-second pause. Median layout time was 164 and 179.5 ms respectively. The pause did not resolve the work after the comparison arrived. Timing of the first animation frame varied even when Chrome had recorded an earlier Paint event. Neither signal measures physical screen presentation.

The main-thread timeline showed substantial layout work after the tabs appeared. An isolated stacked block layout gave mixed results, so the grid stays. In a local diagnostic only, one uniform size and weight reduced layout time but erased visual hierarchy. The narrow Fit panel now reuses sizes and weights already present on the ranked board for controls, captions, headings and highlighted comparison values. The main scores keep their larger type, and the desktop rules are unchanged.

To compare the actual stylesheets on the same candidate use the Chrome reportframes suite with `BT_STYLE_PAIR=1`, `BT_PANEL_REFERENCE=bf74a61` and `BT_SWITCH_ROUNDS=4`. The browser routes only ballpark.css and releases interception before the timed request. Each role starts on its filtered board at 390 by 844. The first report is cold. Each speed includes 12 pairs across hitters, starters and relievers in alternating order on December 22 data. Timings in ms, old to new.

| Connection | Layout median | Tabs to next frame median | Tap to next frame median | Tap to next frame p90 | Tap to first visible name median |
| --- | --- | --- | --- | --- | --- |
| 10 Mbps, 4x CPU slowdown | 76.5 to 34 | 95.5 to 52.5 | 273.5 to 222 | 324 to 250 | 30.5 to 30 |
| 2 Mbps, 6x CPU slowdown | 124 to 62.5 | 185.5 to 107 | 482.5 to 408 | 563 to 521 | 44 to 47.5 |

Layout totals include Chrome main-thread Layout events from the tap to the frame following completion. The first visible name is tested by hit testing on a frame, independently of the complete content. These results support faster completion on this host. First-name visibility at the slower speed was slightly worse. System font availability, operating system, hardware and actual input latency may change these results.

### Enlarged dashboard text

A pinned Seattle dashboard with a long MLB name saved in each role produced 65 px of sideways scroll in a 320 px Chrome viewport when the root text size doubled. The implicit grid column could expand to the intrinsic width of its contents. The home view now uses one explicit column that can shrink below that width and allows long labels to break. No change to other Fan Desk views or scoring.

The dashboard suite covers a starter, reliever and hitter together at 320, 390 and 768 px. It checks document and card widths at 100%, 150% and 200% root text size with both disclosures open and closed. The reporttouch suite also exercises the first market report and footer at 125%, with additional 850, 851 and 1280 px widths. These checks simulate text enlargement independently of viewport zoom. Manual OS font scaling and screen-reader verification remain open.

### December 23 repeat report requests

The switchtime suite now reports application cache state immediately before selection. A downloaded file can still require decoding an individual report. Pending means an existing request was in progress, requested means the app had no retained request for that path, and role means the full comparison path was used. Browser HTTP caching is a separate layer. The local sequences read only new players on the first page, so they do not measure returning to a previously decoded player.

Two rounds of the role-by-role first page at 390 by 844 with a 350 ms reading pause produced the following medians in ms. These small samples locate delays and cannot establish general visitor behavior.

| Mbps | Role | Downloaded, n | Complete | Requested, n | Complete | Waiting for data |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 10 | Hitter | 8 | 47 | 2 | 175 | 155 |
| 10 | Reliever | 2 | 61 | 2 | 176 | 155 |
| 2 | Hitter | 8 | 71 | 2 | 429 | 387 |
| 2 | Reliever | 2 | 84 | 2 | 546 | 420 |

A separate temporary browser experiment after two consecutive same-role picks from one loaded file queued the next same-role file on the page while idle, even if other roles intervened in the board order. Each comparison used two pairs per role and speed. At 2 Mbps the median longest switch per sequence moved from 426 to 122 ms for hitters and 434 to 97 ms for relievers. At 10 Mbps those numbers were 192 to 64 and 182 to 54. Completed sequences used the same bytes. Stopping after the second pick could waste 46,118 bytes for hitters or 50,549 for relievers. A visitor who switches roles or stops early is outside the experiment. The mixed-board experiment was removed after testing. Keep the current adjacent-row rule until physical device tests and evidence of actual continuation justify a change.

### Repeat comparisons with a favorite

The cache previously evicted the first inserted file whenever a fourth file arrived. Selecting a player from an already loaded batch did not update its position. On the December 23 candidate, reading A B C A D A for a reliever therefore requested A twice. This counts application reads. The browser can still serve a repeat from HTTP cache, so the result cannot establish an equal reduction in network bytes.

Run the local candidate with `--suite revisit --suite browse` on Chrome, Firefox and WebKit. Revisit chooses players from four different files per role, validates the score and name, and checks that the last A has the original decoded object. A second pass holds an idle request for A, opens B and C, selects A while still pending and moves on to D. The late response must leave D selected. Returning to A shares the original result. Both passes require four file reads, with a maximum of three batches retained in the application cache. Random browsing separately checks repeated network transfers and comparison correctness on the whole market.
