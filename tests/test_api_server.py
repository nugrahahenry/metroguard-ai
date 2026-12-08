"""Unit and scientific-consistency tests for Phase 2.0 / 2.4 Historical Replay & Data API."""
from __future__ import annotations

import sqlite3
import unittest

from fastapi.testclient import TestClient

from src.api_server import ALL_MODELS, DB_PATH, app
from src.model_registry import DEFAULT_DEMO_MODEL


class ApiServerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)

    def test_health_and_overview_provenance(self):
        r = self.client.get("/api/health")
        self.assertEqual(r.status_code, 200)
        h = r.json()
        self.assertEqual(h["default_model"], DEFAULT_DEMO_MODEL)
        self.assertEqual(h["review_windows"], 158852)
        self.assertEqual(h["models"], ALL_MODELS)
        self.assertEqual(len(h["registry"]), len(ALL_MODELS))
        self.assertEqual(h["app_metadata"]["app_version"], "2.0.0")
        self.assertEqual(h["app_metadata"]["selected_candidate"], DEFAULT_DEMO_MODEL)

        ov = self.client.get("/api/overview").json()
        self.assertEqual(ov["app_metadata"], h["app_metadata"])
        self.assertEqual(len(ov["ablation"]), 7)
        self.assertEqual(len(ov["event_results"]), 28)
        self.assertGreaterEqual(len(ov["phase1_6_retro_comparison"]), 8)
        self.assertEqual(ov["tokens"]["brand"]["railway_navy"], "#102537")
        self.assertEqual(ov["tokens"]["brand"]["metro_yellow"], "#F5C400")

    def test_causal_replay_no_future_leak_and_model_switching(self):
        seek1 = self.client.get("/api/replay/seek?event_id=event_1&offset_minutes=0").json()
        self.assertEqual(seek1["cursor_idx"], 0)
        seek2 = self.client.get("/api/replay/seek?event_id=event_2&offset_minutes=0").json()
        cursor = seek2["cursor_idx"]

        # Primary M01+k3 uses R2 recovery family
        rep_m01 = self.client.get(
            f"/api/replay/slice?model=M01_R2_residual_k3&cursor_idx={cursor}&lookback_windows=120"
        ).json()
        self.assertEqual(rep_m01["cursor_idx"], cursor)
        self.assertEqual(len(rep_m01["series"]), 120)
        self.assertEqual(rep_m01["series"][-1]["idx"], cursor)
        self.assertTrue(all(row["idx"] <= cursor for row in rep_m01["series"]))
        self.assertEqual(rep_m01["current"]["active_recovery_family"], "R2")
        self.assertIsNotNone(rep_m01["current"]["active_expected_rate"])
        self.assertIn("decision_context", rep_m01)

        # Frozen E06 uses R0 recovery family, NOT R2
        rep_e06 = self.client.get(
            f"/api/replay/slice?model=E06_STRL&cursor_idx={cursor}&lookback_windows=20"
        ).json()
        self.assertEqual(rep_e06["current"]["active_recovery_family"], "R0")
        self.assertNotEqual(
            rep_e06["current"]["active_expected_rate"],
            rep_m01["current"]["active_expected_rate"],
        )

        # Pure IF baseline has recovery family "none"
        rep_e01 = self.client.get(
            f"/api/replay/slice?model=E01_IF&cursor_idx={cursor}&lookback_windows=20"
        ).json()
        self.assertEqual(rep_e01["current"]["active_recovery_family"], "none")
        self.assertIsNone(rep_e01["current"]["active_expected_rate"])

    def test_seek_rejects_malformed_timestamp_without_boundary_fallback(self):
        response = self.client.get("/api/replay/seek?timestamp=not-a-timestamp")
        self.assertIn(response.status_code, (400, 422))
        self.assertIn("timestamp", response.json()["detail"])

        iso_t = self.client.get("/api/replay/seek?timestamp=2020-04-19T04:16:00")
        spaced_t = self.client.get("/api/replay/seek?timestamp=2020-04-19%2004:16:00")
        zero_frac = self.client.get("/api/replay/seek?timestamp=2020-04-19T04:16:00.000")
        self.assertEqual(iso_t.status_code, 200)
        self.assertEqual(iso_t.json(), spaced_t.json())
        self.assertEqual(zero_frac.status_code, 200)
        self.assertEqual(zero_frac.json(), iso_t.json())
        self.assertEqual(zero_frac.json()["window_end"], "2020-04-19 04:16:00")

        fractional = self.client.get("/api/replay/seek?timestamp=2020-04-19T04:16:00.500")
        self.assertEqual(fractional.status_code, 200)
        # Non-zero fractional requests must be evaluated at their requested instant
        # and advance strictly past the :00 window boundary.
        self.assertGreater(fractional.json()["window_end"], "2020-04-19 04:16:00")
        self.assertEqual(fractional.json()["cursor_idx"], iso_t.json()["cursor_idx"] + 1)

    def test_replay_and_sensor_contract_reports_cursor_clamping(self):
        replay = self.client.get(
            "/api/replay/slice?model=M01_R2_residual_k3&cursor_idx=9999999&lookback_windows=20"
        )
        self.assertEqual(replay.status_code, 200)
        replay_body = replay.json()
        self.assertTrue(replay_body["clamped"])
        self.assertEqual(replay_body["requested_cursor_idx"], 9999999)
        self.assertEqual(replay_body["cursor_idx"], replay_body["max_idx"])
        self.assertEqual(replay_body["requested_lookback_windows"], 20)

        sensors = self.client.get("/api/sensors/slice?cursor_idx=9999999&lookback_windows=20")
        self.assertEqual(sensors.status_code, 200)
        sensor_body = sensors.json()
        self.assertTrue(sensor_body["clamped"])
        self.assertEqual(sensor_body["requested_cursor_idx"], 9999999)
        self.assertEqual(sensor_body["cursor_idx"], sensor_body["max_idx"])

    def test_unknown_window_status_explicit(self):
        con = sqlite3.connect(DB_PATH)
        try:
            row = con.execute(
                "SELECT window_idx FROM scores WHERE model = 'M01_R2_residual_k3' AND known = 0 LIMIT 1"
            ).fetchone()
        finally:
            con.close()
        self.assertIsNotNone(row)
        unk_idx = int(row[0])
        rep = self.client.get(
            f"/api/replay/slice?model=M01_R2_residual_k3&cursor_idx={unk_idx}&lookback_windows=15"
        ).json()
        cur = rep["current"]
        self.assertFalse(cur["known"])
        self.assertIsNone(cur["score"])
        self.assertEqual(cur["detection_status"], "unknown")
        self.assertEqual(cur["data_status"], "unsupported_r2")
        self.assertEqual(cur["streak"], 0)
        self.assertEqual(rep["decision_context"]["status"], "unknown")
        self.assertEqual(rep["decision_context"]["data_status"], "unsupported_r2")

    def test_e_series_unsupported_r0_does_not_regress_to_no_alarm(self):
        con = sqlite3.connect(DB_PATH)
        try:
            row = con.execute(
                "SELECT idx FROM windows WHERE supported_pairs = 0 LIMIT 1"
            ).fetchone()
            neg_row = con.execute(
                "SELECT window_idx FROM scores WHERE model = 'M04_IF_R2_k3' AND known = 1 AND score < 0 LIMIT 1"
            ).fetchone()
        finally:
            con.close()
        self.assertIsNotNone(row)
        self.assertIsNotNone(neg_row)
        r0_unk_idx = int(row[0])

        for r0_model in ("E03_residual", "E05_IF_LOF_residual", "E06_STRL"):
            rep = self.client.get(
                f"/api/replay/slice?model={r0_model}&cursor_idx={r0_unk_idx}&lookback_windows=12"
            ).json()
            cur = rep["current"]
            self.assertFalse(cur["known"])
            self.assertIsNone(cur["score"])
            self.assertEqual(cur["detection_status"], "unknown")
            self.assertEqual(cur["data_status"], "unsupported_r0")
            self.assertEqual(cur["historical_decision"], "no_alarm")
            self.assertEqual(rep["decision_context"]["status"], "unknown")
            self.assertEqual(rep["decision_context"]["data_status"], "unsupported_r0")
            self.assertEqual(rep["decision_context"]["historical_decision"], "no_alarm")

        # Negative score window returns negative float cleanly (never clamped)
        neg_idx = int(neg_row[0])
        rep_neg = self.client.get(
            f"/api/replay/slice?model=M04_IF_R2_k3&cursor_idx={neg_idx}&lookback_windows=12"
        ).json()
        self.assertLess(rep_neg["current"]["score"], 0.0)
        self.assertLess(rep_neg["decision_context"]["score"], 0.0)

        # Rule-Based Detection distinguishes fixed rule threshold from P99.5
        rep_e00 = self.client.get(
            f"/api/replay/slice?model=E00_rule&cursor_idx={r0_unk_idx}&lookback_windows=12"
        ).json()
        self.assertEqual(rep_e00["threshold_type"], "fixed_rule")
        self.assertIn("Rule-Based Detection", rep_e00["model_spec"]["display_name"])
        self.assertNotIn("P99.5", rep_e00["threshold_label"])
        self.assertNotIn("P99.5", rep_e00["decision_context"]["decision_reason_engineering"])

    def test_events_recovery_and_comparison(self):
        evs = self.client.get("/api/events").json()["events"]
        self.assertEqual(len(evs), 4)
        e4_sum = next(e for e in evs if e["id"] == "event_4")
        m01_e4 = next(m for m in e4_sum["per_model_phase1_6"] if m["model"] == "M01_R2_residual_k3")
        self.assertTrue(m01_e4["detected"])
        self.assertEqual(m01_e4["first_alarm"], "2020-07-15 15:02:00")
        self.assertIsInstance(m01_e4["first_alarm_idx"], int)
        # Verify E06_STRL missed event_4 -> first_alarm_idx is None
        e06_e4 = next(m for m in e4_sum["per_model"] if m["model"] == "E06_STRL")
        self.assertFalse(e06_e4["detected"])
        self.assertIsNone(e06_e4["first_alarm_idx"])

        # Jump to M01 first_alarm_idx and verify cursor sits strictly on active persistent alarm
        fa_rep = self.client.get(
            f"/api/replay/slice?model=M01_R2_residual_k3&cursor_idx={m01_e4['first_alarm_idx']}&lookback_windows=10"
        ).json()
        self.assertEqual(fa_rep["cursor_window_end"], "2020-07-15 15:02:00")
        self.assertEqual(fa_rep["current"]["detection_status"], "anomaly")
        self.assertTrue(fa_rep["current"]["alarm"])

        e4 = self.client.get("/api/events/event_4").json()
        self.assertEqual(e4["event"]["id"], "event_4")
        self.assertEqual(len(e4["frozen_per_model"]), 7)
        self.assertIn("M01_R2_residual_k3", e4["model_scores"])
        self.assertEqual(
            next(m for m in e4["phase1_6_retrospective_per_model"] if m["model"] == "M01_R2_residual_k3")["first_alarm_idx"],
            m01_e4["first_alarm_idx"],
        )

        rec = self.client.get("/api/recovery/analysis").json()
        self.assertGreater(len(rec["phase1_5_fold_metrics"]), 0)
        self.assertGreater(len(rec["phase1_6_dev_recovery_isolation"]), 0)

        mc = self.client.get("/api/models/comparison").json()
        self.assertEqual(len(mc["phase1_4_frozen"]["ablation"]), 7)
        self.assertGreater(len(mc["phase1_6_retrospective_exploratory"]["comparison"]), 0)


if __name__ == "__main__":
    unittest.main()
