"""Offline regression tests for signing admission, opportunity and review."""

import json
import tempfile
import unittest
from hashlib import sha256
from pathlib import Path
from unittest.mock import patch

from arrival_ledger import matches, transaction_window
from opportunity import forecast, losses
from track_arrivals import BUNDLE, audit, capture, checked, review, save_once


def example(year=2025):
    return {
        "year": year,
        "signing": {"minor": False},
        "league": "npb",
        "mlbam": None,
        "method": "candidate",
        "prior_n": 0,
        "usage": [1, 20],
        "source": {
            "name": "Test Player",
            "role": "Starter",
            "age": 26,
            "n": 400,
            "ranks": [50] * 3,
        },
    }


class ArrivalTests(unittest.TestCase):
    def test_transaction_window(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            (folder / "transactions-2026-09-20-2026-10-02.json").write_text('{"transactions":[1]}')
            self.assertEqual(transaction_window(folder, "2026-10-02"), [1])
            with self.assertRaises(ValueError):
                transaction_window(folder, "2026-10-03")
            (folder / "transactions-2026-10-04-2026-10-27.json").write_text('{"transactions":[2]}')
            with self.assertRaises(ValueError):
                transaction_window(folder, "2026-10-27")

    def test_signing_deduplication_and_identity(self):
        event = {
            "id": 1,
            "date": "2024-10-31",
            "typeCode": "SFA",
            "toTeam": {"id": 111},
            "person": {"id": 42, "fullName": "Test Player"},
            "description": "Signed free agent to a minor league contract.",
        }
        bio = {42: {"birthDate": "1998-07-17", "primaryPosition": {"type": "Pitcher"}}}
        other = [
            dict(event, id=2, date="2024-11-20"),
            dict(event, typeCode="ASG", date="2024-10-02"),
        ]
        events = [*other, event, event]
        result, missing = matches({"a": example()}, events, 2025, bio)
        self.assertFalse(missing)
        self.assertEqual(result["a"]["event"], 1)
        self.assertTrue(result["a"]["minor"])
        self.assertFalse(matches({"a": example()}, [dict(event, date="2025-03-18")], 2025, bio)[0])
        self.assertFalse(matches({"a": example(), "b": example()}, events, 2025, bio)[0])
        self.assertFalse(matches({"a": dict(example(), mlbam=77)}, events, 2025, bio)[0])
        self.assertFalse(matches({"a": example()}, events, 2025, {})[0])

    def test_opportunity_labels_cannot_leak(self):
        target = example()
        train = [
            dict(example(2023), target=None),
            dict(example(2024), target={"role": "Reliever", "n": 200}),
        ]
        preds = forecast(train, target)
        self.assertEqual(preds, forecast(train, dict(target, target={"role": "Starter", "n": 500})))
        for pred in preds.values():
            self.assertEqual(pred["volume"], 100)
            self.assertEqual(pred["play"], 0.5)
            self.assertEqual(pred["starter"], 0)
            self.assertNotIn("starter", losses(train[0], pred))
            self.assertEqual(losses(train[1], pred)["role_hit"], 1)
        with self.assertRaises(ValueError):
            forecast(train + [target], target)

    def test_review_is_version_specific(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            raw = b'{"cases":{"a":{}}}'
            (folder / BUNDLE).write_bytes(raw)
            (folder / "completed.json").write_text('{"asOf":"2026-12-16"}')
            event = {"date": "2026-11-10", "event": 1, "minor": True}
            with (
                patch("track_arrivals.COMMITMENT", sha256(raw).hexdigest()),
                patch("track_arrivals.current") as get,
            ):
                get.return_value = ({"a": dict(event)}, {})
                path = capture(folder, folder)
                self.assertEqual(audit(path), (["a"], []))
                review(path, [1])
                self.assertEqual(audit(path), ([], []))
                get.return_value = ({"a": dict(event, minor=False)}, {})
                changed = capture(folder, folder)
                self.assertEqual(audit(changed), (["a"], []))
                get.return_value = ({}, {})
                self.assertEqual(audit(capture(folder, folder)), ([], ["a"]))
                with self.assertRaises(ValueError):
                    save_once(path, {})
                path.write_text(json.dumps(dict(checked(path), entries={})))
                with self.assertRaises(ValueError):
                    checked(path)
