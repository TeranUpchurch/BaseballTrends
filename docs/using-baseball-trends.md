# Using Baseball Trends

[Open Baseball Trends](https://baseballtrends.pages.dev/) · [Project guide](../PROJECT.md) · [Workflow](../AGENTS.md)

Baseball Trends compares player tendencies with the percentile averages of all 30 MLB organizations. Explore free agents, search a player, compare farm systems, or see how a recent acquisition lined up with its destination. Every score has a metric breakdown. The project measures similarity. A score of 90 means a ten-point average percentile gap and says nothing about the probability of a signing.

Open [My team](https://baseballtrends.pages.dev/#home), choose a club and select a role under **Available MLB fits**. **See full ranking** opens that club’s free agents with the same role. Select a player, then **Closest match** or **Biggest difference** to open a category. Switch between **Stats** and **Percentiles** in Fit or All metrics. Use All metrics to search for a specific stat. Gaps between rates use percentage points.

**On your radar** offers **Check prediction changes** after a saved player appears on two visits to the same team's dashboard. It compares first picks on those two dates with the return bonus off. The dashboard skips missing dates, different model versions and switches between trade and signing forecasts. Open a result to see the player's prediction history.

Choose **All teams** for recent moves or **Free-agent fits**. Narrow to followed clubs, saved players, MLB or MiLB. Fits require 100 PA or BF and ten shared metrics with at least three contributors each. Open a fit to see its calculation. Use Back to return to that card.

To compare historical rosters, select a **Roster date**, filter the list and open a player. **Compare** keeps that roster date. With two players selected you can change the date or club and inspect the results. The date changes team membership and comparison groups. Performance lines still show their own seasons. The top search always opens the latest roster.

Back and Forward restore up to 60 recent boards in the open tab, including the selected player, filters and comparison. Reloading clears this temporary history. Use Copy link in Compare to share a specific comparison.

From a current roster, open **Team tools → Player development**. Change player type, level, skill, starting percentile or history. The address includes your club and filters. Fewer than four matched transitions leave the estimate blank. Back returns to Team tools.

In **Team tendencies → Acquisitions**, select a trait to compare clubs and find players near that percentile. The historical averages describe past moves. Expand the evidence note for limitations. In **International → Fit**, choose a league to find the closest same-season profile.

**Daily briefing** opens on Highlights with up to three updates and a Show more button when there are additional stories. Saved player moves come first. Open a story to inspect the exact move, player fit, dated position need or Trade watch candidate. Choose **Try deal** to load the proposed swap. **Back to briefing** returns to the same story and filters. New listing means the player appeared in the available pool. An earlier transaction date may reflect a late report. Use [All teams](https://baseballtrends.pages.dev/#home/league) to return to the league overview even if you follow a club.

Moves shows transactions for the selected feed. Free agents ranks new domestic listings by all-metric fit and offers MLB and MiLB filters. Trade ideas highlights players who entered or climbed the top ten since the last visit. Needs compares rounded scores across the nine positions, ordered by the size of the change. Open a position for its roster or try a proposed swap in the simulator.

On first use, Free agents shows dated entries from the last 30 days. After another snapshot, a newly listed player may reflect a data correction. Trade ideas uses one hypothetical swap per club from Trade Partners, including season fit, positional gaps and value balance. These are scenarios, not reports that a club is shopping a player. Needs uses current MLB primary positions and season workload and WAR relative to other clubs. A change elsewhere can move a score. Dashboard settings can reset these comparisons.

**Moves** shows moves for your club, saved players or all followed teams and saved players. Open a player’s update for transaction details. The dashboard compares the all-role top five with your previous visit on a different data date. Rank changes can reflect a change in availability or in the club’s player mix. Use **Team tools → Dashboard settings** to open that team on startup or reset its comparison history. Preferences stay in this browser.

Use **+ Shortlist** on a player profile to keep it in this browser. Choose **Shortlist** to re-rank your saved players against any club. Select **Export CSV** for the complete filtered ranking. On the result list, arrow keys move focus and Enter opens the focused player or organization.

[Player fits](https://baseballtrends.pages.dev/#player) starts with all measured metrics. Switch profiles, adjust category weights or choose a chart style. On [Predictions](https://baseballtrends.pages.dev/#predictions), select Trade scenarios and a destination to rank potential acquisitions. See [research, accuracy and limitations](winter.md).

[Team tendencies](https://baseballtrends.pages.dev/#strategy) compares acquisitions against other movers. Explore draft tendencies, prospect and MLB trade watchlists, projected depth and contracts. See [data coverage, backtests and reproduction](tendencies.md).

[Development fits](https://baseballtrends.pages.dev/#growth) compares individual skills and player types. [Ballpark fit](https://baseballtrends.pages.dev/#parks) breaks down contact by direction and launch angle. Explore the [July trade replay](https://baseballtrends.pages.dev/#deadline) and read the [methods and limitations](lab.md).

On **Player fits**, click a club in the chart or list to keep comparing it as you change players or re-rank. **Follow #1** goes back to each player's best fit. Searching from a player profile carries the detail tab and compatible ranking settings into the next profile. A new role or an unavailable metric starts with **All metrics**. Back restores the earlier comparison within the tab.

Choose a park and search for another hitter to compare them in the same stadium. Back, Forward and reload restore each ballpark view’s source, direction, launch angle, positioning, markers and ranking. **Sort by TB/100** switches to total bases above or below average per 100 balls in play. **Sort by HRs** switches back to adjusted home runs. That replay needs unfiltered MLB contact with HR data. **Follow #1** returns to the leading park as the ranking changes.

The current tab remembers selected parks and club rankings, sorting preferences and fielder display options on reload. An explicit receiving club in a trade or prediction takes priority. The study preference record contains no names, searches or player IDs.

[Pitch & swing changes](https://baseballtrends.pages.dev/#mechanics) shows before-and-after records for offseason arrivals. Ballpark fit includes a home-defense overlay and a doubles comparison. Read the [research plan and validation](positioning.md).

[Pitcher projections](https://baseballtrends.pages.dev/#transform) compares 2027 pitch shape, usage and effectiveness across 30 clubs with historical prediction ranges. See [backtests and assumptions](transform.md). The All metrics shortcut sits above the player fit chart.

On the development dashboard, **Free agents** includes new listings and players available again after a later release or declaration. A player must still be available on the current snapshot. If the event date is the same as your previous visit, a player already on that list stays out of the new results.

In the development build, Watchlists, the trade simulator, Pitcher projections, Development fits and Ballpark fit have keyboard shortcuts for player search. Use the up or down arrow to move through matches. Once a result has focus, Home and End go to the first and last matches. Enter chooses a player. Escape clears the search. Adding a player by keyboard returns focus to that same watchlist or trade search.

Press / to search for a player, team, stat or tool. Try **BOS needs**, **Boston scouting grades**, **trades** or **spray chart**. On Stat search, sort with numeric headers or the mobile results menu. Select an applied filter by the results count to remove it.

## Follow a team and build a trade

- [Teams → My team](https://baseballtrends.pages.dev/#home) lets you follow several clubs. Check recent moves and compare the team's full system with available MLB players or players you saved. The counts describe profiles by performance level, not the active roster size.
- [Players → Watchlists](https://baseballtrends.pages.dev/#watch) includes your existing shortlist. Create named lists, search for players and read their recent transactions. Use Rank shortlist to compare the original shortlist across teams.
- [Moves → Trade simulator](https://baseballtrends.pages.dev/#trade) supports multi-player deals and one saved scenario. Select each team and add players by name or position. Switch levels to include minor leaguers. A saved scenario can be loaded only if the players still belong to those teams.

Scores use equal-weight season metrics against each receiving system before the deal. Each side's WAR and base salary changes use incoming minus outgoing totals from the displayed season. Missing values stay unknown. Editable control, pay, production and prospect assumptions drive a separate surplus estimate. Historical margins give context for each side. They cannot measure acceptance odds. See [the model, backtests and roadmap](trades.md).

Use [Team needs](https://baseballtrends.pages.dev/#needs) to compare positions, [Team control](https://baseballtrends.pages.dev/#control) to review contract windows, and [Trade partners](https://baseballtrends.pages.dev/#partners) to open a suggested swap in the simulator.

Preferences, player IDs, list names and trade selections stay in browser storage. Clearing site data removes them. Updates come from the published snapshot when you visit.

## Find a player by skill

Try **Mariners free agents**, **OPS**, **WAR**, **95 mph** or **free agent power bats** in the top search. On the MLB market, combine a position, a skill and a team. **More filters** includes a projected annual pay cap. Players with missing projections are excluded when you set a cap.

[Stat search](https://baseballtrends.pages.dev/#finder) offers editable quick searches and MLB leaderboards. Select **Copy search link** to share a live query. See [fan workflows, research and sample rules](fan-search.md).

## Share a comparison or trade

Choose two players in Head-to-head, select the comparison club and adjust **Rank by**. **Copy comparison link** includes the displayed club, player roles, roster date, scope, acquisition window and weights. **Download card** saves an accessible SVG with the two scores, performance seasons, samples and a link to reopen the comparison. The link uses the latest available performance data. Past roster dates only change the comparison rosters. An unavailable date, profile or metric requires a new comparison.

In Trade simulator, **Copy trade link** shares up to 12 players per team, the price per WAR, prospect outlook and retention percentages. Manual values and custom contract terms stay private and disable sharing. A viewer uses current valuations and must explicitly save the trade to keep it. Changed ownership, missing players and invalid settings prevent loading. A link can be read by anyone who receives it. It excludes browser preferences, watchlists, search history and private edits.

## Compare and rank

On [Free agents](https://baseballtrends.pages.dev/#market), choose a team directly in **Rank free agents for**. **Sort by** supports projected contract, annual value, projected WAR, observed WAR, salary, age, sample size and role-specific statistics. Missing values sort last. The contract estimate multiplies FanGraphs crowd median years by median annual value. See [FanGraphs’ tracker guide](https://blogs.fangraphs.com/the-2027-free-agent-tracker-is-here/).

Open [Head-to-head](https://baseballtrends.pages.dev/#compare) or select **Compare** on a player profile. Search twice or pick saved players. Leave the club blank to find the highest mean fit among teams that score both players. Select a specific club to see its results, even with partial coverage. Club history uses a fixed performance profile and dated membership. Use the **Trends** tab on a scored player for single-player history.

Choose **Rank by stat group** for one profile or **Mix stat groups** to blend several. Group weights set their relative shares. **Weights & scope** changes individual stat weights within each group. For example, select Hitters and combine Plate approach with Batted ball quality. Pitchers have separate MLB and Triple-A mixes because some sources have different coverage.
