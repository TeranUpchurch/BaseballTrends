# Baseball Trends workflow

- Use `dev` for development. Push routine changes to `dev` or open a PR into `dev` from a feature branch.
- Use a PR from `dev` into `main` for a production release. Keep `dev` after merging.
- The primary checkout used for daily publication belongs on `main`. Develop in a separate checkout so the live-site refresh picks up only released code.
- Keep generated snapshots, source caches, the local database and Sites deployment files out of Git. Run the checks in the README before pushing.
- Keep ROADMAP.md current as work progresses. Record verified milestones, evidence, changed assumptions and the next task in the same PR.
