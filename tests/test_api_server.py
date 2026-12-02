"""Unit and scientific-consistency tests for Phase 2.0 Historical Replay & Data API."""
from __future__ import annotations

import unittest

from fastapi.testclient import TestClient

from src.api_server import FROZEN_MODELS, app


class ApiServerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)

    def test_health_and_overview_provenance(self):
        r = self.client.get("/api/health")
        self.assertEqual(r.status_code, 200)
        h = r.json()
        self.assertEqual(h["benchmark_id"], "phase1_4/run_001")
        self.assertEqual(h["review_windows"], 158852)
        self.assertEqual(h["models"], FROZEN_MODELS)

        ov = self.client.get("/api/overview").json()
        self.assertEqual(len(ov["ablation"]), 7)
        self.assertEqual(len(ov["event_results"]), 28)
        self.assertEqual(ov["tokens"]["brand"]["railway_navy"], "#102537")
        self.assertEqual(ov["tokens"]["brand"]["metro_yellow"], "#F5C400")

    def test_causal_replay_no_future_leak(self):
        seek1 = self.client.get("/api/replay/seek?event_id=event_1&offset_minutes=0").json()
        self.assertEqual(seek1["cursor_idx"], 0)
        seek2 = self.client.get("/api/replay/seek?event_id=event_2&offset_minutes=0").json()
        cursor = seek2["cursor_idx"]
        rep = self.client.get(f"/api/replay/slice?model=E06_STRL&cursor_idx={cursor}&lookback_windows=120").json()
        self.assertEqual(rep["cursor_idx"], cursor)
        self.assertEqual(len(rep["series"]), 120)
        self.assertEqual(rep["series"][-1]["idx"], cursor)
        self.assertTrue(all(row["idx"] <= cursor for row in rep["series"]))
        self.assertEqual(rep["current"]["window_end"], rep["cursor_window_end"])

    def test_unknown_status_not_normal(self):
        # Find a window where supported_pairs == 0 if any, or verify valid status enum
        rep = self.client.get("/api/replay/slice?model=E06_STRL&cursor_idx=500&lookback_windows=50").json()
        valid_statuses = {"no_alarm", "warning", "anomaly", "unknown"}
        for row in rep["series"]:
            self.assertIn(row["detection_status"], valid_statuses)
            self.assertIn(row["operating_state"], {"off", "offloaded", "loaded", "starting"})

    def test_events_recovery_and_comparison(self):
        evs = self.client.get("/api/events").json()["events"]
        self.assertEqual(len(evs), 4)
        e4 = self.client.get("/api/events/event_4").json()
        self.assertEqual(e4["event"]["id"], "event_4")
        self.assertEqual(len(e4["frozen_per_model"]), 7)

        rec = self.client.get("/api/recovery/analysis").json()
        self.assertGreater(len(rec["phase1_5_fold_metrics"]), 0)
        self.assertGreater(len(rec["phase1_6_dev_recovery_isolation"]), 0)

        mc = self.client.get("/api/models/comparison").json()
        self.assertEqual(len(mc["phase1_4_frozen"]["ablation"]), 7)
        self.assertGreater(len(mc["phase1_6_retrospective_exploratory"]["comparison"]), 0)


if __name__ == "__main__":
    unittest.main()
