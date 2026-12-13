# Product review · December 13, 2026

The first task is choosing a team, finding an available player and seeing the evidence behind his fit. Keep the general market neutral. Give returning fans a direct path from My team. Preserve player search, saved lists and specialist tools.

## First release

- The dashboard and free agent market use all measured metrics with the same role, club and overall system defaults. In the market, ranking choices remain editable.
- Open a fit category from either summary card. Category scores average gaps for the metrics in that category. The shortcuts compare categories with at least three measured metrics. The full score weights individual metrics, including those from smaller categories. A close match can describe a shared weakness.
- Compare a player and club in their original units or in percentiles. Nearest-player gaps average individual distances. Sorting gaps across unlike units still uses percentile distance.
- On small screens the role selector stays visible. Expand ranking and position filters to see the shortcut buttons. This follows the [progressive disclosure guidance](https://www.nngroup.com/articles/progressive-disclosure/) to keep frequent tasks available up front.
- As in [web.dev's loading guidance](https://web.dev/articles/reduce-javascript-payloads-with-code-splitting), keep heavy specialist work off the startup path. The Pages export includes eligibility indexes and loads the ballpark and pitcher projection studies on demand. The single-file local preview intentionally loads everything. The December 12 fixture moves 5.88 MB of uncompressed study data off the initial path before index overhead. This is not a network transfer or latency measurement.

## Next decisions and checks

1. **How quickly can fans see a useful result?** Measure cold and warm starts on a throttled mobile connection. The remaining player records dominate startup. Compare a compact representation against a small initial board followed by full hydration. Keep full precision and test score parity for every team, role and missing-data case. Avoid a separately refreshed leaderboard that could drift from interactive scores.
2. **What makes a fan return?** Test a browser-local changes feed against the current dashboard. Prefer new signings, changes to watched players and newly available fits. Keep all teams available without an account. Check with actual fans before making a personalized home the default.
3. **Which forecast deserves promotion?** Keep similarity, destination share and projected development separate. Preserve fixed, date-stamped forecasts before trades happen. Compare held-out winters and deadlines separately, including top one, top five and calibration, with uncertainty grouped by deal. Require evidence on future moves before promoting exploratory results.
4. **Can fewer menus serve the same tasks?** Compare the current grouped navigation against a task-first prototype using player search, trade simulation and team needs. Measure first click, completion and wrong turns. Do not remove an existing route without a working replacement.

Release references are the Git tags `baseline-2026-12-13` and `baseline-dev-2026-12-13`. These capture source code only. Use the [publishing guide](launch.md) for rollback and [development guide](development.md) for checks.
