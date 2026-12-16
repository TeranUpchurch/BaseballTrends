# Does one signing change the next destination?

**Keep the existing rankings.** When similar players came off the board, our market adjustment moved more real destinations into the top five. It also made the first pick worse and assigned less probability to the actual destination on average.

## Four winters, same decisions

The primary comparison adds market pressure to the [rolling openings model](playing-time.md) among 460 players who switched teams in the winters of 2022–25. Top five counts the actual destination anywhere in the first five. Lower log loss is better.

| Signal added to openings | Correct first | Top five | Log loss |
|---|---:|---:|---:|
| None | 29 | 25.22% | 3.3279 |
| Departures less arrivals and remaining supply | 24 | 27.17% | 3.3354 |
| Departures only | 24 | 26.74% | 3.3301 |
| Similar signing fills the need | 29 | 25.00% | 3.3356 |
| Similar signing signals continuing interest | 25 | 25.65% | 3.3276 |
| Remaining supply only | 21 | 23.26% | 3.3394 |
| Departures less signings | 27 | 26.52% | 3.3321 |
| Decay signing effects by half every 14 days | 27 | 27.61% | 3.3336 |
| Same role without skill or price differences | 26 | 24.13% | 3.3313 |
| Skill similarity without contract differences | 27 | 26.30% | 3.3325 |
| Remove overlap with projected playing time | 24 | 27.17% | 3.3348 |
| Learn separate signed weights on prior winters | 25 | 23.70% | 3.3358 |

The primary model gained nine first choices and lost 14. Its paired 95% interval for the change was −4.73 to +1.52 percentage points. The top five gained nine net hits (116 to 125). Club permutations matched or exceeded the first-choice result about 63% of the time. Learning a nonnegative adjustment on past winters chose zero throughout.

The first-place decline was concentrated in deeper markets. With at least ten remaining same-role alternatives it fell from 17 to 13 of 263. With fewer alternatives it fell from 12 to 11 of 197. The 14-day variation gained one first choice in thin markets but lost three in deep markets. These splits are exploratory.

| Frozen control | First before | First after market adjustment |
|---|---:|---:|
| Rolling without openings, 460 switches | 25 | 16 |
| Openings with spending habits, 460 switches | 31 | 24 |
| Openings with multiyear frequency, 460 switches | 31 | 23 |
| Combined with openings, 552 signings including returns | 40 | 38 |

## What changed after a signing?

Start each decision day with the latest known status since October 1. Free agency declarations and releases make a player available. Signings remove them from the pool and attach them to a buyer. Trades, claims and retirements clear the free-agent status. Never infer availability from a future signing. Exclude the player being scored and all events on or after the decision date.

Match players in the same role on workload, production and three skill percentiles. Discount the match for differences in projected annual salary and term from the [affordability study](affordability.md). Allocate each unsigned substitute across buyers using relative room and payroll, with triple weight for the original club when eligible. Each substitute has one unit of demand before similarity weighting. A departure adds room, a signing fills it, and remaining alternatives compete for it. Standardize across eligible clubs and add 0.10 logit per standard deviation.

For each later switch, reverse one earlier comparable signing at a time. Put the signed player back into competition and undo the buyer's filled slot. Hold other moves and the underlying roster and payroll forecasts fixed. This isolates the new signal. It does not recreate the whole offseason.

Across 514 signing events and 6,387 comparisons covering 437 later decisions, the median change at the signing club was −0.18 percentage points. The middle 80% ranged from −0.50 to −0.03 points. The negative direction follows from the model's assumptions. It does not prove real clubs stopped shopping. Missing profiles, unreported deals and the lack of exact publication times limit inference.

## Daily research and reproduction

- The private `data/openings-report.md` adds each club's two largest positive projected gaps relative to league role capacity, recent tracked signings, remaining external forecast candidates and a leading example. The underlying depth chart is partial. This describes possible needs, not inside information. The existing `data/competition-report.md` continues its separate signing scenario comparisons.
- With the private caches and NumPy run `python -B research/market_pressure.py`. It checks all five control metrics for every comparison against the locked affordability artifact. The December 15 output `market-pressure-v1-0b7ef74baaa8.json` includes annual results, calibration, uncertainty, weights and individual scenarios. Each effect records signing date, signed player, buyer, later date, candidate, buyer shift, largest beneficiary club and its shift in percentage points.
- Keep the new variants offline. The next independent test is whether prior relationships and comparable transactions add information after controlling for available playing time and payroll.
