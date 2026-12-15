# Spending patterns and player ties

The daily private experiment keeps the existing re-signing probability. It adjusts the [rolling](vacancies.md) model's relative odds across the 29 other teams. This isolates the effect on destination ranking. A shared coach or birthplace is a proxy, never a stated player preference.

## Historical test

We retrain before each November using only earlier winters from 2021–22 onward. The 460 new-club signings in 2022–23 through 2025–26 use the same player pool, date cutoffs and salary inputs as the roster vacancy study. Lower log loss is better.

| Added signals | First | Top five | Log loss |
|---|---:|---:|---:|
| Rolling baseline | 25 | 23.48% | 3.33572 |
| Birth state | 22 | 24.78% | 3.33204 |
| Prior club and staff overlap | 24 | 23.70% | 3.33547 |
| Contract spending and term | 26 | 22.17% | 3.33122 |
| Competitive window | 26 | 23.04% | 3.33929 |
| All adjustments | 24 | 24.35% | 3.33124 |

The one extra first choice from spending is uncertain. The approximate player-clustered 95% interval for the difference spans −0.91 to +1.35 percentage points. In the latest winter the combined adjustment found 6 of 99 first choices versus 9 for rolling. Its top five improved from 27 to 32. Keep all five private.

## Inputs

- [MLB career lines](https://statsapi.mlb.com/api/v1/people?personIds=660271&hydrate=stats(group=[hitting,pitching],type=[yearByYear])) and [club staff](https://statsapi.mlb.com/api/v1/teams/111/coaches?season=2025) cover 1,998 players and 240 team seasons. Match US birth state to club location. Ignore current and future player stops. Count up to three returning staff from the previous four seasons using the departing season's staff directory. Actual winter staffing can change.
- Five documented executive moves provide a limited overlap sample. The first eligible November follows the appointment. Sources include [Harris](https://www.mlb.com/news/giants-gm-scott-harris-exits-for-tigers), [Stearns](https://www.mlb.com/mets/press-release/press-release-mets-name-david-stearns-president-of-baseball-operations), [Breslow](https://www.mlb.com/redsox/history/baseball-operations-leadership), [Bendix](https://www.mlb.com/press-release/press-release-miami-marlins-announce-peter-bendix-as-president-of-baseball-opera) and [Bloom](https://www.mlb.com/cardinals/team/front-office/chaim-bloom). Overlap does not establish a personal relationship.
- From cached [RosterResource payroll records](https://www.fangraphs.com/roster-resource/payroll/red-sox), use dated free-agent contracts in the three years before November 1. Identify each page's club by the most frequent signing team ID. Sum annual values on a log scale and shrink typical duration toward two years. Interact both with projected salary. Only deals still represented on each season page count, which can overrepresent longer contracts.
- Combine season wins and previous wins at 70/30, and measure the year-over-year change. The first season has neutral change. Interact each with player quality. Fit conditional logistic adjustments with ridge 0.25 and fixed rolling scores.

## Reproduce

Run `python -B research/collect_ties.py` then `python -B research/fit_preferences.py` with NumPy and the existing seasonal caches. The publisher needs only the frozen numeric preferences file in the ignored history directory. Each daily capture saves `preferences-v1` with matched controls to the private database and updates `data/preferences-report.md`. Only later outcomes count toward prospective accuracy.
