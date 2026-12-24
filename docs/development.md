# Local development

Run the [standard checks](../README.md#development) before pushing. The standard command checks whitespace and JavaScript and Python syntax, then runs the unit tests. Tests that need a local snapshot or cached league pages skip if those inputs are missing.

For broader interaction coverage, run `node research/check_flows.cjs` with the local preview on port 53324. Add `--live` to check production. After release, `node research/check_startup.cjs` aborts one data file in a private browser context and confirms a retry restores the market. These optional checks run locally.

## Preview with existing data

Copy the generated `preview/current.js` and `preview/refresh.json` from a trusted working checkout. Use matching files from one refresh. The optional historical `preview/2025.html` also requires `preview/snapshot.js`. The Git repository intentionally omits generated data. For source preparation see [Data lifecycle](../PROJECT.md#data-lifecycle).

```powershell
python -B -m http.server 53324 --bind 127.0.0.1 --directory preview
```

Run `node research/check_profile.cjs` on loopback port 53325 for player profiles, linked club outlooks and team handoffs. It accepts the local preview or a temporary split export. Override the base URL with `BT_TEST_BASE` including the trailing slash. It uses a disposable browser profile.

## Directory pilot

The Pages export adds `/teams`, 30 club pages and up to six featured players. A two-way player gets one page with separate hitting and pitching links. IDs are stable across team changes. A profile without supported values is omitted. [Cloudflare Pages serves extensionless routes](https://developers.cloudflare.com/pages/configuration/serving-pages/) from these flat HTML files. The interactive app still uses its original hash URLs. The public allowlist, escaping and output scan apply before release.

Run `node research/check_directory.cjs` against a split export on loopback port 53325. The optional `BT_TEST_BASE` environment variable overrides the URL. The test opens HTML files directly for a local server, disables JavaScript and checks canonical links, the sitemap, navigation, keyboard focus and overflow. The December 13 fixture generated 37 pages totaling 82,873 HTML bytes. They are separate from app startup. Verify extensionless paths and sitemap on the public host after a release. Local checks cannot establish search engine inclusion.

## Ballpark outlines

The ballpark view samples the fair-territory wall of each [Statcast venue diagram](https://baseballsavant.mlb.com/site-core/images/fields/3.svg) by venue ID. The polar samples in `preview/lab.js` retain corners from a half-degree sweep simplified to about two feet of radial error. Interpolate scale corrections between five [season measurements](https://baseballsavant.mlb.com/leaderboard/statcast-park-factors?type=dimensions&year=2026) and the deepest point. These drawings are approximate. The [Fenway guide](https://www.mlb.com/redsox/ballpark/information/guide) lists 420 feet for the Triangle. The measured maximum rounds to 417. The chart does not change the underlying contact estimates.

Check new venue assignments and fence renovations before a season rollover. Run `node --test research/test_fences.cjs` and `node research/check_lab.cjs` with the local preview running for geometry, TB/100 sorting and mobile coverage.

## Browser checks

See the [December audit and reproduction notes](qa-december.md) for recent coverage and limitations.

Open [the local explorer](http://127.0.0.1:53324/). The `/` key focuses player search. In another terminal, optionally install the local test driver and run the browser checks using installed Chrome.

```powershell
npm install --prefix data/qa --no-save --no-package-lock --ignore-scripts --no-audit --no-fund playwright-core
node research/check_ui.cjs
node research/check_keyboard.cjs
node research/check_fans.cjs
node research/check_winter.cjs
node research/check_strategy.cjs
```

Run `node research/check_highlights.cjs` on the split export at port 53325 for the My team briefing.

## Market journey

Run `node research/check_journey.cjs --live` against the deployed site. The test runs in a fresh browser context, switches among 30 clubs, rotates roles and widths, and checks scores and display modes. It blocks one study request inside the browser to verify retry. Without the flag, serve a generated Pages export on loopback port 53325. The single-file preview on 53324 does not exercise lazy loading. See the [product review](refinement.md).

## Optional activity fixture

The activity counter is dormant. When enabled in the server-backed Sites build, it records one daily row with page loads, visits to the seven research sections and explicit result selections. Shortlist membership and visits to the shortlist stay private. Read `daily_activity` through the **Sites database tools** for the deployed project. Ask Codex in the owning workspace to “Show Baseball Trends daily activity for the last seven UTC days, totals by section and the busiest day.” The table is private. There is no public reporting route. A static build has no collection endpoint.

Counts describe actions, not unique people. The starting section counts once per load. Automatic highlighting of the first result does not count as a selection. Bots, retries, blocked requests and opt-outs can affect counts. We omit user IDs, IP addresses, player names, team choices, query strings and search terms from the database. The host can still process ordinary request logs. The browser honors Global Privacy Control, Do Not Track and **Privacy → Disable activity counts**. System appearance is the default. Explicit appearance and opt-out settings use local storage.

### Test activity locally

With the snapshot and optional Chrome driver present, build a test copy and start its loopback-only server.

```powershell
python -B research/activity/fixture.py
node research/activity/local.mjs
```

From a second terminal, exercise the packaged site and print the last 31 recorded days. This report contains only local test traffic. The fixture uses SQLite under ignored `data/qa` and the production request handler. It never connects to the hosted database.

```powershell
node research/check_ui.cjs --activity
node research/activity/local.mjs --report
```

## Daily dashboard and loading

Select a club in My team and press **Start here** to open its briefing on future visits to the bare site address. Press again to restore the free agent market. Following a team adds a shortcut and leaves the startup setting alone. Direct links keep their destination. Blocked browser storage leaves the button unselected and displays a warning.

[My team](https://baseballtrends.pages.dev/#home) combines a selected team's transactions, saved-player moves and changes to the five highest all-metric MLB free agent fits. The first visit starts with seven days. Later dates compare against the previous dashboard date for that club, up to the transaction history available in the snapshot. Same-day updates preserve that baseline. A newly listed transaction from an earlier date can still be found in the 7- or 30-day view. The comparison tracks the all-role board. Role filtering does not replace it.

Open **Team tools → Dashboard settings** to start on that club, switch back to the market or reset the comparison. The setting only affects visits to the root URL. Direct links still win. History is local to the browser and stores two dated observations per visited club, including top five profile keys and scores and that date's relevant move IDs. No account or background notifications.

## Export architecture

- Validate the reviewed public fields before packing. The Python exporter groups records into columns with a shape per key order, preserves missing and null fields and uses scaled integers only when exact. `preview/data.js` reconstructs ordinary records before app startup. The publisher splits oversized batches recursively. The public startup error guard prevents a partial board.
- Rankings still run in the browser from the full statistical records. A market or dashboard visit needs no forecast payload. The first prediction, model ranking or team tendency request fetches the versioned model tables together. Verify each content hash before attaching the complete set. Forecast row offsets refer to the original domestic record order. Preserve that order.
- Run `node research/check_packing.cjs` against a matching local preview and export under `data/qa/compact`. It reconstructs the entire export, including deferred studies, and compares it to the local source fixture. Run `node research/check_daily.cjs` with that folder served at loopback port 53325 or use `--live`. It uses an isolated browser with simulated previous visit data and aborts a forecast request to test recovery.
- Measure fresh browser contexts separately from reloads. Distinguish encoded resource bytes, decoded bytes and elapsed time until the first ranked row. Recheck these against the same refresh date when changing packaging.

## Local browser matrix

Use the trusted December development fixture above and Node with Playwright Core under ignored `data/qa`. Chrome uses the installed browser. To add Firefox and WebKit to the local QA folder, run from the dev checkout in PowerShell.

```powershell
npm install --prefix data/qa playwright-core@1.66.0
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path (Get-Location) 'data/qa/browsers'
node data/qa/node_modules/playwright-core/cli.js install firefox webkit
python -B research/qa_site.py --browser chrome --browser firefox --browser webkit
```

For a short replay use `python -B research/qa_site.py --browser firefox --suite navigation --suite layouts`. The default engine is Chrome. Omit the suite flags for all ten checks, including the script-free directory. Set `BT_TEST_BROWSERS_PATH` to use another local Playwright browser folder. No long-running server or publisher is required. Screenshots stay in `data/qa/layouts`. The fixture-specific tests use historical IDs and should be reviewed when refreshing the fixture. See the [cross-browser notes](qa-december.md#december-17--cross-browser-regression-checks) for limitations.

### Accessibility and directory checks

Run the directory suite locally, or use `node research/check_directory.cjs --live` for the production sitemap and clean URLs. The test disables JavaScript and verifies the stylesheet, canonical and sharing URLs, headings, first keyboard stop and viewport width.

For a local accessibility scan install the optional scanner separately. The runner injects it on loopback only. Neither the dependency nor the diagnostic report is part of the deployed site.

```powershell
npm install --prefix data/qa/access --no-save --no-package-lock --ignore-scripts --no-audit --no-fund axe-core@4.10.3
python -B research/qa_site.py --suite keyboard --suite access
python -B research/qa_site.py --candidate D:/BaseballTrends --browser chrome --browser firefox --browser webkit --suite rankcontrast --suite textscale --suite metricnav
```

Review `data/qa/access/report.json` even on success. The review list identifies rules requiring human verification. The scanner checks WCAG 2.0 and 2.1 A and AA tags after proving that a deliberately unnamed test control is detected. It covers sample states, not every dialog or data combination. Repeat on physical devices with a screen reader before claiming accessibility conformance.

### Rehearse a completed publisher refresh

From the development checkout run the following with a trusted checkout that has a completed 2026 refresh, matching databases and source caches. Use the KBO approval cache with the season-specific notice and attachment (`kbo-approval-2027.html` and `kbo-approval-2027.docx`). The dev checkout also needs the season statistics cache used by the destination model.

```powershell
python -B research/qa_site.py --candidate PATH_TO_PUBLISHER --approvals data/qa --browser chrome --browser firefox --browser webkit
```

The runner checks the preview, completion marker and database against each other. It opens both SQLite databases in read-only mode, audits the existing forecast digest, rebuilds the international directory against the cached approval list and regenerates model history in temporary storage. It attaches the latest club studies and validates an in-memory offer board. It then uses the normal allowlisted public export. It does not refresh feeds, capture forecasts, write the publisher's study archive or deploy the site.

The candidate suite defaults to `affiliates`, `international`, `offers` and `history`. The December 16 run had 198 assets. It covered 765 international profiles, a trade board with 7,819 role-qualified rows, 90 archived signing forecasts and 662 archived trade forecasts. The earlier December 13 fixture remains useful for fixed historical navigation checks. Run both before release.

**Limits.** Rebuilding from an existing snapshot cannot prove that upstream downloads will succeed or that the host deployed the same build. The offer check validates inputs for a future capture. It cannot convert historical boards to prospective observations. Confirm the first actual archive after release.

### Verify a split hitter report

Use a completed publisher checkout as the read-only fixture. The following example assumes that the shell is in the separate development checkout. Substitute the local publisher path as needed.

```powershell
$publisher = "D:/BaseballTrends"
node research/check_rankmemory.cjs "$publisher/preview/current.js" ecd9b61
$env:BT_PANEL_REFERENCE = "ecd9b61"
python -B research/qa_site.py --candidate $publisher --check-packing --browser chrome --browser firefox --browser webkit --suite hitterload --suite roles --suite panels --suite peers
```

The packing check pipes the exact input snapshot directly to Node. It reconstructs deferred fields and reports the first differing path. The saved current.js alone lacks the forecast and strategy enrichment used for publication. Never use it as the expected output of a different build. The hitterload suite requires a dated domestic board with at least one scored hitter with FanGraphs data and another without it.

For paired Chrome measurements use [the switching protocol](refinement.md#switching-results-on-december-19) with the same reference above. Set BT_RANK_ONLY to 1 to substitute just metrics.js or 0 for the complete reference UI. The reference uses the same export as the candidate. Report bytes at first tabs, later player readiness and visibility separately. For a hitter-only test, set BT_HITTER_FIRST to rich or light to start on a player with or without FanGraphs measurements. Clear it to restore all roles. Run one timing job at a time.

### Compare hitter encodings

Run this from dev with the same publisher fixture as the report checks. Clear BT_PANEL_REFERENCE first so both exports use the current UI and scorer. With BT_HITTER_FIRST unset, this command alternates the ordinary and compact exports at 2 and 10 Mbps, starting on both kinds of hitter.

```powershell
$env:BT_PANEL_REFERENCE = $null
$env:BT_HITTER_FIRST = $null
$env:BT_FIRST_PAGE = "1"
$env:BT_READ_MS = "0"
$env:BT_SWITCH_ROUNDS = "4"
python -B research/qa_site.py --candidate D:/BaseballTrends --browser chrome --check-packing --plain-hitters --suite switchtime
```

The harness builds two local pages from one candidate snapshot. The reference uses the normal scaled JSON columns. Only the candidate applies compact integer offsets to supplemental hitter columns. Each trial starts a fresh Chrome process. Compare complete for the first tap, throughRich for elapsed time to the first hitter with FanGraphs fields, and sequence for all six players. A zero reading pause stresses immediate switching. Use 1200 ms for a reading pause. The hitterload suite separately checks data saver, visibility, stale callbacks, failure and retry.

### Profile time after the comparison file arrives

Run paired tests separately from functional QA. From dev, use the same export for both readers and replace the loader as well as the scorer on the reference side.

```powershell
$env:BT_COMPARE_DATA = "1"
$env:BT_PANEL_REFERENCE = "97fbc04"
$env:BT_HITTER_MATRIX = "1"
$env:BT_HITTER_FIRST = $null
$env:BT_FIRST_PAGE = "1"
$env:BT_READ_MS = "0"
$env:BT_SWITCH_ROUNDS = "4"
python -B research/qa_site.py --candidate D:/BaseballTrends --browser chrome --check-packing --suite switchtime
```

For a single scenario, set BT_HITTER_FIRST to light or rich and BT_SLOW to 1 for 2 Mbps or 0 for 10 Mbps. For a diagnostic replay set BT_TRACE_REPORT to 1. This instruments the disposable page only. The spans nest. For example, apply includes decode and scan includes sort. Use the uninstrumented results for comparisons. Clear the reference variables before running the plain encoding comparison.

For the packed percentile replay set BT_PACKED_RANKS to 1 and run the following command from the repository root.

```powershell
node research/check_rankmemory.cjs D:/BaseballTrends/preview/current.js 97fbc04
```

The script rebuilds the supplement locally and passes it to two isolated processes. It measures heap growth after ranking the first eligible free agent and after visiting every rated player. The two processes must agree on the rank digest, distribution count and retained buffer sizes. Use a reference commit that supports the compact file.

### Rehearse a dated dashboard and mobile report

In a fresh PowerShell session from dev, use the most recent verified publisher date. The date check rejects stale exports. These commands only read the publisher and use temporary browser profiles.

```powershell
$publisher = 'D:/BaseballTrends'
$day = '2026-12-23'
python -B research/qa_site.py --candidate $publisher --expect-date $day --check-packing --browser chrome --browser firefox --browser webkit --suite watchreturn --suite dashboard --suite reports
```

For a shorter check of mobile taps, multi-tab edits, keyboard navigation and in-page roster updates, use the same date and publisher. This runs locally without scheduling a publication or creating any accounts.

```powershell
python -B research/qa_site.py --candidate $publisher --expect-date $day --check-packing --browser chrome --browser firefox --browser webkit --suite firsttap --suite fantabs --suite fanfocus --suite rosterupdate
```

An interrupted response body is counted by asset type. A browser may close a pending download on navigation. Check unexpected counts alongside the browser assertions and request logs. The counter cannot identify the reason for a cancellation. Unexpected server errors still produce a traceback.

Run timing suites sequentially with other browser tests stopped. To inspect the first reliever on the default board, compare immediate selection with a one-second pause. Both runs throttle startup and require compressed data scripts.

```powershell
$env:BT_PAUSE_PAIR = '1'
$env:BT_SLOW = '1'
$env:BT_SWITCH_ROUNDS = '4'
python -B research/qa_site.py --candidate $publisher --expect-date $day --browser chrome --suite reportframes
Remove-Item Env:BT_PAUSE_PAIR, Env:BT_SLOW, Env:BT_SWITCH_ROUNDS
```

For the stylesheet comparison, use `BT_STYLE_PAIR=1` and `BT_PANEL_REFERENCE=bf74a61` instead of the pause flags. This compares only ballpark.css. For repeat switching use `--suite switchtime`, `BT_FIRST_PAGE=1` and `BT_READ_MS=350` in a fresh shell. Set `BT_SLOW=1` for the 2 Mbps run. The default is 10 Mbps.
