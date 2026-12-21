# Baseball Trends hosting

[Baseball Trends](https://baseballtrends.pages.dev/) uses an existing [Cloudflare Pages Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/) project. The public site is a static export. Search, rankings and lists run locally in the browser. No Worker, database binding, paid domain, third-party analytics or public GitHub data release is needed. The provider may process normal request logs. The Sites activity counter is dormant.

## Publishing

Develop on a separate checkout of dev, run the README checks, then merge through a dev → main PR. Publish only the clean primary checkout after fast-forwarding main. Cloudflare's production **label** is `preview` because the project started as a demo. Keep Git on `main`. Changing the label in Cloudflare requires an accompanying publisher change. Never create a second project on a deployment error.

1. On a new publishing machine, install the pinned CLI with `npm install --prefix data/publisher --no-save --no-package-lock --ignore-scripts --no-audit --no-fund wrangler@4.173.1`. Authenticate locally with `node data/publisher/node_modules/wrangler/bin/wrangler.js login`. Set `CLOUDFLARE_ACCOUNT_ID` in the local environment if the existing ignored Wrangler cache is unavailable. Keep all credentials and account settings out of Git.
2. For an approved data refresh run `python -B research/run_daily.py`. For a UI release on today's snapshot use `python -B research/run_daily.py --reuse-current`. The database integrity check, counts, timestamp and reviewed fields must pass. Keep the operator instructions and snapshots private.
3. Run `python -B research/pages.py publish`. It checks main against origin, the existing hostname and the production branch. It uploads only a fresh allowlisted export, including [security and cache headers](https://developers.cloudflare.com/pages/configuration/headers/). Only fingerprinted data files get immutable caching. The publisher checks the index and refresh marker over HTTPS. Run `python -B research/verify_public.py` and, from the matching development checkout with the QA dependencies, `node research/check_ui.cjs --live` for a release smoke test on the public origin.
4. On a failure before deployment leave the last release alone. If a new release is live but broken, check propagation and [roll back to the last verified production deployment](https://developers.cloudflare.com/pages/configuration/rollbacks/). Check its date, search and player details. Revert broken code through dev before the next refresh. Never rerun downloads to repair hosting.

## Check a completed day

From a checkout containing the verifier, run `python -B research/verify_daily.py --data PATH_TO_PUBLISHER_DATA --live` **after** the scheduled release. Use the publisher's data directory, not its parent. Without `--live` this is an offline check. The live option reads the public refresh marker without sending private records. This command does not deploy, approve signings, start a scheduler or capture missing data.

The verifier checks the Pacific date and exact completion timestamp across the database, source stage, forecast context and optional public marker. It verifies forecast and private model checksums, the offer board and the expected international ledger for that specific source refresh. New, removed or unresolved signing evidence sets the ledger status to `review`. Inspect the [review instructions](arrival-study.md#publisher-handoff) before acting. A missing daily capture fails the check. Preserve earlier forecasts and investigate the job log. Never rebuild a historical prediction from later data.

Use the separate public smoke tests above for the deployed UI and headers. A matching date alone cannot distinguish two code releases on the same refresh.

## Boundaries

- Test on localhost with the [development guide](development.md). The old GitHub Pages and Sites addresses are retired. No deployment uses GitHub Actions. Keep validation on dev and PRs.
- Browser storage is scoped to a host. Saved shortlists, preferences and appearance do not transfer between hosts. Keep existing hash routes stable.
- Field allowlists, source labels and secret scans are technical safeguards. They do not establish redistribution rights. Review [MLB's data notice](https://gdx.mlb.com/components/copyright.txt), [MLB's terms](https://www.mlb.com/official-information/terms-of-use), [FanGraphs terms](https://www.fangraphs.com/about/terms-of-service) and other providers' conditions before relying on the data for wider distribution or commercial use. Document any written permissions privately and replace sources that lack suitable rights.
- Check [Pages limits](https://developers.cloudflare.com/pages/platform/limits/) when scaling. No domain purchase or DNS changes are planned. If a custom domain is approved later, add it to this project, update verification and canonical URLs, preserve fragments and verify HTTPS and redirects.

## December 18 release checkpoint

The publisher on main went from `181c424` (release 48) to `b64abf2` (release 49) to `0b58276` (release 50). All three reused the verified December 18 snapshot. The refresh marker matched 19:12:07 UTC for 609 domestic and 13 international free agents. The forecast archive covers 90 signing and 662 trade forecasts across 30 clubs. These counts describe modeled subsets.

Verification after release 50

- HTTPS index, headers, private-path protections, refresh marker and 19 data scripts passed. The read-only daily audit confirmed six private versions, ten tracked arrivals with no review flags, 7,829 offer profiles and 118 historical packages. Two dated boards were present. No deal had an eligible prior board.
- Chrome, Firefox and WebKit passed a blocked data script and Retry, then confirmed keyboard navigation and links on 37 script-free pages over HTTPS. All three browsers verified the ranking toggle and Boston across player changes and history. Chrome also verified mobile profile continuity, appearance and scrolling. The local release candidate passed 46 automated accessibility states. Real-device and assistive technology testing remain open.
- Chrome market medians were 1,798 ms fresh and 1,188 ms reload over three contexts. All six ordered board digests matched release 49 on the same snapshot (`dc9abcc230ac79c59a71`). See [paired runs](refinement.md#paired-cpu-replay) for the controlled comparison.

From the dev checkout with local browser dependencies, check the public build without writing to the publisher. The network interruption applies only inside the isolated browser.

```powershell
node research/check_timing.cjs --live
node research/check_startup.cjs --live
node research/check_directory.cjs --live
node research/check_lab.cjs --live
node research/check_ui.cjs --live
```

Timing and lab checks assume the current market and named test fixtures are populated. Revisit player eligibility after a new season. If release 50 needs rollback, use the prior verified release 49 deployment in Pages, verify the public marker again and prepare a corrective dev-to-main PR. Never overwrite a dated capture to repair a UI regression.

## Morning refresh timing

The publisher is a local Codex automation scheduled for 07:00 Pacific. Separate the Windows and Codex events from the time spent downloading data. December 18, 2026 local observations follow.

| Pacific time | Evidence |
|---|---|
| 07:00 | Windows Power-Troubleshooter event 1 confirmed that the host was asleep at the scheduled start. |
| 11:09:29 | Codex recorded the automation run. The 28 minutes between wake and dispatch are unexplained. December 17 dispatched at 07:02:28. |
| 11:10:40 to 11:12:07 | Refresh stage created and database snapshot completed. This interval excludes validation and upload. |
| 11:15:17 | Automation reported first-attempt success and verified the public marker. No retry loop. |

**Registered December 18.** Windows reported Ready with WakeToRun enabled and the next run on December 19 at 06:50 Pacific. Actual overnight wake and subsequent dispatch remain unverified. The original installer passed an unsupported Confirm flag. The same in-memory definition was registered without that flag. The dev fix validates its registration arguments during Test. A separate, optional Windows timer wakes the signed-in publisher on AC power at 06:50 local time and requests system availability until 07:25. It never launches Codex, signs in, accesses the network or publishes. Leave the app open. It cannot handle shutdown, a signed-out user, unsupported wake timers or an unavailable scheduler. Keep the host on Pacific time. Do not enable a second publisher.

From the development checkout run these non-installing checks on Windows.

```powershell
.\research\refresh_wake.ps1
.\research\refresh_wake.ps1 -Mode Test
.\research\refresh_wake.ps1 -Mode Install -WhatIf
```

The scheduled helper records local timestamps under `data/wake/YYYY-MM-DD.log` for start, power request, crossing the 07:00 dispatch window when applicable and normal release or failure. A dispatch-window entry confirms the helper reached that time, never that the refresh started. Compare against the first staged file, archive and public marker. A forced stop may leave only initial entries. Logging is best effort, contains no account names or source data and is excluded from Git and Pages.

Test builds the task in memory, checks local-time boundaries including both daylight transitions, and requests then releases a one-second system hold. For a future approved installation on a new publisher, run `.\research\refresh_wake.ps1 -Mode Install` once from the trusted permanent publisher checkout. The scheduled action points to that script. Inspect the task and `powercfg /waketimers` before sleep. To roll back, remove only **Baseball Trends - morning wake** in Task Scheduler. The Codex automation remains independent.

Run `.\research\verify_morning.ps1 -Live` in the publisher after the morning job. From another checkout add `-Data D:/BaseballTrends/data`. Before 07:00 Pacific, the report accepts an otherwise fully verified previous day and marks the new run pending. The standalone daily checker and all post-dispatch checks require today. The report shows the installed task, latest run, whether it started between 06:50 and 07:00 Pacific today, and the latest Windows resume event between 06:48 and 07:00. It then verifies the archive and public marker. Omitting `-Live` skips the network check. Task timing is diagnostic and the exit status checks archive and optional live verification. An already awake machine may have no resume event. Check the Codex job's actual dispatch separately. An on-time wake with a late dispatch calls for investigating the desktop scheduler. A verified marker alone does not establish an on-time start. See Microsoft's [WakeToRun](https://learn.microsoft.com/en-us/windows/win32/taskschd/tasksettings-waketorun) and [thread power request](https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-setthreadexecutionstate) references.

## December 18 startup release

Release 52 (`4bb6041`) reused the validated December 18 snapshot. The allowlisted Pages upload replaced 11 files and reused 187. Index, refresh marker, 19 data scripts, headers and private-path checks passed. The public timestamp matched the database and private capture. Six private versions, 90 free agents, 662 trade forecasts, 7,829 offer profiles, 118 historical packages and ten international entries were present. None of the historic deals had eligible prior boards.

The new export uses Node for the default ranking step. Keep Node available to the local publisher. Before a future release, run the leader and timing checks in [the performance guide](refinement.md#mobile-startup-and-default-market-leaders) on the candidate. The existing `--reuse-current` validation and publish commands remain unchanged. If rollback is necessary, release 50 was the previous public deployment. PR 51 changed the local workflow without a separate public upload. Retain dated archives and the independent wake task.

## Morning coverage diagnostics

Run `.\research\verify_morning.ps1 -Live` on the publisher to include the dated private roster and affiliate counts. The strict daily archive command also accepts `--coverage`. These summaries are advisory. Missing or mismatched reports appear as unavailable. A limited audit lacks the new cross-role assignment count. Limited history means fewer than three comparable prior reports. Check the dated private reports under data/coverage and data/affiliate-audits for the underlying groups. Count profiles by role, including both entries of two-way players. A player on two raw feeds can resolve to a single club. Investigate conflictingCurrent when different roles still show different active clubs.

## Depth chart throttling

December 19's early run built the current roster but could not freeze the forecast archive. Two of 30 depth charts were missing after rate limiting. A completed base snapshot alone does not establish successful publication.

The dated chart queue requests one missing file at a time, two seconds apart. A 429 stops the batch and records the source's Retry-After deadline with a two-minute minimum in the private staging folder. Wait for that deadline before resuming. A restart waits up to five minutes and otherwise exits with the remaining delay. Preserve the completed charts and the marker. Only for today's validated local base, resume with `python -B research/run_daily.py --reuse-current --archive-today`. Never backdate a forecast. Confirm the archive before publishing and run the live morning diagnostic afterward.

December 19 recovery used the original stage and all 28 saved files. A manual resume after more than ten minutes completed the two missing charts, 752 forecasts and 30 club snapshots. The ordinary and revalidated public entry, both club indexes, all 17 startup files, headers and private path checks passed after propagation. The public and private refresh markers matched. All 201 affiliates had season participants, with no missing IDs. All 38 overlapping source identities had a single current organization. Two comparable coverage days are insufficient for a trend. Verify the next unattended run.

The expanded anonymous verifier now checks the sequence and content hash of every listed startup file, requires the latest metadata date to match the marker and checks all three role manifests and both club indexes. Release 59 passed a replay against all 17 startup files and four comparison files. The previous check counted references and inspected just the first startup file. Use browser tests for rendering and scoring parity.

### Release and morning diagnostics

Run `python -B research/verify_public.py --all-reports` for a release or a suspected stale report. It fetches each referenced batch once, checks its content hash and requires exact player, club and score coverage. The ordinary smoke test fetches just the first batch. Local report QA separately checks every metric.

`research/verify_morning.ps1 -Live` now includes `--wake` evidence from today's local log. A complete ordered hold across 07:00 Pacific is separate from a resume event, a scheduled job launch and a successful archive. Missing or incomplete logs do not invalidate an otherwise healthy archive. The optional `--before-dispatch` diagnostic accepts yesterday only before 07:00 Pacific. From 07:00 onward yesterday fails even with the flag, including while today's job is still running. Recheck after capture.
