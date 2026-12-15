"""Frozen research contracts. A different market, candidate universe or cutoff is a new test."""

TARGETS = {
    "return": ("signing", 2, "Brier"),
    "away": ("signing", 29, "log_loss"),
    "full": ("signing", 30, "log_loss"),
    "winter_move": ("winter", 2, "Brier"),
    "winter_buyer": ("winter", 29, "log_loss"),
    "deadline_move": ("deadline", 2, "Brier"),
    "deadline_buyer": ("deadline", 29, "log_loss"),
}


def contract(target):
    market, choices, metric = TARGETS[target]
    return dict(target=target, market=market, choices=choices, primary=metric,
                cutoff="July 1" if market == "deadline" else "November 1",
                end="official deadline inclusive" if market == "deadline" else "February 28 inclusive",
                rolling="strictly earlier dates only", confirmation="new frozen forecasts only")


def check_cases(rows, expected):
    """Require a common decision date and exactly one observed outcome per player-winter."""
    seen = set()
    for year, club, home, player, day, _ in rows:
        key = year, player
        if not player or key in seen or key not in expected:
            raise ValueError("Unmatched or repeated player-winter")
        if not f"{year}-11-01" <= day <= f"{year+1}-02-28":
            raise ValueError("Signing outside the locked winter")
        if not 0 <= club < 30 or not 0 <= home < 30:
            raise ValueError("Unknown club")
        seen.add(key)
    return expected - seen


def reliability_svg(results, label="Return"):
    """Private chart, fixed axes and one panel per return comparator."""
    series = [(k, v) for k, v in results.items() if isinstance(v, dict) and "brier" in v]
    width = 240*len(series)
    svg = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} 295">',
           '<rect width="100%" height="100%" fill="white"/>',
           '<g font-family="sans-serif" font-size="13" fill="#163647">',
           f'<text x="16" y="20">{label} frequency by predicted probability · diagonal indicates agreement</text>']
    for i, (name, values) in enumerate(series):
        svg.extend([f'<g transform="translate({i*240+30},54)">',
                    f'<text y="-9">{name} · Brier {values["brier"]:.4f}</text>',
                    '<path d="M0 0V180H180M0 180L180 0" stroke="#8b9ba5" fill="none"/>',
                    '<text x="-12" y="5">1</text><text x="-12" y="194">0</text>',
                    '<text x="175" y="194">1</text><text x="57" y="218">Predicted</text>'])
        for row in values["calibration"]:
            p, obs = row["predicted"], row["observed"]
            svg.append(f'<circle cx="{180*p}" cy="{180*(1-obs)}" r="4" fill="#097568" opacity=".72">'
                       f'<title>{p:.1%} predicted, {obs:.1%} observed, n={row["n"]}</title></circle>')
        svg.append("</g>")
    return "".join(svg+["</g></svg>"])
