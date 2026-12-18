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
