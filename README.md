# Baseball Trends

[Open Baseball Trends](https://baseballtrends.pages.dev/) · [Roadmap](ROADMAP.md) · [Feature guide](docs/using-baseball-trends.md) · [Research and maintenance](docs/README.md)

Baseball Trends compares player tendencies across all 30 MLB organizations. Search for a player, rank free agents against a club, compare farm systems, or replay how a recent acquisition fit its destination. Fit scores measure statistical similarity. A score of 90 means a ten-point average percentile gap.

- Press `/` to search for a player, club, stat, or tool. Try **BOS needs**, **OPS**, or **free agent power bats**.
- Save players to a shortlist, compare two profiles, or export the filtered rankings as CSV.
- Follow clubs, track players, and try multi-player deals in the trade simulator.

## One-minute tour

1. Open **My team** and choose a club. Inspect a recent move or need. Changes since your visit appear after a later snapshot.
2. Open a player and switch between **Overall system** and **Acquisitions**. Use **All metrics** to explain the gap.
3. Choose **Compare** to check a second player against that club. Try a package in the trade simulator, then check historical accuracy under Predictions.

![Player fit rankings with Baltimore selected and separate fit, model share and development estimates](docs/images/player-overview.png)

Development example · [Phone view](docs/images/player-phone.png) · [Trace a score, run the tests and see why a model stayed private](docs/engineering.md)

## Research spotlight · Can overseas stats predict MLB performance?

[Follow 98 international movers from data collection through evaluation](docs/transition-study.md). Seven methods competed on walk rate, strikeout rate and power. Regularized regression reduced average error by 5.3% on 20 later players but won only nine individual comparisons. The study explains why the public site still shows descriptive comparisons. Run the offline examples with `python -B -m unittest discover -s research -p test_transition_replay.py`.

[The follow-up study](docs/arrival-study.md) starts with signings and keeps players who never appeared. See why the choice of denominator changed the results.

## Inside the project

- [Spending patterns and player ties](docs/preferences.md) evaluates contract terms, staff histories and competitive windows.
- [Free-agent competition](docs/competition.md) tests whether similar players signing elsewhere change the most likely destination.
- [Destination experiments](docs/vacancies.md) compare projected vacancies and payroll as teams make moves.
- [Re-sign or move?](docs/two-stage.md) separates return probability from the choice of a new team and evaluates each stage on the relevant signings.
- [Private model evaluation](docs/shadow.md) compares ten experimental signing models with frozen public forecasts on the same future moves.
- [Why did the Angels lead so many forecasts?](docs/concentration.md) A model audit tests whether correcting concentrated rankings improves accuracy on 552 actual signings.
- [Prospective forecast archive](docs/prospective.md) freezes the live rankings and roster inputs daily, then scores destinations as real transactions arrive.
- [Can roster constraints predict a trade destination?](docs/market-study.md) Compare 19 models on 205 offseason moves and see why the latest experiment stayed out of production.
- [From contact to park fit](docs/positioning.md) follows the path from field alignment charts to estimates of extra bases and tests on visiting hitters.
- [Release engineering](docs/refinement.md) covers smaller downloads, verified on-demand data and browser regression checks.

## Development

Use Python 3.13 and Node 24 or newer. Work in a separate checkout on `dev` and run this from the repository root before pushing.

```powershell
python -B research/check.py
```

GitHub Actions runs the same checks on pushes to `dev` and PRs to either branch. Use a merge commit for production PRs from `dev` into `main`. See [the branch workflow](AGENTS.md) and [local preview and browser tests](docs/development.md).

## Publishing

The daily job runs on the publishing computer at 7 AM Pacific. Cloudflare Pages serves a static export from the clean `main` checkout. The [hosting guide](docs/launch.md) covers refreshes, deployments, verification, and rollback. Keep generated data, caches, local databases, credentials, and hosting checkouts out of Git.
