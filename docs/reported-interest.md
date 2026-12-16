# C2 · Does reported interest improve destination rankings?

**Decision · Keep the baseball-only forecast.** Doubling the relative odds of named external clubs gained one first choice across 23 signings. The gain came entirely from one winter. Neither sensitivity check repeated it.

## Historical pilot

Start with the [locked ranking cases](ranking.md), using Combined for all signings and Pressure for July buyers. Freeze the five highest projected annual salaries per winter including ties before exclusions. Omit missing prices from selection. Of 24 cases, one had signed by November 25. Retain the 17 eligible cases without a qualifying link. This tests a conditional update to an earlier forecast, with other inputs held fixed.

| External odds multiplier | First | Top five | Mean rank | Log loss ↓ |
| --- | ---: | ---: | ---: | ---: |
| 1× | 4/23 | 12/23 | 6.957 | 2.92171 |
| 1.5× | 4/23 | 12/23 | 6.913 | 2.89806 |
| 2× primary | 5/23 | 12/23 | 6.870 | 2.88329 |
| 4× | 4/23 | 12/23 | 6.913 | 2.85578 |

| November | Linked / eligible | First before → after | Log loss before → after |
| --- | ---: | ---: | ---: |
| 2022 | 1/5 | 1 → 1 | 2.98905 → 2.98905 |
| 2023 | 1/5 | 0 → 1 | 3.03453 → 2.91007 |
| 2024 | 1/7 | 1 → 1 | 2.98516 → 2.93492 |
| 2025 | 3/6 | 2 → 2 | 2.69757 → 2.71260 |

Two of six linked players went to a named external club. Count a club once per player regardless of repeated mentions. Rescale external probabilities back to their original total so the return probability stays fixed. For trades all buyers are external.

**July 1 coverage failed.** The limited search yielded zero usable links for 449 deadline buyers. The unchanged 22 first choices and 102 top-five picks provide no estimate of effectiveness. A separate [July 19, 2024 example](https://www.mlb.com/video/dodgers-interested-in-tarik-skubal-jazz-chisholm) moved the eventual buyer from third to fourth using the frozen July forecast. The later report never enters the July 1 test.

## Evidence boundary

Reviewed dated reporting by hand. Include named interest, consideration, scheduled or completed meetings. Exclude suggested fits, unnamed clubs, rolling trackers and known later revisions. Examples include [a meeting](https://www.mlb.com/news/aaron-judge-meeting-with-giants), [reported pursuit](https://www.mlb.com/amp/news/dodgers-offseason-plans-come-into-focus.html), [multiple meetings](https://www.mlb.com/news/juan-soto-free-agency-inside-look), [suitors](https://www.mlb.com/amp/news/bo-bichette-free-agency-rumors-interested-teams.html) and [reported interest](https://www.mlb.com/phillies/news/phillies-free-agent-rumors-with-kyle-schwarber-and-j-t-realmuto).

Search visibility, known outcomes, unverified historical edits, price timing and missing agreement dates can all bias this retrospective review. A missing link means unknown. No historical article versions were available to certify publication-time content. No automated collection or distribution of reports. Review [MLB terms](https://www.mlb.com/official-information/terms-of-use) and obtain explicit rights before building a feed.

## Local reproduction

Run `python -B research/interest_replay.py` with NumPy, the original season and transaction caches, `ranking-inputs-cbb5edd37e6e.npz` and the private manual review in `data/backtest/history/interest-review.json`. Result `interest-v1-6bf09d5734ee.json` includes the review digest. Exact reproduction requires those private inputs. The public test suite uses synthetic fixtures.

The review contains scope `manual-private`, an array of links and an array called `closed` for known agreements before official moves. Each record requires player ID, source attribution, URL and ISO day. Use the latest known edit day for links and earliest agreement day for closures. Links also require external MLB club IDs in `clubs`. Reviewers must verify timing and provenance manually. The program validates shape and cutoff dates only. Keep source text, private inputs and individual forecasts out of Git and the site.
