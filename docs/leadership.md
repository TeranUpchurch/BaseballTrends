# Acquisition windows

Reviewed December 12, 2026. The footer lists all 30 windows from the same directory the filters use. Start on the later of the change in top baseball authority and transfer of controlling ownership or MLB control person. Minority investments, pending transactions and subordinate GM promotions do not reset the date. Transactions on the handoff date count. These are manually maintained dates, not inferred from transaction volume.

See the [baseball appointments](#leadership-sources-and-archive) and [Toronto handoff](https://www.mlb.com/bluejays/news/blue-jays-introduce-mark-shapiro-as-president/c-156275170). The [pending Angels sale](https://www.nbcsports.com/mlb/news/mlb-commissioner-rob-manfred-expects-4-billion-angels-sale-to-kroenke-to-close-in-january) awaits closing.

Control takes precedence at seven clubs.

- [Baltimore](https://www.mlb.com/press-release/press-release-statement-regarding-proposed-orioles-sale) · March 27, 2024, controlling stake.
- [Cincinnati](https://www.sportsbusinessjournal.com/Articles/2026/02/13/reds-officially-transfer-control-of-franchise-to-president-ceo-phil-castellini/) · February 12, 2026.
- [San Diego](https://timesofsandiego.com/sports/2026/08/24/padres-owners-feliciano-kwanza-jones/) · August 21, 2026, closing.
- [Seattle](https://www.mlb.com/mariners/press-release/seattle-mariners-ownership-transition-completed-today-196485364) · August 19, 2016.
- [Tampa Bay](https://www.mlb.com/rays/press-release/tampa-bay-rays-sold-to-new-ownership-group) · September 30, 2025.
- [Minnesota](https://www.sportsbusinessjournal.com/Articles/2026/02/13/twins-exec-explains-viral-2-pregame-beer-promo-for-2026-season/) · February 12, 2026 is the meeting end date. Reporting confirms the week of approval. The [December announcement](https://www.mlb.com/twins/news/twins-ownership-group-welcomes-new-limited-partners) was pending approval.
- [New York Yankees](https://www.deseret.com/2008/11/20/20287140/yankees-control-shifts-to-steinbrenner-s-son-hal/) · November 20, 2008.

After changing a cutoff, rebuild the tendency table with `python -B research/operations.py` before publishing. Recheck the directory against club releases when leadership changes.

## Leadership sources and archive

Choose **Club profile → Recent acquisitions → Since leadership change**. Each organization gets its own start date. The comparison counts a measured player only once per club, excludes the subject and stops before the reviewed transaction day. Team trends offer the same window. The separate Moves feed only retains the last 90 days. The tenure model is based on players represented in this snapshot, so older acquisitions without a measured profile cannot contribute.

See the [trade replay](trade-replay.md) for related evaluation. Review `BASEBALL` and `CONTROL` in `research/leadership.py` after a change of control. Use the effective handoff to the top baseball decision-maker, or the announcement when no effective date is given. A GM reporting to an unchanged head does not restart the clock. The initial list uses [MLB’s executive timeline](https://www.mlb.com/news/longest-tenured-mlb-general-managers) and club announcements, including [Chicago](https://www.mlb.com/press-release/press-release-jed-hoyer-succeeds-theo-epstein-with-cubs), [Milwaukee](https://www.mlb.com/news/david-stearns-steps-down-as-brewers-president-baseball-ops), [Minnesota](https://www.mlb.com/news/derek-falvey-twins-mutually-agree-to-part-ways), [the Angels](https://www.mlb.com/press-release/angels-make-leadership-change-in-baseball-operations), [the Athletics](https://www.mlb.com/news/taylor-smith-named-a-s-president-of-baseball-operations) and [Houston](https://www.mlb.com/astros/news/randy-flores-astros-general-manager). Dates are maintained manually. The daily run joins the current ledger to a one-time MLB transaction cache with each season’s affiliate mapping. Rebuild the 2006–25 archive with `python -B research/leadership.py`. Earlier records are especially sparse before 2009. Extend the archive when advancing the performance season.
