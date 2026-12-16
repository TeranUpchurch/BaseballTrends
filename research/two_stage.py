"""Private two-stage signing forecasts. Runtime requires only the standard library."""
import math


def predict(params, clubs, origin, features, player):
    """Return a 30-way distribution, reserving the home mass before ranking alternatives."""
    def dot(row, cols, weights):
        return sum(row[i]*w for i, w in zip(cols, weights, strict=True))

    if len(set(clubs)) != len(clubs) or len(clubs) < 2 or len(features) != len(clubs) or origin not in clubs:
        raise ValueError("Incomplete destination field")
    home = [*features[clubs.index(origin)][:25], *player]
    intercept, *weights = params["returnWeights"]
    logit = intercept + dot(home, params["returnCols"], weights)
    if not math.isfinite(logit):
        raise ValueError("Invalid re-signing input")
    stay = 1/(1+math.exp(-max(-30, min(30, logit))))
    logits = {c: dot(row, params["moveCols"], params["moveWeights"])
              for c, row in zip(clubs, features, strict=True) if c != origin}
    return allocate(origin, stay, logits)


def allocate(origin, stay, logits):
    peak = max(logits.values())
    away = {c: math.exp(v-peak) for c, v in logits.items()}
    total = sum(away.values())
    ranking = [[origin, stay]] + [[c, (1-stay)*v/total] for c, v in away.items()]
    if any(not math.isfinite(p) or p <= 0 for _, p in ranking):
        raise ValueError("Invalid two-stage probability")
    return sorted(ranking, key=lambda r: (-r[1], r[0]))



def variants(params, clubs, origin, features, player, baseline):
    """Separate the benefit of the learned return rate from the new mover ranking."""
    split = predict(params, clubs, origin, features, player)
    if len(baseline) != len(clubs) or {c for c, _ in baseline} != set(clubs):
        raise ValueError("Incomplete baseline")
    stay = dict(split)[origin]
    hybrid = [[origin, stay]] + [[c, (1-stay)*p] for c, p in conditional(baseline, origin)]
    return {"two-stage": split, "hybrid": sorted(hybrid, key=lambda r: (-r[1], r[0]))}


def conditional(ranking, origin):
    others = [(c, v) for c, v in ranking if c != origin]
    total = sum(v for _, v in others)
    return [(c, v/total) for c, v in others]


def compare(public, private, today, version=None):
    """Use the identical pre-move eligibility and snapshot for each experiment's controls and challengers."""
    from collections import defaultdict
    from prospective import eligible_moves
    from shadow import load_day, metrics, STAGES

    totals = defaultdict(lambda: defaultdict(list))
    last = None
    missed = 0
    for _, saved, pid, trade, club, _, row in eligible_moves(public, today):
        if trade:
            continue
        if saved != last:
            batch = load_day(public, private, saved, version or STAGES)
            last = saved
        if batch is None:
            missed += 1
            continue
        origin = row["origin"]
        models = {k: row["models"][k] for k in ("combined", "combined+")}
        models.update(batch[str(pid)])
        for name, ranking in models.items():
            p = dict(ranking)[origin]
            returned = club == origin
            totals["stay"][name].append([p, float(returned), (p-returned)**2,
                                        -math.log(p if returned else 1-p)])
            if not returned:
                totals["leave"][name].append(metrics(conditional(ranking, origin), club))
            totals["all"][name].append(metrics(ranking, club))
    return totals, missed


def report(public, private, day, snapshot, version=None):
    from destinations import CODES
    from shadow import load_day, STAGES, VACANCY, COMPETITION, PREFERENCES, OPENINGS
    import gzip
    import json
    import re

    codes = {v: k for k, v in CODES.items()}
    vacancy = version == VACANCY
    focus = {OPENINGS: "shared_slots", VACANCY: "rolling", COMPETITION: "competition", PREFERENCES: "preferences"}.get(version, "two-stage")
    batch = load_day(public, private, day, version or STAGES)
    if batch is None:
        raise ValueError("Missing private run")
    totals, missed = compare(public, private, day, version)
    lines = [f"# Private signing forecasts · {day}", "",
             f"{len(batch)} eligible free agents. All estimates assume an MLB signing.",
             "Return is the estimated chance of re-signing. The three alternatives are conditional on leaving.",
             "Combined+ is the existing return boost. Hybrid uses the learned return rate with Combined's away ranking.",
             f"Excluded {missed} signings without a matching private day."]
    if version == OPENINGS:
        lines[0] = f"# Private dated openings · {day}"
        lines.extend(["Compare each variant with rolling under Destination if leaving. Payroll and return mass are fixed.",
                      "Primary slots excludes utility assignments. Shared slots divides projected time across their listed positions."])
    if vacancy:
        lines[0] = f"# Private destination experiments · {day}"
        lines.extend(["Opening freezes November needs. Vacancy and payroll update one component each.",
                      "Rolling updates both. Changes also measures movement since November.",
                      "Chart substitutes today's projected playing time and forward payroll.",
                      "All six use the same return estimate as two-stage."])
    if version == PREFERENCES:
        lines[0] = f"# Private spending and player ties · {day}"
        lines.extend(["Compare each adjustment with rolling on the same players who changed teams.",
                      "Birthplace uses US state. Connections uses former clubs, shared coaches and selected executives.",
                      "Contracts measures spending and duration. Window measures wins and momentum.",
                      "Preferences combines these proxies. No reported player intentions are used."])
    if version == COMPETITION:
        lines[0] = f"# Private free-agent competition · {day}"
        lines.extend(["Available measures similar unsigned players. Signed tracks clubs that signed or lost a substitute.",
                      "Competition adds both to rolling. Competition+changes adds both to changes.",
                      "Compare first-choice rates in Destination if leaving. All challengers keep the same return probability."])
        scores = totals["leave"]
        if scores:
            for model, base in (("competition", "rolling"), ("competition+changes", "changes")):
                pairs = list(zip(scores[model], scores[base], strict=True))
                delta = sum(a[0]-b[0] for a, b in pairs)/len(pairs)
                lines.append(f"{model} vs {base} · {100*delta:+.2f} percentage points on {len(pairs)} moves.")
    for group, title in [("stay", "Re-signing"), ("leave", "Destination if leaving"), ("all", "All destinations")]:
        n = len(totals[group].get("two-stage", []))
        lines.extend(["", f"## {title} · {n} observations", ""])
        if not n:
            lines.append("Waiting for eligible signings after the first private capture.")
            continue
        if group == "stay":
            lines.extend(["| Model | Mean forecast | Actual | Brier | Log loss |", "|---|---:|---:|---:|---:|"])
        else:
            lines.extend(["| Model | First | Top 5 | Top 10 | Mean rank | Log loss |", "|---|---:|---:|---:|---:|---:|"])
        for name, scores in totals[group].items():
            a, b, c, *tail = [sum(col)/n for col in zip(*scores)]
            detail = f"{c:.4f}" if group == "stay" else f"{c:.2%} | {tail[0]:.2f}"
            lines.append(f"| {name} | {a:.2%} | {b:.2%} | {detail} | {tail[-1]:.4f} |")
    names = {str(p["id"]): re.sub(r"[^\w .’'-]", "", p["name"]) for p in snapshot["players"]}
    lines.extend(["", f"## Latest forecasts · {focus}", "",
                  "| Player | Prior club | Return | Leave | First away | Second | Third |",
                  "|---|---|---:|---:|---|---|---|"])
    rows = []
    for pid, raw in public.execute("SELECT player,payload FROM predictions WHERE day=?", (day,)):
        if str(pid) not in batch:
            continue
        origin = json.loads(gzip.decompress(raw))["origin"]
        ranking = batch[str(pid)][focus]
        stay = dict(ranking)[origin]
        away = " | ".join(f"{codes[c]} {v:.2%}" for c, v in conditional(ranking, origin)[:3])
        rows.append((-stay, f"| {names.get(str(pid), pid)} | {codes[origin]} | {stay:.2%} | {1-stay:.2%} | {away} |"))
    lines.extend(line for _, line in sorted(rows))
    return "\n".join(lines)+"\n"
