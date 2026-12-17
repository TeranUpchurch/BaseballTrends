# Comparing international players

### December 17 · KBO availability

The [KBO approval notice](https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=12243) establishes eligibility for the 2027 market. The [market tracker](https://kbo-dashboard.co.kr/players/fa-2027/) supplies later agreements. The December 16 replay matched all 22 approved names and prior clubs, with nine signed and 13 pending. Bio & pay links the two checks separately. Pending means no agreement found in the checked source. There is no guarantee of availability or MLB interest.

The refresh caches the season-specific attachment, validates the roster count and reconciles both sets before publication. A missing, extra or duplicated market identity or conflicting age or pitching role stops the build for review. Review the attachment, year and count at rollover. Older snapshots retain their original evidence.

### Compare across leagues

Open **International**, choose a player and look for **Closest season profile** in Fit. Select MLB, KBO or NPB when available. MLB profiles also have a cross-league shortcut under Similar. Compare opens head-to-head with the selected club. You can change either player, select another club, or adjust the weights. The separate league-relative table always shows the three season measures so the starting comparison stays visible.

The shortcut minimizes the average absolute gap across walk rate, strikeout rate and isolated power for hitters or home run rate for pitchers. Each player is ranked against his own league, year and role. Candidates must be active MLB profiles in the same role and performance season, with at least 100 PA or BF. The shortcut is absent without a match. The score describes style. It doesn't adjust for parks, league quality or the probability of signing.

**Example from December 16.** Yoshi Tsutsugo walked in 13.8% of plate appearances and Jake Bauers in 16.3%. Their respective walk percentiles were 97.0 and 98.4. The average gap across all three ranks was 1.5 points. High strikeout percentiles indicate more frequent strikeouts.

## December 16 · Historical follow-up

The [multi-year study](transition-study.md) expands the seven-player pilot below to 98 distinct next-year MLB players. It uses historical season lines independent of current roster status.

All 24 older unmatched source IDs now have historical NPB links. The pinned Chadwick Register supplied 15. For the remaining nine we checked games and PA or BF on the official records for [Kitamura](https://npb.jp/bis/eng/players/21525136.html), [Ohta](https://npb.jp/bis/eng/players/81385130.html), [Okoye](https://npb.jp/bis/eng/players/01505132.html), [Kai](https://npb.jp/bis/eng/players/91595133.html), [Minei](https://npb.jp/bis/eng/players/71475139.html), [Hernandez](https://npb.jp/bis/eng/players/63765150.html), [Tamura](https://npb.jp/bis/eng/players/01205134.html), [Matsui](https://npb.jp/bis/eng/players/13115155.html) and [Dominguez](https://npb.jp/bis/eng/players/33735150.html).

Only two had current reserve evidence in the December 16 cache. Kai had 250 PA in 2025 and now appears with Rakuten. Minei had 161 PA and appears with DeNA. Neither is marked free. The refreshed directory has **431 NPB and 334 KBO profiles**. The other 22 remain excluded.

## Identity evidence

[Before review](coverage.md#npb-identity-audit), 424 of 523 qualifying NPB source IDs had standalone profiles. The [importer](../research/international.py) now pins five reviewed source IDs to official records and checks the current index, retirement and roster evidence again on every refresh. A spelling alone never creates a new free agent.

| Official NPB record | Evidence for the leaderboard match |
|---|---|
| [Yoshitomo Tsutsugoh](https://npb.jp/bis/eng/players/41945131.html) | Yoshi Tsutsugo, 99 games, 398 PA and 20 HR in 2026 |
| [Yudai Yamamoto](https://npb.jp/bis/eng/players/23125136.html) | Yuudai Yamamoto, 105 PA at DeNA and 209 at SoftBank, 71 combined hits |
| [Shota Masui](https://npb.jp/bis/eng/players/01805152.html) | Shohta Masui, eight games and 145 BF in 2026 |
| [Taiki Hamada](https://npb.jp/bis/eng/players/91495138.html) | The Yakult outfielder had 104 PA and four HR in 2025. Use his current Hanshin affiliation. The namesake infielder has a separate ID. |
| [Yunior Marte](https://npb.jp/bis/eng/players/13015150.html) | Born 1995, 131 BF with Chunichi in 2025 and 66 with Rakuten in 2026. The active domestic namesake was born in 2003. |

[Rowan Wick](https://npb.jp/bis/eng/players/03505159.html) had 161 BF in 2025 and a November 1992 birthday. Comparing his current age to season age incorrectly excluded the fallback. Compare birth year with performance year and allow for the birthday. Keep the domestic club and ID. [Kota Yazawa](https://npb.jp/bis/eng/players/73375157.html) has a legitimate 122 PA batting line despite a pitcher listing.

The initial replay had **429 NPB and 334 KBO profiles** with the same 13 pending international free agents. Eight additional NPB profiles supplied domestic statistics. Six previous NPB players already had qualifying MLB stats. One Luis Perdomo namesake has a different birth year and no confirmed NPB reserve spot. Of the remaining source IDs, 24 lacked an index match, 53 lacked reserve evidence and two were retired. The 24 unmatched rows all used 2025 data. Keep these records out of availability until dated evidence resolves them.

## Does percentile similarity carry over?

The first replay compares 2025 source percentiles to 2026 MLB outcomes for seven current, same-role matches. Both seasons require at least 100 PA or BF. We exclude repeated destination IDs. Numbers below are mean absolute errors in percentile points, listed as **prior rank / always predict 50**. Lower is better.

| Source and role | Players | Walk rate | Strikeout rate | ISO or HR rate |
|---|---:|---:|---:|---:|
| NPB hitter | 2 | 16.41 / 28.39 | 39.13 / 40.32 | 4.53 / 44.41 |
| NPB starter | 4 | 27.01 / 24.65 | 25.68 / 20.87 | 31.58 / 11.91 |
| KBO hitter | 1 | 19.14 / 39.14 | 15.05 / 15.27 | 89.25 / 47.31 |

The midpoint beat carrying prior rank forward on all three starter metrics. This selected sample excludes players who failed to earn qualifying MLB playing time. It is too small to estimate translation factors. See the [subsequent multi-year replay](transition-study.md) for role changes and attrition.

Run the replay offline with matching local inputs. It prints aggregates and never saves player records. Run the browser check against the rebuilt December 16 fixture with local Chrome and Playwright.

```sh
python -B research/league_replay.py preview/current.js data/refreshes/YYYY-MM-DD-SUFFIX
python -B -m unittest discover -s research -p test_international.py
node research/check_international.cjs
```
