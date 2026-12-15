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
- A new listing can reflect a coverage correction. It is insufficient evidence for a confirmed free-agency alert. A2 should keep confirmed moves and newly observed listings distinct.

## Repeatable checks

Run `node --test research/test_daily.cjs research/test_observations.cjs` without private inputs. The synthetic two-club fixture deliberately uses independent values. For the public export, follow [development setup](development.md) and run `node research/check_briefing.cjs` and `node research/check_daily.cjs`. For a real two-day replay, serve two matching dated snapshots on the same loopback origin, visit the same team in one clean browser profile and inspect the briefing before and after a reload. Never change a published or archived day to manufacture history.
