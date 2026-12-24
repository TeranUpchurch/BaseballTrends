# Browser QA · December 14, 2026

## Reproduction and fixes

| Location and steps | Cause | Fix and verification |
|---|---|---|
| From the top of My team, Watchlists, Trade simulator, Team needs, projections, Player fits or Head-to-head, Tab to Skip to results and press Enter. Focus stayed in the header. | The handler targeted a hidden board, or only scrolled the comparison panel. | Select the visible destination and focus it programmatically. Check the active element on all 23 sections at 320 and 1440 px. |
| At 1440 × 360, open Players and press Arrow Up to reach the last link. The menu extended below the viewport. | The absolute menu had no available-height limit. | Cap the menu by dynamic viewport height and allow internal scrolling. Hit-test the last item in each menu, then Escape back to the trigger. |
| In global or local player search, enter an unmatched name and press Escape. Suggestions could reopen. | Chrome cleared the native search field after the key handler. Its input event rebuilt the panel. | Cancel the native Escape action and dismiss the panel. Verify Escape from both input and focused suggestions. |
| In More filters, enter −1 for maximum age, minimum sample, base salary or projected pay and Tab away. Invalid values could appear as active filters, remove all players or become a zero cap. | The ranking code read raw values without checking number constraints. | Ignore invalid filters consistently in scoring, active counts and chips. Display a field-specific explanation. Confirm the list stays populated and clearing the input removes the warning. The first retest caught a projected-pay style overriding the warning's visibility. Scope that rule to its hint. |
| Serve a newer snapshot with an older refresh marker and recheck freshness. Load latest appeared and could repeatedly reload unchanged data. | Any unequal timestamp counted as newer. | Compare parsed times. Verify a stale marker produces no button, two simultaneous newer checks produce one button and a reload clears it. |
| Open the optional local 2025 explorer with an empty browser cache. Chrome requested /favicon.ico and logged a 404. | The historical page omitted the icon link. | Reference the existing brand icon. Repeat the three historical views at four widths and check the console. |

## Coverage

- Chrome on Windows, clean Playwright sessions, preview and a loopback Pages export. The full inventory sampled 23 sections at 320 × 568, 390 × 844, 768 × 1024, 844 × 390, 1024 × 768 and 1440 × 900. Separate short-window checks use 1440 × 360.
- The initial inventory inspected 138 route/viewport combinations and exercised 397 form and disclosure examples. A separate scripted activation pass exercised 904 mobile and 932 desktop button, link and disclosure examples. Repeated rows were grouped by action. These counts include repeated actions across contexts. Synthetic activations alone do not verify pointer delivery or intent.
- Real browser checks used 24 navigation links, 25 mobile choices, all 30 team handoffs, 75 sort combinations, market and comparison controls, saved teams, shortlists, trade packages, historical forecasts, dashboards, development and park studies, stat search and empty results. Check picker bounds and hit-test close, input and first option at five resolutions. Test Tab, Enter, Escape, arrow keys and rapid repeated actions.
- The initial strategy and history runs exceeded short timeouts under load. Both passed on rerun. One local journey rerun encountered a refused loopback script request. A clean rerun passed. Injected startup and park-data failures tested retry and prevented partial results. These are separate from unexpected application errors.
- The 14 distinct external references in the main HTML resolved via direct requests, Chrome or independent page checks. FanGraphs challenged automated Chrome navigation to four URLs. Their titles and targets were independently verified. Third-party site interactions are outside the test scope.
- The sweep used representative data and controls. It does not certify all combinations of players, filter values, viewport dimensions, browsers, touch hardware or assistive technology.

## Repeat

Follow [local development](development.md). Run `node research/check_keyboard.cjs` for the added regression checks, `node research/check_flows.cjs` for filtering and section coverage and `node research/check_journey.cjs` for the split-data release. Browser runs remain optional and local to avoid increasing CI usage.

## December 17 · cross-browser regression checks

The local runner exports the December 13 development fixture into a temporary folder and serves it on loopback. WebKit upgrades HTTP subresources even on 127.0.0.1, so only the temporary HTML drops the HTTPS upgrade directive. Published content and security headers stay unchanged. This suite exercises client behavior. Check real hosting and transport separately.

| Reproduce | Cause | Change and retest |
|---|---|---|
| In WebKit, start Compare from a player. Search Max Muncy and click the Athletics result. | The search input blurred before the button received a click. The results disappeared between pointer down and up. | Keep input focus during mouse down. Confirm the selected profile ID and team, then use Back and Forward. |
| Open Players in WebKit, click a link or press Escape after using the pointer. | Pointer focus differed from keyboard focus. A focusout could close the panel before activation, or Escape never reached the trigger. | Focus the trigger on open, preserve it through pointer down on links and exercise every menu destination. |
| Press Arrow Up on Players at 1440 × 360. | WebKit left the last focused link below the scrollable menu. | Scroll the active link into view. Verify its center receives pointer events. |
| Open Predictions from a cold split build. | The keyboard test asserted the section before the optional model chunks finished. | Wait for the destination section rather than assuming synchronous navigation. |
| Open the stat picker in Firefox at 320 × 568. | The browser rounded the dialog bottom to 568.43 CSS pixels. All tested targets were reachable. | Allow less than one pixel of rounding and retain hit testing for the close control, input and first option. |
| Visit every club, opening development, needs and the market with repeated Back actions. | The automated tour exceeded WebKit’s per-page history write limit. | Store the roster visit token on the development entry. Verify the return button receives focus after reload, Back, Forward and Back again. Measure writes in a single tab. |

Touch emulation covers a 320 × 568 phone, 844 × 390 landscape, 768 × 1024 tablet and 1440 × 900 desktop. The four captures per viewport cover the all-club feed, duplicate-name search, a player profile and the stat picker. Dark and light system settings alternate. Reduced motion is enabled. The all-club feed now keeps its two mobile selectors on one line and exposes ranking coverage through a disclosure.

Local Chrome, Firefox and Playwright WebKit on Windows are distinct test engines. These runs do not substitute for physical iPhone, Android or screen reader checks. The runner does not send reports to an external service.

### Club navigation budget

The original workaround split 30 clubs across three tabs. Measuring a single tab revealed seven writes per standard visit. Marking the roster before departure and clearing it on return cost two of those. Carrying the roster token on the new development entry instead brings a standard visit down to five writes. The first club gets a larger budget for extra filters and strategy tabs.

Chrome, Firefox and WebKit each recorded 156 writes including setup across the tour. The local test counts successful History API calls across document reloads. In WebKit only, the runner budgets 380 ms per write including elapsed interaction time. This tests sustained use across the league. Unpaced bursts may still exceed browser limits. No delay or logging was added to the site.

### Prediction history on the release candidate

On December 16, the archived signing and trade histories each crossed from unversioned days to an explicitly versioned forecast. The page had compared a sentinel zero to a real version and announced a model change without evidence. It now labels the missing metadata and reserves the version-change message for two distinct recorded versions. Dashboard comparisons exclude mismatched markets and version codes, and report the skipped count. The browser test reads the actual archived days without inserting a synthetic day.

The December 16 candidate passed the affiliate, international, offer and history suites in Chrome, Firefox and WebKit. The three-engine run exercised four archived dates for both James McCann and Eduardo Valencia. See [the local rehearsal](development.md#rehearse-a-completed-publisher-refresh).

### Shared comparison edits

Open a shared Cubs comparison and change the club or either player. The copy button generated the updated comparison but the address bar continued to describe the original. The render step now checks the shareable fields against the incoming fragment. It drops that fragment when the comparison changes, preserving the browser visit and keeping subsequent edits private. Use Copy comparison link to generate a new address.

The share suite starts a Suzuki and Judge comparison at the first stored date, changes a weight, checks the SVG link, and opens the URL in an isolated 320-pixel browser. It checks the clipboard fallback, scores, a weighted blend, custom height, edits and invalid links. All three engines passed. The test never writes to the system clipboard.

### Dashboard recovery and contrast

| Reproduce | Cause | Fix and check |
|---|---|---|
| Open My team with a null entry beside a valid saved watchlist. | The loader assumed every record had a keys array. | Normalize each saved list separately. Confirm the valid list still opens and viewing the page does not rewrite the stored record. |
| Try to load a saved trade with a missing side or a contract outside the editor's input range. | Stored teams and terms entered the simulator without validation. | Keep the unreadable record until explicit removal. Test a retained salary, a valid reload and a 21-year invalid entry. |
| Block storage writes after saving a followed team. | The existence of an older record masked the failed update. | Compare the stored and requested values after a write. Confirm the session-only warning and unchanged original. |
| Inspect roster levels in the accessibility tree. | A generic div carried an unsupported label. | Add a group role. Test the roster in both palettes. |
| Hover a team shortcut at the light end of the banner. | Bright colors, a white watermark and white overlay could reduce text contrast. | Darken the gradient endpoint and hover fill. Composite all 30 colors with the watermark and computed button colors in Chrome. |

Run `python -B research/qa_site.py --suite storage --suite offers --browser chrome --browser firefox --browser webkit` for storage recovery. The optional access suite checked 46 states and reported zero violations. The lowest simulated contrast at the bright team endpoint was Houston at 4.92 to 1 normally and 9.87 to 1 on hover. The calculation deliberately overlays the desktop watermark at the endpoint. It does not measure every pixel or substitute for checking the remaining manual contrast items, including images and overlapping controls.

## December 18 · Startup and fallback navigation

Run `python -B research/qa_site.py --suite startup --suite directory --suite lab --browser chrome --browser firefox --browser webkit`. These tests operate on a disposable export, never a publisher database.

| Reproduction | Cause and correction | Verification |
|---|---|---|
| Open a direct ballpark link at 320 px while the third data script is held. | The initial title was hard-coded to the market. The hidden desktop navigation still occupied horizontal space, extending to 444 px. Use the shared view labels at interactive readiness and remove unfinished controls from the layout. | Correct ballpark heading and no horizontal overflow in all three engines. |
| Pause the same script and inspect the progress bar. | Resource load events did not reach a window-level load listener. Listen once on each deferred data script. | Two completed scripts, partial results hidden, directory reachable. Releasing the file shows the requested spray chart. |
| Interrupt a download and retry. | Blocking one arbitrary request allowed transient recovery in Firefox. Keep one identified script unavailable through browser retries. | An alert and Retry appear. No partial board. Restore the file and Retry displays results. |
| Disable JavaScript and Tab through a team page. | This WebKit configuration skipped implicit links even with scripts enabled. Explicit zero tab indices preserve link order. | Each engine verified the first three links on all 37 pages. The main page hides the loading notice and offers a direct team directory. |

Counts represent executed data files, not byte progress. The app still waits for the complete snapshot before ranking. The automated checks do not replace physical devices or screen reader review.

## December 23 ranking focus and mobile navigation

The integrated rehearsal used a local dev export from the verified December 23 archive. Chrome, Firefox and WebKit checked history, duplicate names, search, all affiliates, international comparisons, trade packages, 37 script-free pages, share links, daily recovery, 30 club handoffs and repeated player selection. Chrome scanned 23 routes plus populated and empty metric search at 1366 px light and 390 px dark. Axe found zero automatic violations and returned 3,393 incomplete contrast node checks, including repeated controls. Images, gradients and obscured elements need separate evaluation. The lowest measured enabled-control contrast among the separately tested controls was 6.69. Team header checks bottomed out at 4.92. These are automated checks, not a conformance determination.

### Club buttons obscured while tabbing back up

1. Open `#transform/694973` at 1366 by 768. Focus the first club in the scrollable ranking, tab down the entire list, then Shift+Tab back.
2. In the original test sequence Chrome and WebKit each missed nine button centers. A hit test at the focused club returned a header button. The inner list had scroll padding, but focus scrolling on the document could still align it behind the sticky header.
3. Reserve header space on the document while ranking rows have focus. Run `--suite rankfocus` to check 30 rows down and 29 back across Transform, Growth and Parks at 320, 844 landscape, 1366 and 390 px. The center of the focused element must receive pointer events within two frames, and button content must fit. All 2,124 checks passed across three engines.

### First market row during WebKit scrolling

A WebKit run at 430 by 932 with normal motion timed out tapping the first hitter after scrolling. The header brand intercepted a retry. The row had initially passed the hit test. Eight isolated replays already passed before modifying market CSS, so the precise timing trigger remains unconfirmed. Mobile rows now have scroll margin for the header. All 42 touch scenarios and the three lab runs passed afterward. Keep the original tap and timeout checks, and repeat on physical mobile Safari when available.

### Tap during the jump to results

On the December 23 candidate, launch the free-agent market in a fresh 430 by 932 touch viewport with motion enabled. Tap Jump to results, then tap the first row on the first frame when it is fully visible. At 650 ms check the player name, Back to results and the highlighted row on return. A normal locator tap waits for a stationary target and can miss this case.

Firefox opened the correct player but overshot the heading in seven of twelve attempts. The Back button ended roughly 385 px above the viewport. The board used smooth scrolling while a second, immediate report scroll began during the first movement. Making the board jump immediate on stacked screens kept the button at 129 px on all twelve replays. Desktop two-column jumps and unrelated tools keep their existing behavior.

Run the local candidate with `--suite firsttap`. Chrome, Firefox and WebKit passed at 320 by 568, 390 by 844, 430 by 932, 768 by 1024 and 844 by 390. This reproduces a Firefox scrolling conflict. The earlier intermittent WebKit timeout occurred during a different scroll sequence and still warrants physical Safari testing.

### Watchlists across tabs

Open Seattle's dashboard and Watchlists in two tabs in the same browser profile. Create Targets in Watchlists and add a player. Follow Seattle in the first tab. On the old build, reloading Watchlists erased Targets. Each tab wrote an entire stale copy of the record shared by teams, custom lists and a saved trade.

Run `--suite fantabs` against a disposable candidate. The 390 by 844 test exercises both edit orders, a partially typed search, radar additions and removals, open team tools, saving and forgetting a trade alongside a draft, and retrying a conflict. Same-document writes simulate an edit visible in storage before its event reaches a suspended tab. Shortlist buttons now apply the displayed action to the latest saved IDs. For conflicting edits to the same section, review the newer data and retry. Storage remains local to one browser profile. The pre-write check cannot make simultaneous writes atomic.

### Loading a newer roster

On the market at 320 CSS pixels, simulate a later refresh marker and call the refresh check three times together. Originally the button grew to 73 pixels, the page sent three requests and using the prompt on the trade simulator discarded an unsaved proposal. A shared in-flight guard now limits polling to one outstanding request with a 15-second timeout. After a newer marker arrives, polling stops until reload. The prompt checks the actual saved proposal before discarding any package containing players.

Run `--suite rosterupdate` on a candidate. The test uses a mocked marker one minute newer than the loaded snapshot. It covers offline, invalid and unchanged markers, concurrent requests, button size at 320, 390, 768 and 1280 pixels, cancellation, a blocked save and reopening a saved proposal. This exercises the in-page update action. Browser reload and closing a tab still discard unsaved changes.

### Keyboard continuity on the dashboard

Press Enter on Follow team, a top fit's Save button or a new watchlist name. Previously all three replaced the focused node and dropped focus on the document body. Dashboard redraws now reopen expanded tools and settings and restore the matching action, including the player role. Creating a list from the keyboard moves to player search. Removing a player chooses an adjacent Remove button or the empty list's search field.

At 320 by 568, quickly Tab from the logo and reverse direction through the briefing. Smooth scrolling lagged behind keyboard movement. Firefox also left a story behind the header after scrolling stopped. The page now uses immediate keyboard scrolling and measures the header after Tab to correct a covered target. The `fanfocus` test checks actions at 390 and 1280 pixels and 40 forward and 40 reverse Tab presses on each of the dashboard, watchlists and market. Allow up to 350 ms for native movement before rejecting a covered target. A panel taller than the usable viewport must expose at least 44 pixels. Browser chrome is outside this check. A provisional page correction interfered with a nested WebKit ranking at 1366 pixels. Exclude the independently scrolling list from the page adjustment and check the three ranking pages with `rankfocus`.

### Mobile text scaling and ranking contrast

On the December 23 candidate, set a 320-pixel viewport and double the root text size. Growth exceeded the viewport by 19 pixels and Transactions by 35. The middle move tab spilled across its neighbor. Team needs assigned zero width to the bar. The header name collided with Browse controls, while fixed-height form controls clipped descenders. A width-only audit missed the last problem. The revised layout reflows labels, uses extra rows for scores and bars, and gives scaled fields more height. Long select values can still abbreviate in the closed field.

- `textscale` measures 23 routes at 320 and 390 CSS pixels at 100%, 125%, 150% and 200%. It opens available filters, checks control and page widths, checks the text area inside fields and catches collapsed needs bars. This simulates root font changes. It does not change a device's system settings.
- `rankcontrast` scrolls each independently scrolling ranking into view in batches and runs axe color contrast on the visible rows. It requires a positive pass count and fails on unresolved nodes as well as violations. In both 1366 light and 390 dark layouts, each browser verified 30 pitcher transformation, 28 qualifying mechanics, 30 development and 30 park rows. That is 1,180 passed text checks per engine. These checks overlap the earlier audit, so do not subtract them directly from its incomplete count. Gradients and other untested elements still require separate review.

### Returning from long player reports

Open the first MLB reliever in the free agent market and choose All metrics. The December 23 report has 395 rows. At the end of tables longer than the 24-row initial batch, **Back to stat filters** focuses the search field. Search for a nonexistent stat with a group selected, then choose **Clear stat filters**. This resets the group and query while retaining the comparison club, order and selected units. The table has an accessible name with player, comparison club when selected, and units. Run `metricnav` at 320 and 1366 pixels.

The desktop All metrics view had 2,243 incomplete contrast checks on the whole-page Chrome audit. The targeted `rankcontrast` pass scrolls each batch of rows below the sticky column headings, checks that every row is reachable at its center and runs axe on that batch. Chrome, Firefox and WebKit each passed 2,240 text checks in light and another 2,240 in dark mode on the first reliever's 395 rows. This covers the table body and does not classify every item in the original whole-page report.

### December 23 packaged rehearsal

At `e941bc4`, the dev export rebuilt from the December 23 publisher snapshot passed packing and all 24 suite and browser combinations. Chrome, Firefox and WebKit used fresh profiles against a temporary local server. The production site was unchanged. See [local browser setup](development.md) for the optional axe dependency. To repeat the same dated run, use the following command in PowerShell. Update the expected date only after checking the next publisher archive.

```powershell
python -B research/qa_site.py --candidate D:/BaseballTrends --expect-date 2026-12-23 --check-packing --browser chrome --browser firefox --browser webkit --suite firsttap --suite fantabs --suite fanfocus --suite rosterupdate --suite rankcontrast --suite metricnav --suite textscale --suite layouts
```

| Journey | Checks on each engine |
| --- | --- |
| Open the first market result | Five touch widths, expected player and return focus |
| Edit across tabs | Followed teams, saved players, custom lists, trade drafts and delayed notifications |
| Use a keyboard | Dashboard actions, list editing, forward and reverse Tab |
| Accept a newer roster | Failed and unchanged markers, concurrent requests, cancel and saved trade reload |
| Read rankings and reports | 118 club rows across four tools and 395 report rows in light and dark layouts |
| Recover a report search | Return to filters, clear a combined group and text search, retain settings |
| Enlarge text | 23 routes at two widths and four text sizes |
| Check touch layouts | 20 captures per engine across four viewport sizes |

This rehearsal uses simulated touch and local storage. It cannot establish physical device latency, actual screen reader announcements or the timing of the next live refresh.
