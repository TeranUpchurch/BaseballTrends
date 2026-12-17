"""Small, offline fixtures for the international research pipeline."""

import unittest
from copy import deepcopy

from transition_dataset import features, identify, line, rank
from transition_replay import METHODS, evaluate, replay
from transition_sources import inputs


def example(year, pid, role="Starter"):
    source = line(str(pid), "Lee", 200, role, 12, 46, 0.02)
    target = line(pid, "Lee", 130, role, 9, 26, 0.03)
    return {
        "year": year,
        "mlbam": pid,
        "league": "npb",
        "source": source,
        "target": target,
        "prior_n": 0,
        "prior": None,
        "base": [0.08, 0.22, 0.03],
        "mapped": [0.07, 0.25, 0.02],
        "debut": year,
        "method": "register",
        "overlap": False,
    }


class TransitionTests(unittest.TestCase):
    def test_manifest(self):
        jobs = list(inputs())
        self.assertEqual(len(jobs), 70)
        self.assertEqual(len(dict(jobs)), len(jobs))
        self.assertNotIn("kbo-2018-bat.html", dict(jobs))

    def test_identity_fails_closed(self):
        p = {"id": "42", "name": "Kim, Young", "age": 25}
        people = {1: (1999, 2025), 2: (1999, 2025)}
        names = {"kim young": [1, 2]}
        self.assertEqual(identify(p, 2024, names, {}, people), (None, "ambiguous"))
        self.assertEqual(identify(p, 2024, names, {"42": {1}}, people), (1, "register"))
        self.assertEqual(identify(p, 2024, names, {"42": {1, 2}}, people), (None, "conflict"))
        self.assertEqual(identify(p, 2024, {"kim young": [2]}, {}, people), (2, "name_age"))
        self.assertEqual(
            identify(p, 2024, names, {"42": {1}}, {1: (2005, 2025)}), (None, "conflict")
        )

    def test_prior_only_and_role_specific_reference(self):
        row = example(2025, 7)
        rank([row["source"]])
        previous = line(7, "Lee", 300, "Starter", 30, 60, 0.02)
        other = line(8, "Yu", 200, "Reliever", 40, 80, 0.04)
        history = {(year, True): {} for year in range(2021, 2026)}
        history[2023, True] = {7: previous}
        history[2024, True] = {8: other, 9: line(9, "A", 200, "Starter", 16, 48, 0.03)}
        history[2025, True] = {7: row["target"]}
        features(row, history, True)
        self.assertEqual(row["prior_n"], 300)
        self.assertEqual(row["base"], [0.08, 0.24, 0.03])
        self.assertFalse(row["overlap"])

    def test_no_future_labels_or_destination_roles(self):
        rows = [example(y, y) for y in range(2019, 2027)]
        original = replay(rows)
        changed = deepcopy(rows)
        changed[-2]["target"].update(values=[0.5, 0.5, 0.5], role="Reliever")
        altered = replay(changed)
        self.assertEqual([r["predicted"] for r in original], [r["predicted"] for r in altered])
        self.assertTrue(altered[-2]["switch"])
        self.assertEqual([r["train"] for r in original[-2:]], [6, 6])
        self.assertEqual(set(original[-1]["predicted"]), set(METHODS))

    def test_overlap_and_small_samples(self):
        a, b, c = (example(2025, i) for i in range(3))
        a["overlap"] = True
        b["target"]["n"] = 50
        self.assertEqual([r["id"] for r in replay([a, b, c])], [2])
        self.assertEqual([r["id"] for r in replay([a, b, c], 25)], [1, 2])

    def test_calibration_is_frozen(self):
        rows = [example(y, y) for y in range(2019, 2027)]
        before = evaluate(rows)
        rows[-1]["target"]["values"] = [0.9, 0.9, 0.9]
        after = evaluate(rows)
        self.assertEqual(
            before["intervals"]["pitchers"]["radius"], after["intervals"]["pitchers"]["radius"]
        )
        self.assertEqual(after["intervals"]["pitchers"]["covered"], [1, 1, 1])
