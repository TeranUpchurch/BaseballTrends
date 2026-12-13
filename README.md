# Baseball Trends

[Open Baseball Trends](https://baseballtrends.pages.dev/) · [Project guide](PROJECT.md) · [Workflow](AGENTS.md)

Baseball Trends compares player tendencies with the percentile averages of all 30 MLB organizations. Explore free agents, search a player, compare farm systems, or see how a recent acquisition lined up with its destination. Every score has a metric breakdown. The project measures similarity. A score of 90 means a ten-point average percentile gap and says nothing about the probability of a signing.

Use **+ Shortlist** on a player profile to keep it in this browser. Choose **Shortlist** to re-rank your saved players against any club. Select **Export CSV** for the complete filtered ranking. On the result list, arrow keys move focus and Enter opens the focused player or organization.

[Player fits](https://baseballtrends.pages.dev/#player) starts with all measured metrics. Switch profiles, adjust category weights or choose a chart style. On [Predictions](https://baseballtrends.pages.dev/#predictions), select Trade scenarios and a destination to rank potential acquisitions. See [research, accuracy and limitations](docs/winter.md).

[Team tendencies](https://baseballtrends.pages.dev/#strategy) compares acquisitions against other movers. Explore draft tendencies, prospect and MLB trade watchlists, projected depth and contracts. See [data coverage, backtests and reproduction](docs/tendencies.md).

[Development fits](https://baseballtrends.pages.dev/#growth) compares individual skills and player types. [Ballpark fit](https://baseballtrends.pages.dev/#parks) breaks down contact by direction and launch angle. Explore the [July trade replay](https://baseballtrends.pages.dev/#deadline) and read the [methods and limitations](docs/lab.md).

[Pitch & swing changes](https://baseballtrends.pages.dev/#mechanics) shows before-and-after records for offseason arrivals. Ballpark fit includes a home-defense overlay and a doubles comparison. Read the [research plan and validation](docs/positioning.md).

[Pitcher projections](https://baseballtrends.pages.dev/#transform) compares 2027 pitch shape, usage and effectiveness across 30 clubs with historical prediction ranges. See [backtests and assumptions](docs/transform.md). The All metrics shortcut sits above the player fit chart.

Press / to search for a player, team, stat or tool. Try **BOS needs**, **Boston scouting grades**, **trades** or **spray chart**. On Stat search, sort with numeric headers or the mobile results menu. Select an applied filter by the results count to remove it.

## Follow a team and build a trade

- [Teams → My team](https://baseballtrends.pages.dev/#home) lets you follow several clubs. Check recent moves and compare the team's full system with available MLB players or players you saved. The counts describe profiles by performance level, not the active roster size.
- [Players → Watchlists](https://baseballtrends.pages.dev/#watch) includes your existing shortlist. Create named lists, search for players and read their recent transactions. Use Rank shortlist to compare the original shortlist across teams.
- [Moves → Trade simulator](https://baseballtrends.pages.dev/#trade) supports multi-player deals and one saved scenario. Select each team and add players by name or position. Switch levels to include minor leaguers. A saved scenario can be loaded only if the players still belong to those teams.

Scores use equal-weight season metrics against each receiving system before the deal. Each side's WAR and base salary changes use incoming minus outgoing totals from the displayed season. Missing values stay unknown. Editable control, pay, production and prospect assumptions drive a separate surplus estimate. Historical margins give context for each side. They cannot measure acceptance odds. See [the model, backtests and roadmap](docs/trades.md).

Use [Team needs](https://baseballtrends.pages.dev/#needs) to compare positions, [Team control](https://baseballtrends.pages.dev/#control) to review contract windows, and [Trade partners](https://baseballtrends.pages.dev/#partners) to open a suggested swap in the simulator.

Preferences, player IDs, list names and trade selections stay in browser storage. Clearing site data removes them. Updates come from the published snapshot when you visit. Test these flows with `node research/check_fans.cjs` locally or add `--live` for the public deployment.

## Find a player by skill

Try **Mariners free agents**, **OPS**, **WAR**, **95 mph** or **free agent power bats** in the top search. On the MLB market, combine a position, a skill and a team. **More filters** includes a projected annual pay cap. Players with missing projections are excluded when you set a cap.

[Stat search](https://baseballtrends.pages.dev/#finder) offers editable quick searches and MLB leaderboards. Select **Copy search link** to share a live query. See [fan workflows, research and sample rules](docs/fan-search.md).

## Compare and rank

On [Free agents](https://baseballtrends.pages.dev/#market), choose a team directly in **Rank free agents for**. **Sort by** supports projected contract, annual value, projected WAR, observed WAR, salary, age, sample size and role-specific statistics. Missing values sort last. The contract estimate multiplies FanGraphs crowd median years by median annual value. See [FanGraphs’ tracker guide](https://blogs.fangraphs.com/the-2027-free-agent-tracker-is-here/).

Open [Head-to-head](https://baseballtrends.pages.dev/#compare) or select **Compare** on a player profile. Search twice or pick saved players. Leave the club blank to find the highest mean fit among teams that score both players. Select a specific club to see its results, even with partial coverage. Club history uses a fixed performance profile and dated membership. Use the **Trends** tab on a scored player for single-player history.

Choose **Rank by stat group** for one profile or **Mix stat groups** to blend several. Group weights set their relative shares. **Weights & scope** changes individual stat weights within each group. For example, select Hitters and combine Plate approach with Batted ball quality. Pitchers have separate MLB and Triple-A mixes because some sources have different coverage.

## Working on the site

Keep the daily publishing checkout on `main`. Develop in a separate checkout of `dev`. Push a tested batch to `dev` or open a PR into it. Release through a same-repository `dev` → `main` PR with **Validate site** passing. Use a merge commit and keep `dev`. Fast-forward the publisher's checkout before preparing the next publication. Publication is a separate step after merging.

The application uses plain JavaScript and Python's standard library. Use Python 3.13 and Node 24 or newer for the checks. From the repository root, run these before pushing.

```powershell
python -B research/check.py
```

For broader interaction coverage, run `node research/check_flows.cjs` with the local preview on port 53324. Add `--live` to check production. After release, `node research/check_startup.cjs` aborts one data file in a private browser context and confirms a retry restores the market. These optional checks run locally.

The command checks whitespace, JavaScript and Python syntax, and runs the unit tests. GitHub Actions runs it on pushes to `dev` and PRs to either branch, and cancels older runs for the same branch or PR. Browser tests and source downloads stay local. Tests requiring a snapshot or cached league pages skip when the files are absent.

## Preview with existing data

Copy the generated `preview/current.js` and `preview/refresh.json` from a trusted working checkout. Use matching files from one refresh. The optional historical `preview/2025.html` also requires `preview/snapshot.js`. The Git repository intentionally omits generated data. For source preparation see [Data lifecycle](PROJECT.md#data-lifecycle).

```powershell
python -B -m http.server 53324 --bind 127.0.0.1 --directory preview
```

Open [the local explorer](http://127.0.0.1:53324/). The `/` key focuses player search. In another terminal, optionally install the local test driver and run the browser checks using installed Chrome.

```powershell
npm install --prefix data/qa --no-save --no-package-lock --ignore-scripts --no-audit --no-fund playwright-core
node research/check_ui.cjs
node research/check_winter.cjs
node research/check_strategy.cjs
```

## Activity report

The optional server-backed build records one daily row with page loads, visits to the seven research sections and explicit result selections. Shortlist membership and visits to the shortlist stay private. Read `daily_activity` through the **Sites database tools** for the deployed project. Ask Codex in the owning workspace to “Show Baseball Trends daily activity for the last seven UTC days, totals by section and the busiest day.” The table is private. There is no public reporting route. A static build has no collection endpoint.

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

## Publishing

The local daily job runs at 7 AM Pacific and needs the publishing computer and Codex app running. Read [the publishing guide](docs/launch.md) for the Cloudflare Pages setup, safeguards and rollback. From the clean primary checkout of main, run `python -B research/run_daily.py` for the daily refresh or add `--reuse-current` for an existing snapshot from today. Run `python -B research/pages.py publish` to deploy to the existing public host and verify the index and data marker. Use `node research/check_ui.cjs --live` to exercise the production site in a temporary browser session.

Cloudflare hosts static files only. Activity counts and the optional Sites deployment are inactive. Keep all daily activity and publishing tools local.

Never publish the repository root. Only reviewed assets and public baseball fields enter the client export. Keep source caches, generated snapshots, databases, hosting checkouts, logs and credentials out of Git. Review source terms and redistribution permissions before expanding publication.

### Acquisition windows and Statcast search

Choose **Club profile → Recent acquisitions → Since leadership change**. Each organization gets its own start date. The comparison counts a measured player only once per club, excludes the subject and stops before the reviewed transaction day. Team trends offer the same window. The separate Moves feed only retains the last 90 days. The tenure model is based on players represented in this snapshot, so older acquisitions without a measured profile cannot contribute.

See [ownership cutoffs](docs/leadership.md) and [trade replay](docs/trade-replay.md). Review `BASEBALL` and `CONTROL` in `research/leadership.py` after a change of control. Use the effective handoff to the top baseball decision-maker, or the announcement when no effective date is given. A GM reporting to an unchanged head does not restart the clock. The initial list uses [MLB’s executive timeline](https://www.mlb.com/news/longest-tenured-mlb-general-managers) and club announcements, including [Chicago](https://www.mlb.com/press-release/press-release-jed-hoyer-succeeds-theo-epstein-with-cubs), [Milwaukee](https://www.mlb.com/news/david-stearns-steps-down-as-brewers-president-baseball-ops), [Minnesota](https://www.mlb.com/news/derek-falvey-twins-mutually-agree-to-part-ways), [the Angels](https://www.mlb.com/press-release/angels-make-leadership-change-in-baseball-operations), [the Athletics](https://www.mlb.com/news/taylor-smith-named-a-s-president-of-baseball-operations) and [Houston](https://www.mlb.com/astros/news/randy-flores-astros-general-manager). Dates are maintained manually. The daily run joins the current ledger to a one-time MLB transaction cache with each season’s affiliate mapping. Rebuild the 2006–25 archive with `python -B research/leadership.py`. Earlier records are especially sparse before 2009. Extend the archive when advancing the performance season.

Stat search uses the cached MLB and Triple-A regular-season aggregates in `data/statcast/2026`. Keep both .json.gz files on the publishing machine. Run `python -B research/statcast.py apply` to recompute tracking and tenure data locally. The daily refresh also applies both. The [Savant fields](https://baseballsavant.mlb.com/csv-docs) supply release extension across pitches and release speed on tracked FF, SI, FT and FA with movement data. The site's Statcast FBv is pitch-weighted and excludes cutters. Each needs 50 observations. [FanGraphs FBv](https://library.fangraphs.com/pitching/complete-list-pitching/) stays a separate field. Secondary splits are searchable at their actual level, with their own level and role percentiles. A rule combining plate appearances or another primary-season stat with a secondary split cannot borrow values from a different level.

See [Cloudflare hosting](docs/launch.md) for release, privacy and rollback procedures.
