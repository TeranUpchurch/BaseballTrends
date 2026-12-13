# Local development

Run the [standard checks](../README.md#development) before pushing. The standard command checks whitespace and JavaScript and Python syntax, then runs the unit tests. Tests that need a local snapshot or cached league pages skip if those inputs are missing.

For broader interaction coverage, run `node research/check_flows.cjs` with the local preview on port 53324. Add `--live` to check production. After release, `node research/check_startup.cjs` aborts one data file in a private browser context and confirms a retry restores the market. These optional checks run locally.

## Preview with existing data

Copy the generated `preview/current.js` and `preview/refresh.json` from a trusted working checkout. Use matching files from one refresh. The optional historical `preview/2025.html` also requires `preview/snapshot.js`. The Git repository intentionally omits generated data. For source preparation see [Data lifecycle](../PROJECT.md#data-lifecycle).

```powershell
python -B -m http.server 53324 --bind 127.0.0.1 --directory preview
```

## Browser checks

Open [the local explorer](http://127.0.0.1:53324/). The `/` key focuses player search. In another terminal, optionally install the local test driver and run the browser checks using installed Chrome.

```powershell
npm install --prefix data/qa --no-save --no-package-lock --ignore-scripts --no-audit --no-fund playwright-core
node research/check_ui.cjs
node research/check_fans.cjs
node research/check_winter.cjs
node research/check_strategy.cjs
```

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
