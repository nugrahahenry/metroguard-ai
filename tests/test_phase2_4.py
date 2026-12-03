"""Unit and scientific consistency tests for Phase 2.4 replay validation and API."""
from __future__ import annotations

import json
import sqlite3
import unittest
from pathlib import Path

import numpy as np

from src.model_registry import DEFAULT_DEMO_MODEL, MODEL_REGISTRY
from src.phase2_4 import (
    DB_DEFAULT,
    FROZEN_14_DIR,
    OUT_DIR_DEFAULT,
    RAW_CSV_DEFAULT,
    RETRO_16_DIR,
    check_provenance,
    compute_streaks,
    validate_windows_table_alignment,
)


class Phase24ValidationTests(unittest.TestCase):
    def test_streak_resets_on_gap_and_unknown(self):
        cont = np.array([1, 1, 1, 1, 1, 2, 2, 2])
        raw = np.array([True, True, True, True, True, True, True, True])
        known = np.array([True, True, False, True, True, True, True, True])
        streaks = compute_streaks(cont, raw, known)
        np.testing.assert_array_equal(streaks, np.array([1, 2, 0, 1, 2, 1, 2, 3]))

    def test_raw_csv_sha256_and_registry_threshold_labels(self):
        prov = check_provenance(RAW_CSV_DEFAULT, FROZEN_14_DIR, RETRO_16_DIR)
        self.assertTrue(prov["raw_csv_sha256_verified"])
        self.assertEqual(prov["raw_sha256"], prov["phase1_6_protocol"]["raw_sha256"])

        e00 = MODEL_REGISTRY["E00_rule"]
        self.assertIn("Rule-Based Detection", e00.display_name)
        self.assertIn("Rule-Based Detection", e00.descriptive_name)
        self.assertEqual(e00.threshold_type, "fixed_rule")
        self.assertNotIn("P99.5", e00.threshold_label)

        m01 = MODEL_REGISTRY["M01_R2_residual_k3"]
        self.assertEqual(m01.threshold_type, "quantile_p99_5")
        self.assertIn("P99.5", m01.threshold_label)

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

            # Audit E-series R0 unsupported windows: frozen raw_alarm/alarm preserved, known=0 for R0 models
            for r0_model in ("E03_residual", "E05_IF_LOF_residual", "E06_STRL"):
                r0_unk = con.execute(
                    "SELECT COUNT(*) FROM scores s JOIN windows w ON w.idx = s.window_idx "
                    "WHERE s.model = ? AND w.supported_pairs = 0 AND s.known = 0",
                    (r0_model,),
                ).fetchone()[0]
                self.assertEqual(r0_unk, 44, f"{r0_model} must mark 44 unsupported R0 windows known=0")

            for non_rec_model in ("E00_rule", "E01_IF", "E02_LOF", "E04_IF_LOF"):
                k0 = con.execute(
                    "SELECT COUNT(*) FROM scores WHERE model = ? AND known = 0",
                    (non_rec_model,),
                ).fetchone()[0]
                self.assertEqual(k0, 0, f"{non_rec_model} does not use recovery reference")

            # Verify E06_STRL frozen alarm sum (569) and raw_alarm sum (2153) remain preserved
            raw_sum, alm_sum = con.execute(
                "SELECT SUM(raw_alarm), SUM(alarm) FROM scores WHERE model = 'E06_STRL'"
            ).fetchone()
            self.assertEqual(int(raw_sum), 2153)
            self.assertEqual(int(alm_sum), 569)
        finally:
            con.close()

    def test_windows_alignment_guard_rejects_mismatch(self):
        import pandas as pd

        con = sqlite3.connect(":memory:")
        try:
            con.execute(
                "CREATE TABLE windows (idx INTEGER, window_start TEXT, window_end TEXT, continuity_id INTEGER, supported_pairs INTEGER)"
            )
            con.execute("INSERT INTO windows VALUES (0, '2020-04-18 00:00:00', '2020-04-18 00:01:00', 1, 5)")
            bad_ref = pd.DataFrame(
                {
                    "window_start": ["2020-04-18 00:05:00"],
                    "window_end": ["2020-04-18 00:06:00"],
                    "continuity_id": [1],
                }
            )
            with self.assertRaises(RuntimeError):
                validate_windows_table_alignment(con, bad_ref, bad_ref)
        finally:
            con.close()

    def test_scientific_freeze_artifacts_present_and_reconciled(self):
        freeze_dir = Path("outputs/scientific_freeze")
        for req in [
            "MASTER-METRICS.csv",
            "EVENT-RESULTS.csv",
            "MODEL-CONFIGURATION.json",
            "EVIDENCE-MANIFEST.json",
            "SCIENTIFIC-FREEZE.md",
            "PRESENTATION-HANDOFF.md",
        ]:
            self.assertTrue((freeze_dir / req).is_file(), f"Missing freeze file: {req}")

        ev_manifest = json.loads((freeze_dir / "EVIDENCE-MANIFEST.json").read_text(encoding="utf-8"))
        m01_v = ev_manifest["verified_m01_k3_recomputation"]
        self.assertEqual(m01_v["detected_events"], "4/4")
        self.assertEqual(m01_v["unknown_windows"], 44)
        self.assertEqual(m01_v["eligible_windows"], 158852)
        self.assertEqual(m01_v["supported_windows"], 158808)
        self.assertAlmostEqual(m01_v["macro_event_coverage_eligible"] * 100.0, 34.9511075631, places=6)
        self.assertAlmostEqual(m01_v["micro_event_coverage_eligible"] * 100.0, 31.1995153473, places=6)
        self.assertAlmostEqual(m01_v["median_detection_delay_minutes"], 22.5, places=4)
        self.assertAlmostEqual(m01_v["max_detection_delay_minutes"], 32.0, places=4)
        self.assertEqual(m01_v["non_event_alarm_episodes"], 51)
        self.assertAlmostEqual(m01_v["non_event_alarm_episodes_per_observed_day"], 0.4772022846, places=6)
        self.assertAlmostEqual(m01_v["non_event_alarm_duration_minutes"], 275.0, places=4)
        self.assertAlmostEqual(m01_v["global_threshold"], 0.961340000000002, places=12)

        # Verify MASTER-METRICS.csv denominator_definition distinguishes common vs native support accurately
        import pandas as pd

        master = pd.read_csv(freeze_dir / "MASTER-METRICS.csv")
        m01_native = master[
            (master["model"] == "M01_R2_residual_k3")
            & (master["threshold_mode"] == "global")
            & (master["support_scope"] == "native")
        ].iloc[0]
        m01_common = master[
            (master["model"] == "M01_R2_residual_k3")
            & (master["threshold_mode"] == "global")
            & (master["support_scope"] == "common")
        ].iloc[0]
        self.assertIn("event_eligible=[1434,391,2859,268]", str(m01_native["denominator_definition"]))
        self.assertIn("event_supported=[1434,391,2839,267]", str(m01_native["denominator_definition"]))
        self.assertIn("review_eligible=158808", str(m01_common["denominator_definition"]))
        self.assertIn("event_eligible=[1434,391,2839,267]", str(m01_common["denominator_definition"]))
        self.assertNotIn("2859", str(m01_common["denominator_definition"]))


if __name__ == "__main__":
    unittest.main()
