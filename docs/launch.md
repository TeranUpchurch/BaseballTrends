# Public launch plan for Baseball Trends

Decision record · 11 December 2026 · Planning only

## Address and budget

Lead with **Baseball Trends**. Try `baseballtrends.com` first and `baseballtrends.net` second. These are candidate names, with ownership, availability and renewal cost still to check. Skip premium resale prices. Do not commit to a purchase or change DNS until the owner approves the exact name and renewal price.

For launch, use the bare domain, redirect www to it and preserve paths, parameters and player or team fragments. Aim for one annual domain bill and $0 in recurring hosting charges. [Cloudflare Registrar](https://www.cloudflare.com/products/registrar/) offers at-cost registration and renewal with WHOIS redaction. Confirm what the chosen extension actually redacts. Use a project contact address. Enable account recovery, multi-factor authentication and renewal reminders.

For $0 total, the fallback is a project-only hosted address such as `baseballtrends.pages.dev` if available. This still has a hosting suffix. Keep the current site until the launch decision to avoid sending people through two moves.

## Why this host

| Choice | Best use | Trade-off |
| --- | --- | --- |
| [GitHub Pages with a custom domain](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site) | Smallest change to today's release workflow | [100 GB monthly soft bandwidth limit and 1 GB site limit](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits). Reassess the usage policy before monetizing. |
| [Cloudflare Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/) | Recommended for public launch with an owned domain | [Free unlimited static requests](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/). Keep requests static. Dynamic Worker code has separate limits. Requires a deployment change. |
| [Cloudflare Pages Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/) | Free project-only hostname if a domain purchase is off the table | [500 builds per month and 25 MiB per asset on Free](https://developers.cloudflare.com/pages/platform/limits/). Cloudflare recommends Workers Static Assets for new CLI sites. |

The December 11 release data was about 6.8 MB compressed as one archive. At that size, 100 GB is around 14,700 full downloads. This is a rough scale comparison only. Browsers receive smaller hashed chunks with different compression and caching. Measure transferred bytes per new and repeat visit on the live origin before estimating traffic. The [Workers Free limits](https://developers.cloudflare.com/workers/platform/limits/) of 20,000 assets and 25 MiB per file accommodate our existing export with its 5 MB per-file check.

## Cutover when the site is ready

1. Keep the dev → main review workflow. Produce an independent root-hosted build from the same reviewed main commit and public data digest. Reuse the allowlisted exporter. Set the 404 home link to `/`, preserve the refresh marker, remove account-specific paths and review attribution links. A branded URL does not hide a public GitHub profile, old commits, source links or release archives.
2. Publish only the static output directory to a staging project. Exclude source caches, SQLite, repository files, development HTML, deployment settings, logs and the server-backed activity service. Keep the domain unchanged during validation. Avoid double-building in GitHub and Cloudflare. Use the current daily job and one deploy step. Verify data redistribution terms before marketing the site.
3. Compare output sizes, player counts and dates. Test mobile, keyboard navigation, historical rosters, the two stat presets, CSV export, saved players and deep links like `/#roster/120`. Revalidate HTML and refresh.json. Cache versioned assets and retain the previous day's referenced chunks through deployment. Test a tab left open overnight.
4. Provide an optional shortlist export/import before changing origins. Browser storage does not move with the domain. Publish a notice on the old URL while it still has access to that storage. Preserve existing links and test fragment forwarding before making redirects permanent.
5. After approval, configure the [custom domain and managed certificate](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/) in an active Cloudflare zone. Test HTTPS, www, the root, deep links and old Pages links from an external network. Use a single canonical address. Keep the old site as a migration page with a direct link, then forward visitors preserving the route. Disable unneeded preview addresses.
6. Check that consecutive daily updates reach the new domain. Keep the last known good version and matching data ready for rollback. Restore that bundle if the freshness marker, data loading or routes fail. Keep the old site available until the replacement is verified. If staying on GitHub, follow [GitHub's domain setup](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site), including verification before DNS changes.
7. For launch visibility, add crawlable player and club landing URLs, descriptive titles, a sitemap and share previews. Preserve the current hash routes. Track aggregate load failures, transfer size and completion of common tasks without recording searches, player names or user identities.
