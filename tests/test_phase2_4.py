"""Unit and scientific consistency tests for Phase 2.4 replay validation and API."""
from __future__ import annotations

import json
import sqlite3
import unittest
from pathlib import Path

import numpy as np

from src.model_registry import DEFAULT_DEMO_MODEL, MODEL_REGISTRY
from src.phase2_4 import DB_DEFAULT, OUT_DIR_DEFAULT, compute_streaks


class Phase24ValidationTests(unittest.TestCase):
    def test_streak_resets_on_gap_and_unknown(self):
        cont = np.array([1, 1, 1, 1, 1, 2, 2, 2])
        raw = np.array([True, True, True, True, True, True, True, True])
        known = np.array([True, True, False, True, True, True, True, True])
        streaks = compute_streaks(cont, raw, known)
        np.testing.assert_array_equal(streaks, np.array([1, 2, 0, 1, 2, 1, 2, 3]))

    def test_provenance_manifest_and_m01_parity(self):
        manifest_path = OUT_DIR_DEFAULT / "replay-provenance-manifest.json"
        val_path = OUT_DIR_DEFAULT / "validation-report.json"
        self.assertTrue(manifest_path.is_file(), "replay-provenance-manifest.json must exist")
        self.assertTrue(val_path.is_file(), "validation-report.json must exist")

        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        self.assertEqual(manifest["selected_demonstration_candidate"], "M01_R2_residual_k3")
        self.assertFalse(manifest["reconstruction_method"]["retrained"])
        self.assertFalse(manifest["reconstruction_method"]["retuned"])

        val = json.loads(val_path.read_text(encoding="utf-8"))
        s = val["M01_R2_residual_k3"]["summary"]
        self.assertEqual(s["detected_events"], 4)
        self.assertAlmostEqual(s["macro_event_coverage_eligible"] * 100.0, 34.951107563149364, places=4)
        self.assertAlmostEqual(s["micro_event_coverage_eligible"] * 100.0, 31.19951534733441, places=4)
        self.assertAlmostEqual(s["median_detection_delay_minutes"], 22.5, places=4)
        self.assertEqual(s["non_event_alarm_episodes"], 51)
        self.assertAlmostEqual(s["non_event_alarm_episodes_per_observed_day"], 0.47720228464492487, places=4)
        self.assertAlmostEqual(s["non_event_alarm_duration_minutes"], 275.0, places=4)
        self.assertEqual(s["review_windows_eligible"], 158852)
        self.assertEqual(s["review_windows_supported"], 158808)
        self.assertEqual(s["unknown_windows"], 44)

        delays = {e["event_id"]: e["detection_delay_minutes"] for e in val["M01_R2_residual_k3"]["events"]}
        self.assertEqual(delays, {"event_1": 27.0, "event_2": 0.0, "event_3": 18.0, "event_4": 32.0})

    def test_sqlite_cache_schema_and_registry(self):
        con = sqlite3.connect(DB_DEFAULT)
        try:
            models = {r[0] for r in con.execute("SELECT DISTINCT model FROM scores").fetchall()}
            self.assertEqual(models, set(MODEL_REGISTRY.keys()))
            self.assertEqual(DEFAULT_DEMO_MODEL, "M01_R2_residual_k3")
            r2_rows = con.execute("SELECT COUNT(*) FROM recovery_r2").fetchone()[0]
            self.assertEqual(r2_rows, 158852)
            unk = con.execute(
                "SELECT COUNT(*) FROM scores WHERE model = 'M01_R2_residual_k3' AND known = 0"
            ).fetchone()[0]
            self.assertEqual(unk, 44)
        finally:
            con.close()


if __name__ == "__main__":
    unittest.main()
