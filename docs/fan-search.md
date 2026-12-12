# Common fan questions

The public site has no search telemetry. These workflows are hypotheses drawn from public baseball tools and reporting. They are not a list of measured search frequencies.

| Question | Try it | What to check |
| --- | --- | --- |
| Who can help my team? | Type a club plus “free agents” in the top search. Choose a role or position, a skill and a spending limit. | A player's 0–100 fit describes statistical similarity. The Predictions page estimates where players might land. |
| Can we afford a starter? | Choose Starters and open More filters. Set projected annual pay in millions or sort by lowest projected AAV. | AAV is the crowd estimate per year. The 2026 salary filter is historical. A cap excludes missing projections. Uncapped lists put unknown values last when sorting on them. |
| Who is hitting the ball hard? | [Available MLB power bats](https://baseballtrends.pages.dev/#finder/barrel-free) starts at 10% barrels and 45% hard hits. | Change either limit. The search reports both the count of matches and the number with every selected measurement. |
| Who throws hard and gets strikeouts? | [Power arms](https://baseballtrends.pages.dev/#finder/heat) starts at 95 mph FBv and 25% strikeouts. | The [MiLB extension search](https://baseballtrends.pages.dev/#finder/power) requires 7 feet and 90 mph in the same tracked line. The current minor league tracking coverage is Triple-A. |
| Who leads in a particular stat? | Type [OPS](https://baseballtrends.pages.dev/#finder/ops), [ERA](https://baseballtrends.pages.dev/#finder/era), HR, WAR, wRC+, steals or FBv. Choose a player pool, then copy the search link. | The rate boards for AVG, OPS and wRC+ start at 100 PA. ERA, WHIP and FIP start at 100 BF. Those limits are editable. These explorer lists can include labeled prior-season fallbacks and use the available player pool, so they differ from official qualified leaderboards. |

## Design evidence

- [MLB's needs by club](https://www.mlb.com/news/where-every-mlb-team-starts-2026-2027-offseason) and [FanGraphs' tracker guide](https://blogs.fangraphs.com/the-2027-free-agent-tracker-is-here/) motivated team-first entry, eligibility, position, contract and value controls.
- [MLB's breakdown by skill](https://www.mlb.com/news/mlb-free-agent-market-breakdown-2026-27) and [Savant's contact leaderboard](https://baseballsavant.mlb.com/leaderboard/statcast) informed the emphasis on barrel rate, hard contact and missing bats. The example cutoffs are our own starting points.
- [Statcast Search](https://baseballsavant.mlb.com/statcast_search) and [a fan question about custom player lists](https://www.reddit.com/r/fantasybaseball/comments/1aq2206/) informed the reusable searches. Club, level, role, sort and metric rules live in the URL fragment. A link reruns the search with the latest data. It never includes private shortlist contents or the words typed in global search.

## Maintainer checks

Keep the market and Stat search using the same thresholds in `preview/finder.js`. Missing values must fail a rule, including **Has data**. That condition accepts negative values. Preserve role, level and performance year when presenting a result. Check the landing page, one team, an available-only query, an edited link in a fresh tab and a narrow phone. Run the release checks in the README.
