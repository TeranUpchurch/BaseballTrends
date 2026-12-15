# A1 · Comparing two visits

The [roadmap](../ROADMAP.md) starts with the last **published day this browser viewed for this club**. It may be several days ago. The browser does not have a daily personal feed between visits.

## Observed replay

A local Chrome replay used the December 13 and 14, 2026 snapshots in order at 390 × 844. A read-only check of the [prospective archive](prospective.md) confirmed player 680573 moved from unaffiliated to Milwaukee. The December 13 transaction feed lacked his signing. The December 14 feed included it with a December 10 date. A date-only filter omitted it.

| Milwaukee MLB starters | December 13 | December 14 | Change |
|---|---:|---:|---:|
| Players | 8 | 9 | +1 |
| Current-season batters faced | 3,427 | 3,730 | +303 |
| Known WAR | 17.1 | 16.6 | −0.5 |
| Need score | 23 | 12 | −11 |
| Need rank | 24 | 29 | Five places lower |

The corrected briefing showed the Simeon Woods Richardson signing and two distinct assignments together with their original date. The added workload matched his 303 BF. The need score also depends on other teams, so a single signing cannot be credited with the entire change. Changing Target role to Hitters and reloading preserved both stored observations. Disabling browser storage left the briefing usable with a warning.

**Before measurement.** A fresh Chrome visit to My team for Seattle on the December 14 public release at 390 × 844 recorded 45 same-origin navigation and resource entries through the first visible briefing tabs. The browser reported 4,256,518 transfer bytes and 17,424,701 decoded body bytes. This single run is a reference for A2, not a performance guarantee. The screenshot stays local in the development checkout at `data/qa/a1-before.png`. Repeat with the same route, viewport, fixture and cold browser. These totals include the rest of the app.

## Data boundary

- The refresh supplies roster dates, domestic player eligibility, transaction IDs and dates, season workloads and WAR. Public forecast archives have separate eligibility and timing rules. No personal history is written to those archives.
- [FanDesk](../preview/fans.js) computes the all-role MLB top five using all metrics, active domestic free-agent IDs, the ten leading season-fit swap candidates and MLB position summaries before applying presentation filters. [Office](../preview/office.js) counts roster members but excludes prior-season performance from current workload. The score blends relative workload and production. Unknown WAR remains null and suppresses numeric need comparisons.
- [DailyBoard](../preview/daily.js) stores two observations per club locally under the existing storage key. Each comparison is bound to the club, season and formula/population version. Bump the definition when these change. A legacy observation without that context starts a fresh baseline on the first upgraded visit. A newer same-date correction replaces only the current observation. Older snapshots cannot roll it back.
- For each observation keep distinct move IDs for the last 30 days within the followed and saved scope. Compare the new feed to the prior index. An unseen earlier event counts only when the previous visit covered its club or player and date. Retain separate move IDs for the same player on the same day. Use the effective date for display. This will miss corrections older than the lookback and edits retaining the same ID.
- A new listing can reflect a coverage correction. It is insufficient evidence for a confirmed free-agency alert. Highlights keeps confirmed moves and newly observed listings distinct.

## Repeatable checks

Run `node --test research/test_daily.cjs research/test_observations.cjs` without private inputs. The synthetic two-club fixture deliberately uses independent values. For the public export, follow [development setup](development.md) and run `node research/check_briefing.cjs` and `node research/check_daily.cjs`. For a real two-day replay, serve two matching dated snapshots on the same loopback origin, visit the same team in one clean browser profile and inspect the briefing before and after a reload. Never change a published or archived day to manufacture history.

## Daily highlights

My team starts with a seven-day league overview when no club is selected or followed. The All teams picker explicitly restores that overview. The default site landing page stays on Free agents unless a visitor opts in through Team tools → Dashboard settings. Following a team alone does not pin it.

- The initial three stories prioritize watched transactions, selected-club moves and changed need scores, other followed clubs, newly available fits and emerging swap ideas. Dates, scores or ranks and stable IDs resolve ties. A player appears once in Highlights. Moves retains distinct transaction details.
- A dated free agency declaration or release can support a status label. A previously unseen player with an older event or no date is a new listing. An older transaction newly seen in the feed retains its transaction date. Unrated players remain in Free agents without a fabricated fit score.
- The first team visit uses recent events until two comparable dates exist. The complete Free agents view retains its 30-day first-visit window. A refresh more than 36 hours old gets a warning. This is a display threshold for the daily schedule. It does not change scoring or eligibility.
- Initial actions open a player profile, position need or trade proposal. If a transaction has no reachable player, the action falls back to club or league transactions. A3 will add exact filtered destinations and restoration of expanded stories and focus.

Run `node --test research/test_highlights.cjs` for deterministic ordering and date boundaries. Run `node research/check_highlights.cjs` against the local split export for a neutral start, followed-team reset, unchanged observation, saved player priority, expansion, player links and need actions at five widths. The latter uses a disposable browser profile. No production history is written.

## Briefing handoffs

The dashboard keeps the return position, expanded count and filters in the browser history entry. The dated local observations remain unchanged. Market and transaction links set the filters before rendering and select by player and role or by transaction ID. A former top-five MLB fit can surface as a confirmed signing elsewhere, even outside followed clubs. Without a dated transaction we do not infer where a player went.

Prediction changes are opt-in. The dashboard shares the player page's history requests. It compares the exact visit dates within the same archived forecast family, with no return advantage. The archive distinguishes signing and trade forecasts by row shape. It cannot identify revisions within a family. Add explicit version IDs before comparing across future public model changes.

### Browser evidence · December 15, 2026

- [Journey](../research/check_journey.cjs) checks all 30 clubs, rotating five roles including combined pitchers across six widths from 320 to 1440 px. It compares the top scores and checks Back, focus, scroll and the original role.
- [Briefing](../research/check_briefing.cjs) simulates new MLB and MiLB listings, repeated activation, a failed strategy request, retry and a prefilled deal.
- [Highlights](../research/check_highlights.cjs) replays returning visits, expanded stories, a changed need and exact transactions. Synthetic archive rows exercise a skipped day and a switch between forecast families. [History](../research/check_history.cjs) separately checks real archived forecasts.
- [Daily](../research/check_daily.cjs) checks cold loading and retry. Browser replays use disposable profiles. They do not measure whether people understand the results. That review belongs to A4.
