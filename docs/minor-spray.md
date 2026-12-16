# Minor league spray charts

[Ballpark fit](https://baseballtrends.pages.dev/#parks) defaults to MLB. Choose MiLB to search tracked minor league hitters or Both to search either source and combine eligible samples for the same MLBAM ID. A direct link to a minor-only hitter opens MiLB. Selecting a source with no qualifying sample for the current player opens an eligible hitter. The readout lists the actual contact sources. The player's roster level can differ.

[Baseball Savant Minor League Statcast](https://baseballsavant.mlb.com/statcast-search-minors) supplies tracked contact. The 2026 build matched game IDs to final regular-season schedules and restricted Single-A to Florida State League teams. It excludes duplicate pitches and requires coordinates, exit velocity and launch angle.

| 2026 source | Games with usable contact | Final games | Mapped balls before sample cutoff |
|---|---:|---:|---:|
| Triple-A | 2,223 | 2,250 | 103,748 |
| Florida State League | 578 | 660 | 24,939 |

Require 30 mapped balls separately for MLB and pooled MiLB. Of 891 qualifying minor league hitters, 197 had qualifying major league contact too. The December 15 packaged test exposed 798 minor league hitters under current player eligibility. League-wide tracking at other levels is unavailable in this build.

TB/100 uses the same MLB contact comparisons as the major league view. Estimate park differences by spray, exit velocity and launch angle, excluding the player's MLB outcomes. Add contributions across selected samples and divide by their combined number of balls. Direction and angle filters show contributions per 100 full-sample balls. This is a descriptive comparison with no difficulty adjustment. With minor contacts, omit MLB adjusted home runs and defensive positioning. No synthetic minor league home run replay is shown.

For the 2026 season build, use the MLB Statcast reference cache and run `python -B research/minor_spray.py --collect`. The generated `data/lab/minor-spray.json` stays local and is validated before export. Stage that file in the publisher's ignored lab directory for a release. The exporter splits it into eight independently hashed files. The browser fetches the selected player's group on demand. Run `node research/check_spray.cjs` against a local Pages export on port 53324 or add `--live` after release. Update season, schedule, coverage and league checks before rebuilding for another year.
