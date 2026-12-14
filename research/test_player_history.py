"""Test the privacy boundary between frozen rankings and player history."""
import sqlite3
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from player_history import history, validate
from prospective import save, latest_consensus, MARKETS


class HistoryTests(unittest.TestCase):
    def test_market_switch_and_cache(self):
        db = sqlite3.connect(":memory:")
        self.addCleanup(db.close)
        ranking = [[108, .40123], [111, .399], [115, .15], [120, .04977]]
        row = dict(trade=False, models={key: ranking for key in MARKETS[0]})
        row["models"]["combined+"] = [[111, .5], [108, .3], [115, .15], [120, .05]]
        row["models"].update({key+"+": row["models"]["combined+"] for key in MARKETS[0]})
        save(db, "2026-12-13", "time", "revision", {}, {"1": row, "2": row}, [])
        self.assertEqual(latest_consensus(db, "2026-12-13")[:2], [[[108, 2, 0]], [[111, 2, 2]]])
        save(db, "2026-12-14", "time", "revision", {}, {"1": dict(trade=True, models={"control": ranking})}, [])
        with TemporaryDirectory() as temp:
            folder = Path(temp)
            rows = history(db, "2026-12-14", folder, {"1"})
            validate(rows, {"1"})
            self.assertEqual(list(rows), ["1"])
            self.assertEqual(len(rows["1"][0]), 2)
            self.assertEqual(rows["1"][0][1], [[108, 4012], [111, 3990], [115, 1500]])
            self.assertEqual(rows["1"][1][2][0], [111, 5000])
            self.assertEqual(history(db, "2026-12-13", folder, {"1"})["1"], rows["1"][1:])
            rows["1"][1][2][0][1] = "private"
            with self.assertRaises(ValueError):
                validate(rows, {"1"})
