"""Rebuild private shadow parameters and replay on earlier winters only (NumPy)."""
import argparse
import hashlib
import json
import math
from pathlib import Path

import numpy as np

from concentration import winters
from landing import CLUBS, folder
from winter_lab import logistic, ranks


def fit(x, y, origin):
    # Same 25 inputs and regularization as the public Combined model.
    weights = logistic(x, y, .5)
    logits = x @ weights
    probs = np.exp(logits - logits.max(1, keepdims=True))
    expected = (probs / probs.sum(1, keepdims=True)).sum(0)
    observed = np.bincount(y, minlength=len(CLUBS))
    residual = np.log((observed+20)/(expected+20))

    # Give the original club its own intercept while fitting destination effects.
    # Scaling this one indicator reduces its ridge penalty from .5 to .005.
    home = np.eye(len(CLUBS))[origin] * 10
    augmented = np.concatenate([x, home[:, :, None]], axis=2)
    joint = logistic(augmented, y, .5)
    return weights, residual, joint[:-1], 10 * joint[-1]


def replay(years, x, y, origin):
    scores = {}
    for winter in range(2022, 2026):
        train, test = years < winter, years == winter
        w, residual, new, intercept = fit(x[train], y[train], origin[train])
        rate = np.mean(y[train] == origin[train])
        home = np.eye(len(CLUBS))[origin[test]]
        public = x[test] @ w
        boosted = public + home * math.log(29*rate/(1-rate))
        joint = x[test] @ new + home * intercept
        for name, z in (("combined", public), ("return", boosted), ("return + volume", boosted + residual),
                        ("joint", joint), ("joint + volume", joint + residual),
                        ("quarter return + volume", .75 * public + .25 * boosted + residual),
                        ("half return + volume", .5 * public + .5 * boosted + residual)):
            scores.setdefault(name, []).extend(ranks(z, y[test]))
    eligible = years > 2021
    for label, subset in (("all", eligible), ("latest", years == 2025),
                          ("changed", eligible & (y != origin)), ("returned", eligible & (y == origin))):
        print(label, subset.sum(), "first, top five, log loss")
        for name, values in scores.items():
            print(name, np.asarray(values)[subset[eligible]].mean(0)[[0, 1, 4]].round(5))


def build(output):
    years, x, y, origin, *_ = map(np.array, zip(*winters()))
    replay(years, x, y, origin)
    w, residual, joint, intercept = fit(x, y, origin)
    source = (folder / "landing-2026.json").read_bytes()
    weights, _, profiles = json.loads(source)
    np.testing.assert_allclose(w, weights[0], atol=1e-8)
    # The exposure reference includes all eligible MLB profiles at November 1.
    # Set price-related columns to zero, including the listed-player indicator.
    population = np.array([rows for _, rows in profiles.values()])[:, :, :25]
    population[:, :, [4, 5, 7]] = 0
    exposure = (population @ w).mean(0)
    result = dict(season=2026, source=hashlib.sha256(source).hexdigest(),
                  clubs=CLUBS, residual=residual.tolist(), exposure=exposure.tolist(),
                  joint=joint.tolist(), intercept=float(intercept))
    output.write_text(json.dumps(result, allow_nan=False, sort_keys=True), encoding="ascii")
    print("Trained on", len(y), "signings. Reference profiles", len(population), "intercept", intercept)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=folder/"shadow-2026.json")
    build(parser.parse_args().output)
