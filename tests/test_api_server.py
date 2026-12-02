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

        ov = self.client.get("/api/overview").json()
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
        self.assertEqual(cur["streak"], 0)
        self.assertEqual(rep["decision_context"]["status"], "unknown")

    def test_events_recovery_and_comparison(self):
        evs = self.client.get("/api/events").json()["events"]
        self.assertEqual(len(evs), 4)
        e4 = self.client.get("/api/events/event_4").json()
        self.assertEqual(e4["event"]["id"], "event_4")
        self.assertEqual(len(e4["frozen_per_model"]), 7)
        self.assertIn("M01_R2_residual_k3", e4["model_scores"])

        rec = self.client.get("/api/recovery/analysis").json()
        self.assertGreater(len(rec["phase1_5_fold_metrics"]), 0)
        self.assertGreater(len(rec["phase1_6_dev_recovery_isolation"]), 0)

        mc = self.client.get("/api/models/comparison").json()
        self.assertEqual(len(mc["phase1_4_frozen"]["ablation"]), 7)
        self.assertGreater(len(mc["phase1_6_retrospective_exploratory"]["comparison"]), 0)


if __name__ == "__main__":
    unittest.main()
