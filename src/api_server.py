"""Phase 2.0 — Historical Replay Engine & Data API (FastAPI).

Reads frozen Phase 1.4 artifacts, precomputed SQLite replay cache, and Phase 1.5/1.6
research CSVs. Never retrains models at runtime and never reveals future alarm status
beyond the shared replay cursor during causal playback.
"""
from __future__ import annotations

import json
import sqlite3
from functools import lru_cache
from pathlib import Path
from typing import Any

import pandas as pd
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

ROOT = Path(__file__).resolve().parents[1]
FROZEN_DIR = ROOT / "outputs/phase1_4/run_001"
PHASE15_DIR = ROOT / "outputs/phase1_5/run_001"
PHASE16_DEV_DIR = ROOT / "outputs/phase1_6/dev_run_001"
PHASE16_RETRO_DIR = ROOT / "outputs/phase1_6/retrospective_exploratory_001"
DB_PATH = ROOT / "outputs/phase2_cache/metroguard_replay.sqlite"
TOKENS_PATH = ROOT / "configs/design-tokens.json"

FROZEN_MODELS = [
    "E00_rule",
    "E01_IF",
    "E02_LOF",
    "E03_residual",
    "E04_IF_LOF",
    "E05_IF_LOF_residual",
    "E06_STRL",
]
RESIDUAL_MODELS = {"E03_residual", "E05_IF_LOF_residual", "E06_STRL"}


def _get_con() -> sqlite3.Connection:
    if not DB_PATH.is_file():
        raise HTTPException(
            status_code=503,
            detail=f"Replay SQLite cache missing at {DB_PATH}. Run python -m src.build_replay_cache first.",
        )
    con = sqlite3.connect(DB_PATH)
    con.row_factory = sqlite3.Row
    return con


@lru_cache(maxsize=1)
def _load_static_artifacts() -> dict[str, Any]:
    proto = json.loads((FROZEN_DIR / "protocol.json").read_text(encoding="utf-8"))
    validation = json.loads((FROZEN_DIR / "actual-run-validation.json").read_text(encoding="utf-8"))
    tokens = json.loads(TOKENS_PATH.read_text(encoding="utf-8"))
    ablation = pd.read_csv(FROZEN_DIR / "ablation-comparison.csv")
    event_results = pd.read_csv(FROZEN_DIR / "event-results.csv")
    state_counts = pd.read_csv(FROZEN_DIR / "train-state-counts.csv")
    rec_ref = pd.read_csv(FROZEN_DIR / "recovery-reference.csv")
    sensor_desc = pd.read_csv(FROZEN_DIR / "train-sensor-describe.csv").rename(columns={"Unnamed: 0": "stat"})
    sensor_corr = pd.read_csv(FROZEN_DIR / "train-sensor-correlation.csv").rename(columns={"Unnamed: 0": "sensor"})

    thresholds = {r["model"]: float(r["threshold"]) for r in ablation.to_dict("records")}
    persistence = {r["model"]: int(r["persistence"]) for r in ablation.to_dict("records")}
    return {
        "protocol": proto,
        "validation": validation,
        "tokens": tokens,
        "ablation": ablation.where(pd.notna(ablation), None).to_dict("records"),
        "event_results": event_results.where(pd.notna(event_results), None).to_dict("records"),
        "state_counts": state_counts.to_dict("records"),
        "recovery_reference": rec_ref.to_dict("records"),
        "sensor_describe": sensor_desc.to_dict("records"),
        "sensor_correlation": sensor_corr.to_dict("records"),
        "thresholds": thresholds,
        "persistence": persistence,
    }


def _csv_records(path: Path) -> list[dict[str, Any]]:
    if not path.is_file():
        return []
    df = pd.read_csv(path)
    return df.where(pd.notna(df), None).to_dict("records")


def _detection_status(model: str, raw_alarm: bool, alarm: bool, supported_pairs: int) -> str:
    if model in RESIDUAL_MODELS and supported_pairs == 0:
        return "unknown"
    if alarm:
        return "anomaly"
    if raw_alarm:
        return "warning"
    return "no_alarm"


def _annotate_gaps(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    prev_cont = None
    prev_end = None
    out = []
    for r in rows:
        item = dict(r)
        cur_cont = item["continuity_id"]
        cur_end = pd.Timestamp(item["window_end"])
        gap = False
        if prev_cont is not None:
            if cur_cont != prev_cont or (cur_end - prev_end).total_seconds() != 60:
                gap = True
        item["gap_before"] = gap
        prev_cont = cur_cont
        prev_end = cur_end
        out.append(item)
    return out


app = FastAPI(
    title="MetroGuard AI — Historical Replay & Research API",
    version="2.0.0",
    description="Porto Rail Intelligence V1.0 Workstation API backed by frozen Phase 1.4 outputs and Phase 1.5–1.6 diagnostics.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health() -> dict[str, Any]:
    art = _load_static_artifacts()
    con = _get_con()
    try:
        row = con.execute("SELECT COUNT(*) AS n, MIN(window_end) AS first_end, MAX(window_end) AS last_end FROM windows").fetchone()
    finally:
        con.close()
    return {
        "status": "ok",
        "mode": "historical_replay_frozen_benchmark",
        "benchmark_id": "phase1_4/run_001",
        "raw_sha256": art["protocol"]["raw_sha256"],
        "review_windows": int(row["n"]),
        "review_start": row["first_end"],
        "review_end": row["last_end"],
        "models": FROZEN_MODELS,
        "tokens": art["tokens"],
    }


@app.get("/api/overview")
def overview() -> dict[str, Any]:
    art = _load_static_artifacts()
    return {
        "provenance": {
            "benchmark_id": "phase1_4/run_001",
            "benchmark_note": art["protocol"]["benchmark"],
            "raw_sha256": art["protocol"]["raw_sha256"],
            "raw_rows": art["protocol"]["raw_rows"],
            "raw_start": art["protocol"]["raw_start"],
            "raw_end": art["protocol"]["raw_end"],
            "median_gap_seconds": art["protocol"]["median_gap_seconds"],
            "raw_gaps_over_limit": art["protocol"]["gaps_over_limit"],
            "gaps_over_hour": art["protocol"]["gaps_over_hour"],
            "window_audit": art["protocol"]["window_audit"],
            "split": art["protocol"]["split"],
            "config": art["protocol"]["config"],
        },
        "validation": art["validation"],
        "ablation": art["ablation"],
        "event_results": art["event_results"],
        "state_counts": art["state_counts"],
        "recovery_reference": art["recovery_reference"],
        "sensor_describe": art["sensor_describe"],
        "tokens": art["tokens"],
    }


@app.get("/api/events")
def events_index() -> dict[str, Any]:
    art = _load_static_artifacts()
    con = _get_con()
    events_out = []
    try:
        for ev in art["protocol"]["events"]:
            bounds = con.execute(
                "SELECT MIN(idx) AS start_idx, MAX(idx) AS end_idx, COUNT(*) AS n_windows "
                "FROM windows WHERE window_end BETWEEN ? AND ?",
                (ev["start"], ev["end"]),
            ).fetchone()
            pre_idx = con.execute(
                "SELECT idx FROM windows WHERE window_end >= datetime(?, '-30 minutes') ORDER BY idx ASC LIMIT 1",
                (ev["start"],),
            ).fetchone()
            per_model = [r for r in art["event_results"] if r["event_id"] == ev["id"]]
            events_out.append(
                {
                    **ev,
                    "start_idx": int(bounds["start_idx"]),
                    "end_idx": int(bounds["end_idx"]),
                    "preview_start_idx": int(pre_idx["idx"]) if pre_idx else int(bounds["start_idx"]),
                    "n_windows": int(bounds["n_windows"]),
                    "per_model": per_model,
                }
            )
    finally:
        con.close()
    return {"events": events_out}


@app.get("/api/replay/seek")
def replay_seek(
    event_id: str | None = Query(default=None),
    offset_minutes: int = Query(default=-10, ge=-720, le=720),
    timestamp: str | None = Query(default=None),
) -> dict[str, Any]:
    art = _load_static_artifacts()
    con = _get_con()
    try:
        if event_id is not None:
            match = [e for e in art["protocol"]["events"] if e["id"] == event_id]
            if not match:
                raise HTTPException(status_code=404, detail=f"Unknown event_id: {event_id}")
            target_ts = pd.Timestamp(match[0]["start"]) + pd.Timedelta(minutes=offset_minutes)
            row = con.execute(
                "SELECT idx, window_end FROM windows WHERE window_end >= ? ORDER BY idx ASC LIMIT 1",
                (str(target_ts),),
            ).fetchone()
        elif timestamp is not None:
            row = con.execute(
                "SELECT idx, window_end FROM windows WHERE window_end >= ? ORDER BY idx ASC LIMIT 1",
                (timestamp,),
            ).fetchone()
        else:
            row = con.execute("SELECT idx, window_end FROM windows ORDER BY idx ASC LIMIT 1").fetchone()
        if not row:
            row = con.execute("SELECT idx, window_end FROM windows ORDER BY idx DESC LIMIT 1").fetchone()
        return {"cursor_idx": int(row["idx"]), "window_end": row["window_end"]}
    finally:
        con.close()


@app.get("/api/replay/timeline")
def replay_timeline(
    model: str = Query(default="E06_STRL"),
    bins: int = Query(default=400, ge=50, le=1200),
) -> dict[str, Any]:
    if model not in FROZEN_MODELS:
        raise HTTPException(status_code=400, detail=f"Unknown model: {model}")
    art = _load_static_artifacts()
    con = _get_con()
    try:
        total = int(con.execute("SELECT COUNT(*) FROM windows").fetchone()[0])
        step = max(1, total // bins)
        rows = con.execute(
            """
            SELECT CAST(w.idx / ? AS INT) AS bin_id,
                   MIN(w.idx) AS start_idx,
                   MAX(w.idx) AS end_idx,
                   MIN(w.window_end) AS window_end,
                   MAX(s.score) AS max_score,
                   MAX(s.raw_alarm) AS any_raw_alarm,
                   MAX(s.alarm) AS any_alarm
            FROM windows w
            JOIN scores s ON s.window_idx = w.idx AND s.model = ?
            GROUP BY bin_id
            ORDER BY bin_id ASC
            """,
            (step, model),
        ).fetchall()
        return {
            "model": model,
            "threshold": art["thresholds"][model],
            "total_windows": total,
            "bins": [dict(r) for r in rows],
            "events": art["protocol"]["events"],
        }
    finally:
        con.close()


@app.get("/api/replay/slice")
def replay_slice(
    model: str = Query(default="E06_STRL"),
    cursor_idx: int = Query(default=0, ge=0),
    lookback_windows: int = Query(default=240, ge=10, le=1440),
) -> dict[str, Any]:
    """Causal replay endpoint: strictly returns windows with idx <= cursor_idx."""
    if model not in FROZEN_MODELS:
        raise HTTPException(status_code=400, detail=f"Unknown model: {model}")
    art = _load_static_artifacts()
    th = art["thresholds"][model]
    k = art["persistence"][model]

    con = _get_con()
    try:
        max_idx = int(con.execute("SELECT MAX(idx) FROM windows").fetchone()[0])
        clamped_cursor = min(cursor_idx, max_idx)
        lo = max(0, clamped_cursor - lookback_windows + 1)
        rows = con.execute(
            """
            SELECT w.*, s.score, s.raw_alarm, s.alarm
            FROM windows w
            JOIN scores s ON s.window_idx = w.idx AND s.model = ?
            WHERE w.idx BETWEEN ? AND ?
            ORDER BY w.idx ASC
            """,
            (model, lo, clamped_cursor),
        ).fetchall()
        annotated = _annotate_gaps([dict(r) for r in rows])
        for r in annotated:
            r["threshold"] = th
            r["raw_alarm"] = bool(r["raw_alarm"])
            r["alarm"] = bool(r["alarm"])
            r["detection_status"] = _detection_status(
                model, r["raw_alarm"], r["alarm"], int(r["supported_pairs"])
            )
            r["operating_state"] = r["window_state"]

        cur = annotated[-1]
        # Determine active event ONLY if current causal window_end falls within documented event interval
        cur_ts = pd.Timestamp(cur["window_end"])
        active_events = [
            ev["id"]
            for ev in art["protocol"]["events"]
            if pd.Timestamp(ev["start"]) <= cur_ts <= pd.Timestamp(ev["end"])
        ]

        return {
            "provenance": {
                "mode": "historical_replay",
                "benchmark_id": "phase1_4/run_001",
                "causal_constraint": "No observations or alarm states after cursor_end are exposed.",
            },
            "model": model,
            "threshold": th,
            "persistence_k": k,
            "cursor_idx": clamped_cursor,
            "max_idx": max_idx,
            "cursor_window_end": cur["window_end"],
            "active_reported_events": active_events,
            "current": cur,
            "series": annotated,
        }
    finally:
        con.close()


@app.get("/api/sensors/slice")
def sensors_slice(
    cursor_idx: int = Query(default=240, ge=0),
    lookback_windows: int = Query(default=360, ge=10, le=1440),
) -> dict[str, Any]:
    art = _load_static_artifacts()
    con = _get_con()
    try:
        max_idx = int(con.execute("SELECT MAX(idx) FROM windows").fetchone()[0])
        clamped = min(cursor_idx, max_idx)
        lo = max(0, clamped - lookback_windows + 1)
        rows = con.execute(
            "SELECT * FROM windows WHERE idx BETWEEN ? AND ? ORDER BY idx ASC",
            (lo, clamped),
        ).fetchall()
        return {
            "cursor_idx": clamped,
            "series": _annotate_gaps([dict(r) for r in rows]),
            "sensor_describe": art["sensor_describe"],
            "sensor_correlation": art["sensor_correlation"],
        }
    finally:
        con.close()


@app.get("/api/recovery/analysis")
def recovery_analysis() -> dict[str, Any]:
    art = _load_static_artifacts()
    ref_tables = _csv_records(PHASE15_DIR / "reference-tables.csv")
    loaded_profile = [
        r for r in ref_tables if r.get("fold") == "CAL" and r.get("model") == "R2_phase" and r.get("state") == "loaded"
    ]
    return {
        "phase1_4_reference": art["recovery_reference"],
        "phase1_5_fold_metrics": _csv_records(PHASE15_DIR / "fold-metrics.csv"),
        "phase1_5_state_metrics": _csv_records(PHASE15_DIR / "state-metrics.csv"),
        "phase1_5_calibration_daily": _csv_records(PHASE15_DIR / "calibration-daily.csv"),
        "phase1_5_loaded_profile": loaded_profile,
        "phase1_6_dev_recovery_isolation": _csv_records(PHASE16_DEV_DIR / "recovery-isolation-metrics.csv"),
        "phase1_6_dev_recovery_state": _csv_records(PHASE16_DEV_DIR / "recovery-isolation-state-metrics.csv"),
        "phase1_6_retro_recovery_isolation": _csv_records(PHASE16_RETRO_DIR / "recovery-isolation-metrics.csv"),
    }


@app.get("/api/models/comparison")
def models_comparison() -> dict[str, Any]:
    art = _load_static_artifacts()
    return {
        "phase1_4_frozen": {
            "scope": "previously_inspected_4_event_benchmark",
            "ablation": art["ablation"],
            "event_results": art["event_results"],
            "validation": art["validation"],
        },
        "phase1_6_development_only": {
            "scope": "development_only_pre_2020_04_18",
            "comparison": _csv_records(PHASE16_DEV_DIR / "development-model-comparison.csv"),
            "thresholds": _csv_records(PHASE16_DEV_DIR / "thresholds.csv"),
            "effective_contribution": _csv_records(PHASE16_DEV_DIR / "effective-score-contribution.csv"),
            "component_correlation": _csv_records(PHASE16_DEV_DIR / "component-correlation.csv"),
        },
        "phase1_6_retrospective_exploratory": {
            "scope": "retrospective_exploratory_single_shot",
            "comparison": _csv_records(PHASE16_RETRO_DIR / "retrospective-model-comparison.csv"),
            "event_results": _csv_records(PHASE16_RETRO_DIR / "retrospective-event-results.csv"),
            "effective_contribution": _csv_records(PHASE16_RETRO_DIR / "effective-score-contribution.csv"),
            "component_correlation": _csv_records(PHASE16_RETRO_DIR / "component-correlation.csv"),
            "alarm_overlap": _csv_records(PHASE16_RETRO_DIR / "alarm-overlap.csv"),
            "thresholds": _csv_records(PHASE16_RETRO_DIR / "thresholds.csv"),
        },
    }


@app.get("/api/events/{event_id}")
def event_detail(
    event_id: str,
    pad_minutes: int = Query(default=60, ge=0, le=360),
) -> dict[str, Any]:
    art = _load_static_artifacts()
    match = [e for e in art["protocol"]["events"] if e["id"] == event_id]
    if not match:
        raise HTTPException(status_code=404, detail=f"Unknown event_id: {event_id}")
    ev = match[0]
    lo = str(pd.Timestamp(ev["start"]) - pd.Timedelta(minutes=pad_minutes))
    hi = str(pd.Timestamp(ev["end"]) + pd.Timedelta(minutes=pad_minutes))

    con = _get_con()
    try:
        win_rows = con.execute(
            "SELECT * FROM windows WHERE window_end BETWEEN ? AND ? ORDER BY idx ASC",
            (lo, hi),
        ).fetchall()
        if not win_rows:
            raise HTTPException(status_code=404, detail="No windows in event range")
        idx_lo = int(win_rows[0]["idx"])
        idx_hi = int(win_rows[-1]["idx"])
        score_rows = con.execute(
            "SELECT window_idx, model, score, raw_alarm, alarm FROM scores WHERE window_idx BETWEEN ? AND ? ORDER BY window_idx ASC",
            (idx_lo, idx_hi),
        ).fetchall()
    finally:
        con.close()

    by_model: dict[str, list[dict[str, Any]]] = {m: [] for m in FROZEN_MODELS}
    for sr in score_rows:
        by_model[sr["model"]].append(
            {
                "window_idx": int(sr["window_idx"]),
                "score": float(sr["score"]),
                "raw_alarm": bool(sr["raw_alarm"]),
                "alarm": bool(sr["alarm"]),
            }
        )

    retro_ev = [
        r
        for r in _csv_records(PHASE16_RETRO_DIR / "retrospective-event-results.csv")
        if r.get("event_id") == event_id and r.get("support_scope") == "native"
    ]

    return {
        "scope": "retrospective_event_investigation",
        "event": ev,
        "thresholds": art["thresholds"],
        "frozen_per_model": [r for r in art["event_results"] if r["event_id"] == event_id],
        "phase1_6_retrospective_per_model": retro_ev,
        "windows": _annotate_gaps([dict(r) for r in win_rows]),
        "model_scores": by_model,
    }


# Serve built frontend if present (production / preview mode)
FRONTEND_DIST = ROOT / "frontend/dist"
if FRONTEND_DIST.is_dir():
    app.mount("/", StaticFiles(directory=FRONTEND_DIST, html=True), name="frontend")
