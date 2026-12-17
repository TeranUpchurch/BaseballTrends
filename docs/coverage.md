# Private coverage and recovery

The daily process validates roster integrity before archiving the forecast. The optional report follows successful export validation and stays under ignored `data/coverage/YYYY-MM-DD.md` and `.json`. Reports describe locally validated inputs. A successful report does not prove a deployment reached the public host.

## Investigate a change

1. Check the date against the latest successful publisher log and `refresh.json`. Confirm that the roster, transaction coverage, performance season, latest membership and 30 clubs agree. A core conflict stops validation. Keep the last verified deployment in service.
2. Compare eligible directory profiles by role and level. Each player-role counts once. A two-way player can count twice. International rosters occupy a separate source group. Rookie league labels come from matching performance lines. Missing league evidence stays Rookie. Prior counts indicate an older performance year. An observed group does not imply a complete player profile. A missing group can reflect eligibility, sample size or unavailable data.
3. The report flags a volume decline over 20% or a coverage decline of at least ten percentage points against medians from up to seven earlier validated days in the same season. A ten-point increase in prior or unknown years also triggers review. Require at least three days with 20 profiles each. Volume alerts include vanished groups. Small samples remain visible. These are advisory thresholds, not automatic release decisions.
4. Check the affected source and rerun its documented refresh only after correcting it. For a report-only retry run `python -B research/coverage_report.py` on the publisher. It reads the existing preview and local minor league archive without a download. For a separate checkout supply `--source PATH_TO_PREVIEW/current.js` and keep output in the development checkout. The default aggregate file for that date is replaced on retry. Never edit archived forecasts.

## Rehearse a rollback

Run `python -B research/rehearse_release.py OLD/current.js NEW/current.js` from the development checkout with two dated preview files in chronological order and the optional Chrome test dependencies installed. It validates a stale transaction marker and an unexpected field as failure cases. Both must fail before writing an export. A loopback-only server then serves the older export, the replacement and the original again in one browser. The test checks dates, team count, market results, a player search, and denied private paths. It never accesses deployment credentials or a live host. See [production recovery](launch.md) for an actual release incident.

December 13 → December 15 → December 13 rehearsal on December 15, 2026 used 150 and 72 files respectively. The second input was the publisher's base preview before optional studies. The build used current development UI code on both dates. Chrome reported 17,435,624, 17,518,215 and 606,603 bytes through market readiness on local HTTP without compression. Single runs took 2,242, 1,491 and 1,409 ms. These numbers test cache reuse and isolation only. Do not infer a production speedup from differences between the snapshots. Use the [matched release measurements](refinement.md) for performance decisions.

The December 15 directory contained 8,428 discoverable profiles. The rookie group split into 1,835 DSL, 322 ACL, 306 FCL and three without a supported league label. Extension was present for 482 AAA and 522 MLB profiles. There were 968 earlier-season profiles across the directory. Two dated reports are insufficient to establish a trend.

## International roster replay

The December 16 cache contained 424 discoverable NPB profiles and 334 KBO profiles including 13 pending KBO free agents. These counts refer to players with qualifying season lines and roster evidence. They do not measure complete league rosters or permission to sign in MLB. The one NPB overseas filing matched a domestic profile and was absent from the international free-agent list.

- The [importer](../research/international.py) now reads the destination after a transfer arrow in the KBO tracker. The old parser silently chose the former club. All nine completed contracts now show signed status. Ja-wook Koo moved from Lions to Landers and Chang-ki Hong from Twins to Tigers in the replay. The other seven retained their clubs.
- The reserve workbook has 568 slots across 563 distinct name and club pairs. Keep repeated entries and the position headings in each column. Two Eagles pitchers share one Korean name and occupy two slots. For the Heroes, one reserved outfielder shares a name with a first baseman below the 100 PA cutoff. Resolve identities before applying a playing-time minimum.
- A name-only market row cannot establish which of two namesakes signed. Withhold uncertain matches, unknown destinations and conflicting statuses. The position check helps distinguish namesakes, but a change of position or a missing source ID can still limit coverage.

Run `python -B -m unittest discover -s research -p test_international.py -v` without downloads. With a dated source cache, run `compile_players` against a disposable copy of the matching snapshot. Compare IDs, clubs, eligibility, free-agent flags and ranks with the prior export. This replay changed only club or eligibility fields. In Chrome at 390 px, both players appeared under their new clubs and neither appeared under the former club. The full browser suite needs the study-enabled fixture because the base preview omits scouting studies.

### NPB identity audit

For December 16, take 2026 leaderboard rows with at least 100 PA or BF, then add previously unseen qualifying IDs from 2025. Count each source ID once. Check the following categories in order so one player cannot inflate several exclusion counts.

| First matching category | IDs |
|---|---:|
| Attached to a domestic record via international ID | 7 |
| In the international directory | 424 |
| Other normalized name overlap with an active domestic player | 9 |
| No normalized match in the active index | 27 |
| Multiple official IDs for the same name | 1 |
| Listed as retired | 2 |
| No remaining reserve evidence | 53 |
| **Total** | **523** |

The seven linked IDs had zero overlap with the directory. A name overlap alone cannot prove a domestic signing. An absent index match can mean a departure or a spelling difference. One published batting profile also matched a player listed as a pitcher. Check for two-way play before excluding anyone. Resolve uncertain cases with stable IDs and dated corroboration before adding aliases or changing availability.
