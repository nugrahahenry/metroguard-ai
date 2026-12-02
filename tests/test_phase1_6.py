"""Unit tests for Phase 1.6 model refinement, state-conditioned thresholds, and unknown-reset persistence."""
from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

import numpy as np
import pandas as pd

from src import phase1_2 as p
from src import phase1_6 as m


class Phase16Tests(unittest.TestCase):
    def test_unknown_remains_nan_not_zero(self):
        # Construct pairs only for state 'off'; 'starting' is unsupported (<30 pairs)
        rows = []
        t0 = pd.Timestamp("2020-02-01 00:00:00")
        for i in range(40):
            rows.append(
                {
                    "window_start": t0 + pd.Timedelta(minutes=i // 2),
                    "timestamp": t0 + pd.Timedelta(seconds=30 * i),
                    "state": "off",
                    "pressure_initial": 8.2,
                    "rate": 0.1,
                    "prior_state_age": 10.0,
                    "pressure_bin": 8,
                    "phase": "early",
                }
            )
        pairs = pd.DataFrame(rows)
        tables = m.fit_recovery_tables(pairs, min_pairs=30)

        w = pd.DataFrame(
            {
                "window_start": [t0, t0 + pd.Timedelta(minutes=1)],
                "window_end": [t0 + pd.Timedelta(minutes=1), t0 + pd.Timedelta(minutes=2)],
                "continuity_id": [1, 1],
                "window_state": ["off", "starting"],
            }
        )
        q_pairs = pd.DataFrame(
            [
                {
                    "window_start": t0,
                    "timestamp": t0 + pd.Timedelta(seconds=10),
                    "state": "off",
                    "pressure_initial": 8.2,
                    "rate": 0.0,
                    "prior_state_age": 10.0,
                    "pressure_bin": 8,
                    "phase": "early",
                },
                {
                    "window_start": t0 + pd.Timedelta(minutes=1),
                    "timestamp": t0 + pd.Timedelta(minutes=1, seconds=10),
                    "state": "starting",
                    "pressure_initial": 8.2,
                    "rate": -0.5,
                    "prior_state_age": 5.0,
                    "pressure_bin": 8,
                    "phase": "early",
                },
            ]
        )
        res = m.recovery_window_scores(q_pairs, w, tables, "R2_phase")
        self.assertTrue(np.isfinite(res.loc[0, "score"]))
        self.assertTrue(np.isnan(res.loc[1, "score"]))
        self.assertEqual(int(res.loc[1, "supported_pairs"]), 0)

    def test_persistence_resets_on_gap_and_unknown(self):
        w = pd.DataFrame({"continuity_id": [1, 1, 1, 1, 1, 1, 1, 2, 2, 2]})
        raw_alarm = np.array([True, True, True, True, True, True, True, True, True, True])
        # Window index 2 is unknown -> breaks streak [0,1] and [3,4,5,6]; gap at idx 7 breaks streak
        known = np.array([True, True, False, True, True, True, True, True, True, True])
        out = m.persistence_with_unknown(w, raw_alarm, known, k=3)
        expected = np.array([False, False, False, False, False, True, True, False, False, True])
        np.testing.assert_array_equal(out, expected)

    def test_state_conditioned_threshold_and_fallback(self):
        rng = np.random.default_rng(7)
        cal_scores = np.concatenate([rng.normal(0.0, 0.1, 1200), rng.normal(2.0, 0.1, 50), [np.nan]])
        cal_states = np.array(["off"] * 1200 + ["loaded"] * 50 + ["starting"])
        spec = m.fit_thresholds(cal_scores, cal_states, q=0.995, min_state_windows=1000)

        self.assertFalse(spec["state_fallback"]["off"])
        self.assertTrue(spec["state_fallback"]["loaded"])
        self.assertTrue(spec["state_fallback"]["starting"])
        self.assertAlmostEqual(spec["state_thresholds"]["loaded"], spec["global_threshold"])
        self.assertLess(spec["state_thresholds"]["off"], spec["global_threshold"])

        raw_a, known, th_arr, fb_arr = m.apply_threshold(
            np.array([0.5, 0.5, np.nan]),
            np.array(["off", "loaded", "off"]),
            spec,
            mode="state_conditioned",
        )
        self.assertTrue(raw_a[0])
        self.assertFalse(raw_a[1])
        self.assertFalse(raw_a[2])
        self.assertTrue(known[0] and known[1] and not known[2])
        self.assertFalse(fb_arr[0])
        self.assertTrue(fb_arr[1])

    def test_recovery_fitting_isolation(self):
        t0 = pd.Timestamp("2020-02-01 00:00:00")
        pairs = pd.DataFrame(
            {
                "window_start": [t0] * 40,
                "timestamp": [t0 + pd.Timedelta(seconds=i) for i in range(40)],
                "state": ["off"] * 20 + ["loaded"] * 20,
                "pressure_initial": [8.5] * 40,
                "rate": [0.1] * 20 + [1.2] * 20,
                "prior_state_age": [15.0] * 40,
                "pressure_bin": [8] * 40,
                "phase": ["early"] * 40,
            }
        )
        tables = m.fit_recovery_tables(pairs, min_pairs=15)
        val_pairs = pairs.copy()
        val_pairs["rate"] = 999.0
        z_g, _ = m.predict_recovery(val_pairs, tables, "R_global")
        z_0, _ = m.predict_recovery(val_pairs, tables, "R0_state")
        np.testing.assert_allclose(z_g, np.full(40, 0.65))
        np.testing.assert_allclose(z_0[:20], np.full(20, 0.1))
        np.testing.assert_allclose(z_0[20:], np.full(20, 1.2))

    def test_synthetic_end_to_end_dev_and_retrospective(self):
        # Create a compact synthetic dataset spanning before & after event_1
        rows = []
        t0 = pd.Timestamp("2020-04-17 18:00:00")
        rng = np.random.default_rng(42)
        for i in range(6 * 60 * 6 + 6 * 60 * 2):  # 8 hours at 10s sampling = 2880 rows
            ts = t0 + pd.Timedelta(seconds=10 * i)
            mc = 7.0 if (i // 6) % 2 == 0 else 4.0
            res = 8.5 + 0.05 * ((i % 6))
            if ts >= pd.Timestamp("2020-04-18 00:00:00"):
                res -= 0.4
            rows.append(
                {
                    "timestamp": ts,
                    "TP2": 8.0 + rng.normal(0, 0.02),
                    "TP3": 8.5 + rng.normal(0, 0.02),
                    "H1": 0.0,
                    "DV_pressure": 0.0,
                    "Reservoirs": res + rng.normal(0, 0.01),
                    "Oil_temperature": 55.0,
                    "Motor_current": mc,
                    "COMP": 0,
                    "DV_eletric": 1 if mc > 5.5 else 0,
                    "Towers": 0,
                    "MPG": 0,
                    "LPS": 0,
                    "Pressure_switch": 0,
                    "Oil_level": 0,
                    "Caudal_impulses": 1,
                }
            )
        with tempfile.TemporaryDirectory() as td:
            td_path = Path(td)
            raw_csv = td_path / "syn.csv"
            pd.DataFrame(rows).to_csv(raw_csv, index=False)
            ev_yaml = td_path / "events.yaml"
            ev_yaml.write_text(
                "events:\n  - id: event_1\n    start: 2020-04-18 00:00:00\n    end: 2020-04-18 01:00:00\n",
                encoding="utf-8",
            )
            dev_cfg = td_path / "dev.yaml"
            dev_cfg.write_text(
                "\n".join(
                    [
                        "window_seconds: 60",
                        "max_gap_seconds: 15",
                        "min_samples: 5",
                        "training_cap: 100",
                        "if_estimators: 20",
                        "if_seed: 42",
                        "lof_neighbors: 10",
                        "score_batch_size: 256",
                        "pressure_bin_bar: 1.0",
                        "state_age_cutoff_seconds: 60",
                        "minimum_pairs: 10",
                        "threshold_quantile: 0.995",
                        "min_state_calibration_windows: 20",
                        "fusion_weights: [1.0, 1.0, 1.0]",
                        "persistence_k: 3",
                        "folds:",
                        "  - name: fold_a",
                        "    fit_fraction: 0.4",
                        "    cal_fraction: 0.2",
                        "    val_fraction: 0.2",
                        "  - name: fold_b",
                        "    fit_fraction: 0.6",
                        "    cal_fraction: 0.2",
                        "    val_fraction: 0.2",
                        "threshold_modes: [global, state_conditioned]",
                    ]
                ),
                encoding="utf-8",
            )
            retro_cfg = td_path / "retro.yaml"
            retro_cfg.write_text(
                "\n".join(
                    [
                        "window_seconds: 60",
                        "max_gap_seconds: 15",
                        "min_samples: 5",
                        "calibration_fraction: 0.25",
                        "training_cap: 100",
                        "if_estimators: 20",
                        "if_seed: 42",
                        "lof_neighbors: 10",
                        "score_batch_size: 256",
                        "pressure_bin_bar: 1.0",
                        "state_age_cutoff_seconds: 60",
                        "minimum_pairs: 10",
                        "threshold_quantile: 0.995",
                        "min_state_calibration_windows: 20",
                        "fusion_weights: [1.0, 1.0, 1.0]",
                        "persistence_k: 3",
                        "threshold_modes: [global, state_conditioned]",
                    ]
                ),
                encoding="utf-8",
            )
            dev_df = m.run_dev(raw_csv, td_path / "dev_out", dev_cfg, ev_yaml)
            self.assertEqual(len(dev_df), 2 * 2 * 2 * len(m.ALL_MODELS))
            retro_df = m.run_retrospective(raw_csv, td_path / "retro_out", retro_cfg, ev_yaml)
            self.assertEqual(len(retro_df), 2 * 2 * len(m.ALL_MODELS))


if __name__ == "__main__":
    unittest.main()
