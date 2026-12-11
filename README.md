# Baseball Trends

## Development and releases

- `dev` is the working branch. Push changes there or open a feature-branch PR into `dev`.
- `main` is the production source. When a batch is ready, open a PR from `dev` into `main` and use a merge commit. Keep `dev` for the next batch.
- GitHub Actions checks JavaScript and Python syntax and runs the model, transaction and Python tests on pushes and pull requests. The release PR must pass **Validate site**.

Run the tests locally from the repository root with Python 3 and Node.js:

```powershell
python -B -m unittest discover -s research -p 'test_*.py'
node research/test_model.cjs
node research/test_transactions.cjs
```

The local preview uses generated `preview/current.js` and `preview/refresh.json`. The historical preview uses `preview/snapshot.js`. For a working preview on another checkout, copy these files from the local production checkout or generate them with the research scripts below and their source inputs. Tests that need the local snapshots or source caches skip when those inputs are absent. The live site has the current published data.

## Public website and daily publication

The public site is **https://baseball-trends.relaxedmuffin32.chatgpt.site**. It is hosted through Sites using its supplied HTTPS address. No domain purchase, paid hosting add-on, or paid API credential was configured. Its isolated local deployment checkout is `sites/baseball-trends`.

The December 11 design revision uses a quieter green palette, system typography, generous spacing, a small original field illustration, sticky navigation, clearer comparison cards, restrained bar animation, a loading/error state, keyboard search (`/`), skip-to-results navigation, and reduced-motion support. Apple and Linear informed the spacing and visual restraint. The implementation has no framework or external font/script dependency.

Only `research/build_public.py`'s allowlisted assets and public baseball fields are exported to `sites/baseball-trends/dist`. The exporter rejects unreviewed top-level/player fields, unexpected files, local-path patterns and common credential patterns. Data is divided into content-hashed JavaScript chunks; tests confirm it reconstructs the local snapshot exactly. Source caches, SQLite, research scripts, project documentation, credentials and Git metadata are excluded from the public root. Deployment Git uses a nonpersonal Sites identity. Repository access credentials stay in tool-session memory and hidden stdin.

Searches and calculations run locally in the visitor's browser. There are no application accounts, analytics scripts, advertising requests, forms that submit search input, private tunnels or public write endpoints. A document Content Security Policy restricts scripts and connections to the same origin; referrers are suppressed by metadata. The static hosting layer currently does not emit the optional `_headers` directives as HTTP response headers, so the verified protections are the document policy, isolated static root and file/data export checks. The hosting provider can still process normal connection/security logs. These measures reduce exposure; they cannot establish a guarantee of zero security risk or confer third-party data redistribution rights.

Anonymous HTTP checks confirmed the homepage and current refresh marker work without signing in. Requests for `/data/fit.sqlite3`, `/.git/config`, `/research/MAINTENANCE.md` and `/.env` returned 404. The hosted app loaded its complete data without console errors. Layout and interactions were checked at desktop and phone widths.

### Maintenance scheduling

**Refresh and publish Baseball Trends · Sol** runs at 7 AM America/Los_Angeles on the production machine. Each run starts a separate scheduled chat with instructions in the local `research/MAINTENANCE.md`. Routine success notifications are muted.

The computer and Codex app must be running for this local job. Site availability does not depend on the computer remaining on; only automatic updates do. The deterministic preparation command is:

```powershell
python -B research/run_daily.py
```

To validate and rebuild today's existing snapshot without fetching sources, use `python -B research/run_daily.py --reuse-current`. The model then obtains short-lived Site credentials, packages/pushes the prepared public checkout and publishes it through Sites. The run stops and reports failures rather than loosening data or privacy checks. Read `research/MAINTENANCE.md` for the exact deployment procedure. `python -B research/verify_public.py` checks anonymous access and excluded paths.

## 2026 fit explorer

Open [the current explorer](preview/index.html) in a browser. It works offline from the project folder. Search by name from any screen, browse organization rosters on September 27 or December 10, or pick a source and destination to compare systems. The market opens with each available player's best destination. Organization targets ranks the external player pool or available free agents for one chosen club. Profiles with insufficient observations can still be inspected.

**Brewers prospects for Boston** opens the December roster with the 2026 MLB Pipeline Top 30 filter, Triple-A hitters and the Plate approach profile. The ranking uses a player's chase rate, contact per swing and pulled-air rate. In ranking settings, switch the target from the full measured system to the player's level or emphasize one stat. Pipeline ranks are from the published 2026 lists. They are a discovery filter, independent of the fit calculation. [MLB Pipeline](https://www.mlb.com/prospects/2026/brewers)

The December 10 snapshot contains 641 domestic free agents with current availability evidence, including 565 qualifying season profiles. Current discovery requires an organizational roster listing, a confirmed recent acquisition, a current unsigned market listing, or a recent free-agency election/release with applicable active-status evidence. Retired, restricted and unverified historical records are excluded. Recent releases require an active MLB biography; older unconfirmed cuts are not treated as current free agents. Coverage includes affiliated minor-league releases and free-agency elections. The importer replays transactions from December 10, 2025, checks subsequent domestic moves, and reconciles reported agreements from RosterResource. Winter-league moves preserve affiliated rights. Public coverage can lag unreported, independent-league or international agreements. Every market profile links its evidence and check date. [MiLB transactions](https://www.milb.com/transactions/2026-12-10) · [RosterResource](https://www.fangraphs.com/roster-resource/free-agent-tracker?season=2027)

### Daily updates and new comparison controls

- **Red Sox free agents** opens Boston's available-player pool with level-matched comparisons. Use the level tabs to switch between MLB, Triple-A, Double-A, High-A, Single-A and Rookie. Unrated names remain searchable. Results distinguish scored players from total profiles.
- **Organization profile** switches between the overall system and acquisitions over the last 30, 90, 180 or 365 days. Acquisitions include signings, re-signings, trades, waiver claims, contract purchases and Rule 5 additions. Promotions within an organization are excluded. Players acquired and subsequently departed still describe that organization's acquisition choices. Each player contributes once per target, and the evaluated player is excluded. At least three measured contributors are required. Expand Comparison players to inspect the names and acquisition dates.
- **Combine stat groups** accepts multiple hitter or pitcher groups with adjustable weights. The default gives each group an equal share and divides that share equally among its metrics. All selected metrics must be present for the candidate and each contributor. The explanation table shows every component. Pitcher choices include each pitch's shape, velocity, extension, spin and fastball/secondary separation. Separation is the absolute difference in velocity and signed movement within the same pitcher, with at least 50 measured pitches of each type. Extension and spin from the added tracking aggregation cover Triple-A.
- **Salary & contract** displays source-reported 2026 and 2027 base salary, average annual value, contract-year type and estimate flags when available. Current free-agent pages show salary history through the performance season. Missing individual minor-league salaries remain unavailable. Payroll reports matched 963 player profiles. Salary filters and sorting use the explicitly labeled 2026 base salary. [FanGraphs payroll](https://www.fangraphs.com/roster-resource/payroll/red-sox?season=2026)
- Player filters include position, batting side, throwing hand, maximum age, sample size and reported salary. Sorting supports fit, age, name, salary and sample size. Filters combine with organization, role and performance level. Geist body text and Bricolage Grotesque headings load from Google Fonts with system-font fallbacks.

The original chat heartbeat is now paused. The standalone **Refresh and publish Baseball Trends · Sol** task described above refreshes data and republishes the public site at 7 AM America/Los_Angeles. The command below remains available for a data-only refresh.

```powershell
python -B research/refresh_daily.py
```

Each run fetches fresh rosters, transactions, market and salary reports into a separate source directory, validates them, commits database changes in a transaction, and replaces the published JavaScript snapshot atomically. A failed source download or validation preserves the published site. A kernel-backed lock prevents concurrent daily refreshes. New dated roster columns are appended, preserving prior dates. The website checks for a new published refresh and offers a Load latest roster & market button. Performance measurements retain their 2026 season until the statistical ingest is advanced separately.

To reproduce an existing daily run, pass its source directory with `--stage` and its roster date with `--date`. Explicit stage reuse reads cached responses. Normal scheduled runs always use fresh staging and retain their seven most recent completed source directories. Explicit reproducibility directories remain available. The historical tracking inputs remain in the original external cache. Rebuilding the base snapshot also requires reapplying the additional pitch traits and refreshing current membership.

```powershell
python -B research/extend_profiles.py "$env:TEMP/baseball-trends-2026"
python -B research/test_refresh.py
node research/test_model.cjs
```

### International players, current eligibility and transaction comparisons

The **International** page searches 758 current NPB/KBO profiles: 424 NPB and 334 KBO. Choose a league, source club, role and target MLB organization, then select a player to inspect percentile gaps or see all team fits. **Free agents → Free-agent market → NPB & KBO** shows the 13 currently matched, unsigned international candidates. These counts describe the December 10, 2026 snapshot, not complete international-market coverage.

- International statistics come from FanGraphs' 2026 and 2025 NPB/KBO leaderboards. The importer requests explicit `seasonstart` and `seasonend` and validates every returned `Season`. Percentiles are computed from the complete qualifying league-season-role population before current eligibility filters. Season profiles require 100 PA/BF. Hitter production, offensive value, steal activity and the available individual statistics can also be compared. Unsupported tracking measurements remain unavailable. [NPB statistics](https://www.fangraphs.com/leaders/international/npb?stats=bat&seasonstart=2026&seasonend=2026&qual=0) · [KBO statistics](https://www.fangraphs.com/leaders/international/kbo?stats=bat&seasonstart=2026&seasonend=2026&qual=0)
- NPB eligibility uses official reserve lists, the English player register, retired/released lists and declared overseas free agency. Domestic-only NPB free agency does not establish overseas availability. KBO eligibility uses the official 2027 reserve workbook and the approved free-agent tracker, including subsequent signings. Club reserve publications are dated evidence; unreported or later changes can lag these sources. Missing or ambiguous identities are excluded. Released foreign players and posted players are not automatically labeled free agents. [NPB announcements](https://npb.jp/announcement/2026/) · [NPB declared free agents](https://npb.jp/announcement/2026/fa_filed.html) · [Official KBO reserve publication](https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=12258) · [KBO market tracker](https://kbo-dashboard.co.kr/players/fa-2027/)
- Cross-league comparisons use source-league percentiles against MLB organization percentile averages. They measure resemblance without projecting MLB performance or adjusting league strength. FanGraphs' international age is labeled by its performance season. Newly signed MLB players can carry an NPB/KBO performance profile when a unique full-name, role-family and compatible-age match establishes the join; the MLB identity and current affiliation remain intact.
- Current players without a qualifying 2026 line use their qualifying 2025 profile, labeled on the player card. This snapshot has 699 domestic profiles and 123 international profiles using 2025. The full 2025 peer population supplies their percentiles, including individual-stat comparisons. Earlier players remain in reference cohorts and transaction history without reappearing in current discovery.
- **Transactions** contains 5,261 reported moves over the most recent 90 days. Filter by organization, move type, date range, role and records involving MLB clubs versus affiliate records. MLB-club records can include minor-league contracts. Select a move for its official description, destination rank, overall-system score and prior-acquisition score. The acquisition window and metric weights also affect these comparisons.
- Comparison rosters are reconstructed from the first saved roster and effective-dated transactions, with earlier transactions and move-source organizations repairing stale historical affiliation. No same-day additions enter a move's comparison group, and the evaluated player is excluded. Earlier acquisitions can include players who later departed. Completed 2026 statistics are used only for comparisons after the regular season and initial roster date. Unknown or undersampled moves remain visible without a score.
- The transaction summary reports how often the actual destination ranked in the top ten and its median rank, separately for overall systems and prior acquisitions. Its denominator includes only scored acquisitions; each player/date/destination is counted once. Organizations need three measured contributors, so the eligible destination count varies. Ties share a rank. This is retrospective similarity analysis with reconstructed membership, not logged predictions or calibrated signing probabilities.

The 7 AM Pacific standalone Sol task refreshes international eligibility and transaction-page data as well. Completed-season statistics use a separate cache; daily roster and market sources use fresh staging. The KBO reserve-notice ID and annual NPB publications require verified replacement when the league publishes a new annual list. A source-format or season-validation failure preserves the last published snapshot.

```powershell
python -B research/refresh_daily.py --date 2026-12-10 --stage data/refreshes/2026-12-10-international
python -B -m unittest discover -s research -p 'test_*.py'
node research/test_model.cjs
node research/test_transactions.cjs
```

The international source caches and prior-season statistics are under `data/`. The database passed its SQLite integrity check. Browser verification covered international browsing, its free-agent subcategory, player search and labeled fallbacks, destination/acquisition drilldowns, and the 390-pixel phone layout.

### Data and comparison details

- The site uses 2026 regular-season player statistics, 60 dated full-organizational roster responses, player bios, fielding appearances, MLB Statcast and FanGraphs leaderboards. The December membership reconciles subsequent domestic transactions because some full-roster responses retain departed players. Missing or conflicting identity and membership are treated conservatively.
- Triple-A tracking contains 671,556 regular-season pitch records from 2,223 unique completed games matched to the official schedule. Savant exports use nonoverlapping three-day windows and the Triple-A level filter. The import drops duplicate pitch keys within each window. The player pool uses the highest qualifying performance level per role family. Movement and release comparisons require 50 measured pitches of the selected type. [Savant minors search](https://baseballsavant.mlb.com/statcast-search-minors) · [Statcast field definitions](https://baseballsavant.mlb.com/csv-docs)
- Tracked hitting compares chase, contact and pulled-air rates. Triple-A direction is estimated using the batter's side and the angle of the hit coordinates around home plate. The denominator is classified and located batted balls. Hard-hit rate uses a 95 mph threshold, and barrel rate uses the tracked barrel classification. MLB quality data comes from the Savant leaderboard. Level-specific percentile cohorts keep ordinary MLB and Triple-A rates in context.
- Pitch movement compares velocity, induced vertical break and horizontal break magnitude for one pitch type. Release and spin use Triple-A measurements. MLB Stuff+, Location+ and Pitching+ come from FanGraphs' model fields. The individual stat selector exposes many more MLB measures, including the available per-pitch-type grades. [Pitch movement](https://baseballsavant.mlb.com/leaderboard/pitch-movement) · [Stuff+ primer](https://library.fangraphs.com/pitching/stuff-location-and-pitching-primer/)
- Expand a profile for season statistics, fielding positions, measured profiles and available FanGraphs metrics. Choose Individual stat to rank on height, weight, age or a season/leaderboard field. Batting and throwing hand are descriptors. Timed sprint speed is MLB-only. Stolen bases and attempts per plate appearance are available across levels. No missing tracking metric is replaced with zero.

### Rebuild the snapshot

The prepared site is in `preview/` and the indexed local database is [data/fit.sqlite3](data/fit.sqlite3). Database tables include `profiles`, `rosters`, `available`, `acquisitions`, `international_profiles`, `transactions` and `refresh_meta`. The source cache is external to the project. Reusing it reproduces the research snapshot. These commands target the documented season and market date.

```powershell
python -B research/fetch_current.py "$env:TEMP/baseball-trends-2026"
python -B research/build_current.py "$env:TEMP/baseball-trends-2026"
```

Public hosting is now available. A prospective or out-of-sample destination evaluation and any additional source licensing arrangements remain separate project work. The following notes describe the earlier 2025 model and its development plan.

## Explore the 2025 research preview

Open [the 2025 explorer](preview/2025.html) in a browser. It works from disk with no installation, API key or account. The snapshot includes 6,211 distinct players and 6,213 hitting or pitching profiles, covering MLB and affiliated Rookie ball through Triple-A.

- **Player finder** ranks organizations for a selected hitter, starter or reliever. The default chart shows ten teams. Select a bar to inspect the raw player metrics, the player's percentiles, the organization's mean percentiles and the gaps. Change the number of results or give a metric triple weight.
- **System comparison** ranks eligible players from a source organization against a target. The defaults are Milwaukee and Boston. Select a result and open that player's team rankings to explore the same comparison in reverse.
- **Free agents** uses verified elections of free agency on November 4, 2025. Seventeen players from that day's log meet the playing-time thresholds. This historical group demonstrates both searches. A current market will require dated signings, releases, elections and roster assignments. [MLB transactions](https://www.mlb.com/transactions/2025/11/04) · [MiLB transactions](https://www.milb.com/transactions)

### Milwaukee hitters against Boston

Equal weights on walks, strikeouts and isolated power produce 91 eligible Milwaukee hitters. Alexander Frias (Rookie, 88.5), Zavier Warren (Double-A, 88.4) and Brice Turang (MLB, 88.3) lead that list. Their rates are ranked against hitters at their respective levels. Those close scores give little basis for choosing one over another. They describe resemblance to Boston's system and say nothing about how soon a prospect could contribute in MLB.

Choosing MLB tracked batting changes the question to plate approach, contact and batted-ball direction among measured MLB hitters. Twelve Milwaukee hitters qualify. Jake Bauers leads at 82.2, followed by Jackson Chourio at 80.1. The selected profile determines both the metrics and the pool that supplies the organization averages.

## Definition of fit

1. Establish a season, role, comparison level and metric set. The pilot uses one 2025 level per player and role family, taking the highest level with 100 plate appearances or batters faced. A pitcher who started at least half their games at that level is classified as a starter. A two-way player can have a batting and a pitching profile.
2. Convert each rate to a percentile using the eligible players at the same level and role. Tied rates get their midpoint percentile. A higher percentile means a higher measured value, including for chase or strikeout rate. The method measures style.
3. For each organization and role, take the arithmetic mean of its eligible players' percentiles **for each metric**. Every eligible player carries equal weight. A promoted player contributes once per role family. With the season profile, a prospect's relative standing is comparable across levels, although leagues, parks, ages and quality of competition still differ. MLB tracking uses a separate MLB-only cohort.
4. For each metric, calculate the absolute gap between the player's percentile and the organization's average. Subtract the weighted mean of those gaps from 100. Remove the evaluated player from their own target average. Require at least three contributors. Both search directions call the same scoring function.

The MLB Stats API reports combined season lines for some players who appeared for multiple teams at one level. Players with ambiguous affiliations remain searchable individually, but are excluded from the source-system list and from organization averages. The affiliations describe the 2025 season. A dated roster feed would also include signings who have yet to appear and assign traded players to the right organization on each date. [MLB season stats sample](https://statsapi.mlb.com/api/v1/stats?stats=season&group=hitting&sportIds=11&season=2025&playerPool=ALL&limit=2) · [2025 Triple-A parent organizations](https://statsapi.mlb.com/api/v1/teams?sportId=11&season=2025)

## Metrics and coverage

| Profile | Available in the explorer | Scope and interpretation |
| --- | --- | --- |
| Hitting season stats | Walks and strikeouts per plate appearance, isolated power | All six levels, including MLB. These outcomes allow a common baseline across systems. |
| Tracked batting | Chase rate, contact per swing (one minus whiff rate), pulled airborne balls per batted ball | 460 MLB hitters with all three measurements. Direction data requires at least 50 batted-ball events. Pulled air includes pulled fly balls, liners and popups. [Savant custom leaderboard](https://baseballsavant.mlb.com/leaderboard/custom) · [Batted-ball leaderboard](https://baseballsavant.mlb.com/leaderboard/batted-ball) |
| Pitching season stats | Walks, strikeouts and home runs per batter faced | All six levels. Compare starters to starter profiles and relievers to reliever profiles. |
| MLB pitch shape | Velocity, induced vertical break and horizontal break magnitude for the selected pitch type | 523 MLB pitchers have at least one qualifying pitch type. A pitch requires 50 throws, and each comparison uses the same pitch type and pitcher role. Horizontal break is an unsigned magnitude. [Pitch movement](https://baseballsavant.mlb.com/leaderboard/pitch-movement) |
| Extension | Planned from measured release extension, in feet | The 2025 custom leaderboard export tested here returned blanks. The CSV field guide and minor-league search document pitch-level extension. Aggregate measured rows by pitcher and pitch type, check completeness, and verify against published player examples. [Field guide](https://baseballsavant.mlb.com/csv-docs) · [Minor-league search](https://baseballsavant.mlb.com/statcast-search-minors) |
| Stuff+ | Planned as a source- and model-version-specific pitch quality metric | Evaluate provider access, level and season coverage, and rights to display scores. Track pitch counts and avoid counting its component traits twice in a blended score. [FanGraphs model primer](https://library.fangraphs.com/pitching/stuff-location-and-pitching-primer/) |

For minor-league tracking, Savant documents full Triple-A game coverage beginning in 2023, narrower Triple-A coverage in 2022, and Florida State League tracking beginning in 2021. Individual fields can still be missing. The next tracking pilot should use one full Triple-A season, audit valid pitches and batted balls by park and team, and reconcile a handful of players against Savant. Track both the number of opportunities observed and the number eligible. Comparing Single-A players from tracked parks to complete systems would otherwise favor organizations with instrumented affiliates. [Savant coverage](https://baseballsavant.mlb.com/statcast-search-minors) · [MLB's comparison of minor- and major-league coverage](https://www.mlb.com/amp/news/minor-league-statcast-data-compared-to-mlb.html)

## From research preview to maintained website

| Stage | Implementation | Acceptance check |
| --- | --- | --- |
| Historical explorer | Completed locally. Indexed player IDs, precomputed player percentiles and compact data served with the page. The browser averages eligible profiles once per query and renders selectable bars. | The same player/target pair gets the same score in either search direction with the same settings. |
| Roster and market database | Import player IDs, season-specific affiliates and dated roster/status intervals into SQLite. Store each source URL, retrieval time and version. Keep date of membership separate from date of performance. Include players with insufficient stats as searchable roster entries. Refresh incoming releases or a licensed in-season feed in staging, validate, then activate atomically. | A promotion keeps one player identity. A trade moves the player on its effective date. A signing removes them from the free-agent pool. A player missing from a roster is marked unknown until a transaction resolves it. |
| Advanced minor-league coverage | Add pitch-level Triple-A data first. Persist metric values, units, denominators, eligible peer counts and coverage by level, venue, pitch type, role and season. Add direction, extension and missing-pitch handling. Explore a licensed feed for remaining levels. | Common-metric comparisons use consistent cohorts across teams. Sparse samples display a coverage explanation. Tracked and basic scores are clearly distinguishable. |
| User controls and validation | Add date and level selectors, MLB-only versus whole-system target, category weights, shareable URLs and time-window selection. Test how changing cutoffs and weighting MLB or farm players alters the top ten. Add park or league adjustments where empirical testing warrants them. | A shared URL restores the evidence behind the chart. Validate ranking speed and layout on a phone. Quantify rank stability across splits of a season. |
| Test destination prediction | Freeze profiles and rosters before each historical free-agent signing or trade. Rank all eligible destinations using only pre-event information. Keep re-signings separate. Compare top-5/top-10 hit rates and mean reciprocal rank against random and prior team acquisition frequencies, using a later offseason for the final test. | Publish the sample sizes and out-of-sample results for trades and free agency separately. A probability display requires an independently calibrated and evaluated destination model. |
| Public release | Confirm permissions for storage, refresh and public display of each feed. Cache versioned results from the database with indexes on player, target organization, season, role and model. A licensed provider may help if freshness or lower-level coverage is essential. | Reproducible imports, source dates in the UI, tested recovery from a failed refresh and a documented update cadence. [MLB terms](https://www.mlb.com/official-information/terms-of-use) · [Sportradar player profile](https://developer.sportradar.com/baseball/v7/reference/mlb-player-profile) |

### Reproduction

The explorer includes a prepared local snapshot. To rebuild it, run the following from the project folder with a recent Python 3. The script downloads missing files into the directory provided. Rebuild from the same cached responses to reproduce the same results.

```powershell
python research/build_preview.py "$env:TEMP/baseball-trends-2025" --fetch
```

The separate [Retrosheet pilot](research/fit_pilot.py) also uses organization mean percentiles. It averages MLB-only team stints with at least 100 plate appearances and checks seven underlying counts against all 30 teams' totals. This offers an independent baseline with a different population from the whole-system preview. Supply the [2025 season ZIP](https://www.retrosheet.org/downloads/2025/2025csvs.zip) as the first argument.

```powershell
python research/fit_pilot.py "C:/path/to/2025csvs.zip" --player "Steven Kwan" --top 10
```

The information used here was obtained free of charge from and is copyrighted by Retrosheet. Interested parties may contact Retrosheet at "www.retrosheet.org". This notice applies to the Retrosheet pilot. The browser snapshot uses MLB and Baseball Savant.
