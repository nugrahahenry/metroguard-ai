"""Phase 2.0 / 2.4 — Historical Replay Engine & Scientific Data API (FastAPI).

Reads frozen Phase 1.4 artifacts, Phase 1.6 retrospective/development CSVs, and the
migrated SQLite replay cache (E00-E06 + M01_R2_residual_k3, M04_IF_R2_k3, M07_M06_k3).
Never retrains models at runtime, never substitutes R0 expectations for R2, and never
reveals future alarm status beyond the shared replay cursor.
"""
from __future__ import annotations

import json
import re
import sqlite3
import subprocess
from functools import lru_cache
from pathlib import Path
from typing import Any

import pandas as pd
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from src.model_registry import DEFAULT_DEMO_MODEL, MODEL_REGISTRY, get_model_spec, list_registry_dicts

ROOT = Path(__file__).resolve().parents[1]
FROZEN_DIR = ROOT / "outputs/phase1_4/run_001"
PHASE15_DIR = ROOT / "outputs/phase1_5/run_001"
PHASE16_DEV_DIR = ROOT / "outputs/phase1_6/dev_run_001"
PHASE16_RETRO_DIR = ROOT / "outputs/phase1_6/retrospective_exploratory_001"
PHASE24_DIR = ROOT / "outputs/phase2_4"
DB_PATH = ROOT / "outputs/phase2_cache/metroguard_replay.sqlite"
TOKENS_PATH = ROOT / "configs/design-tokens.json"
PACKAGE_JSON_PATH = ROOT / "frontend/package.json"
FREEZE_CONFIG_PATH = ROOT / "outputs/scientific_freeze/MODEL-CONFIGURATION.json"

ALL_MODELS = list(MODEL_REGISTRY.keys())


@lru_cache(maxsize=1)
def get_app_metadata() -> dict[str, Any]:
    """Single authoritative application metadata source separating app version, build, and freeze."""
    app_version = "2.0.0"
    if PACKAGE_JSON_PATH.is_file():
        try:
            app_version = str(json.loads(PACKAGE_JSON_PATH.read_text(encoding="utf-8")).get("version") or app_version)
        except Exception:
            pass
    build_commit = "unknown"
    try:
        build_commit = subprocess.check_output(
            ["git", "rev-parse", "--short", "HEAD"],
            cwd=str(ROOT),
            stderr=subprocess.DEVNULL,
            text=True,
            timeout=2,
        ).strip() or "unknown"
    except Exception:
        pass
    freeze_commit = "d721d17c486b94ea9ce791da7ceb5fa9c204a836"
    freeze_tag = "release-scientific-freeze"
    selected_candidate = DEFAULT_DEMO_MODEL
    if FREEZE_CONFIG_PATH.is_file():
        try:
            cfg = json.loads(FREEZE_CONFIG_PATH.read_text(encoding="utf-8"))
            freeze_commit = str(cfg.get("scientific_freeze_commit") or freeze_commit)
            freeze_tag = str(cfg.get("scientific_freeze_tag") or freeze_tag)
            cand = cfg.get("selected_demonstration_candidate", {})
            if isinstance(cand, dict) and cand.get("model_id"):
                selected_candidate = str(cand["model_id"])
        except Exception:
            pass
    return {
        "app_name": "MetroGuard AI Workstation",
        "app_version": app_version,
        "design_system": "Porto Rail Intelligence V2.0",
        "build_commit": build_commit,
        "scientific_freeze_tag": freeze_tag,
        "scientific_freeze_commit": freeze_commit,
        "selected_candidate": selected_candidate,
    }


_SEEK_TIMESTAMP_RE = re.compile(
    r"^\d{4}-\d{2}-\d{2}(?:[ T]\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?)$"
)


def _normalize_seek_timestamp(value: str) -> str:
    """Normalize a documented naive timestamp without inventing a timezone."""
    if not _SEEK_TIMESTAMP_RE.fullmatch(value):
        raise HTTPException(
            status_code=422,
            detail="timestamp must use ISO local time YYYY-MM-DD HH:MM:SS (or T separator), without a timezone",
        )
    try:
        parsed = pd.Timestamp(value.replace("T", " "))
    except (TypeError, ValueError) as exc:
        raise HTTPException(status_code=422, detail="timestamp is not a valid calendar time") from exc
    if parsed.tzinfo is not None:
        raise HTTPException(status_code=422, detail="timestamp must not include a timezone")
    normalized = parsed.strftime("%Y-%m-%d %H:%M:%S")
    fraction = re.search(r"\.(\d{1,6})$", value)
    # Zero fractional components (.000) denote the exact second boundary in SQLite;
    # non-zero fractions (.500) must sort after that second so >= advances past it.
    if fraction and int(fraction.group(1)) > 0:
        return f"{normalized}.{fraction.group(1)}"
    return normalized


def _get_con() -> sqlite3.Connection:
    if not DB_PATH.is_file():
        raise HTTPException(
            status_code=503,
            detail=f"Replay SQLite cache missing at {DB_PATH}. Run python -m src.phase2_4 first.",
        )
    con = sqlite3.connect(DB_PATH)
    con.row_factory = sqlite3.Row
    return con


def _csv_records(path: Path) -> list[dict[str, Any]]:
    if not path.is_file():
        return []
    df = pd.read_csv(path)
    return df.where(pd.notna(df), None).to_dict("records")


@lru_cache(maxsize=1)
def _load_static_artifacts() -> dict[str, Any]:
    proto = json.loads((FROZEN_DIR / "protocol.json").read_text(encoding="utf-8"))
    validation = json.loads((FROZEN_DIR / "actual-run-validation.json").read_text(encoding="utf-8"))
    tokens = json.loads(TOKENS_PATH.read_text(encoding="utf-8"))
    ablation14 = pd.read_csv(FROZEN_DIR / "ablation-comparison.csv")
    event_results14 = pd.read_csv(FROZEN_DIR / "event-results.csv")
    state_counts = pd.read_csv(FROZEN_DIR / "train-state-counts.csv")
    rec_ref = pd.read_csv(FROZEN_DIR / "recovery-reference.csv")
    sensor_desc = pd.read_csv(FROZEN_DIR / "train-sensor-describe.csv").rename(columns={"Unnamed: 0": "stat"})
    sensor_corr = pd.read_csv(FROZEN_DIR / "train-sensor-correlation.csv").rename(columns={"Unnamed: 0": "sensor"})

    thresholds: dict[str, float] = {r["model"]: float(r["threshold"]) for r in ablation14.to_dict("records")}
    thresh16_path = PHASE16_RETRO_DIR / "thresholds.csv"
    if thresh16_path.is_file():
        t16 = pd.read_csv(thresh16_path).set_index("model")
        src_map = {
            "M01_R2_residual_k3": "M01_R2_residual",
            "M04_IF_R2_k3": "M04_IF_R2",
            "M07_M06_k3": "M07_M06_k3",
        }
        for target_m, src_m in src_map.items():
            if src_m in t16.index:
                thresholds[target_m] = float(t16.loc[src_m, "global_threshold"])

    retro16_comp = [
        r
        for r in _csv_records(PHASE16_RETRO_DIR / "retrospective-model-comparison.csv")
        if r.get("threshold_mode") == "global" and r.get("support_scope") == "native"
    ]
    retro16_events = [
        r
        for r in _csv_records(PHASE16_RETRO_DIR / "retrospective-event-results.csv")
        if r.get("threshold_mode") == "global" and r.get("support_scope") == "native"
    ]

    registry = []
    for item in list_registry_dicts():
        m_id = item["model_id"]
        registry.append({**item, "threshold": thresholds.get(m_id)})

    prov24_path = PHASE24_DIR / "replay-provenance-manifest.json"
    prov24 = json.loads(prov24_path.read_text(encoding="utf-8")) if prov24_path.is_file() else None

    return {
        "protocol": proto,
        "validation": validation,
        "tokens": tokens,
        "ablation": ablation14.where(pd.notna(ablation14), None).to_dict("records"),
        "event_results": event_results14.where(pd.notna(event_results14), None).to_dict("records"),
        "retro16_comparison": retro16_comp,
        "retro16_events": retro16_events,
        "state_counts": state_counts.to_dict("records"),
        "recovery_reference": rec_ref.to_dict("records"),
        "sensor_describe": sensor_desc.to_dict("records"),
        "sensor_correlation": sensor_corr.to_dict("records"),
        "thresholds": thresholds,
        "registry": registry,
        "phase24_provenance": prov24,
    }


def _detection_status(known: bool, raw_alarm: bool, alarm: bool) -> str:
    if not known:
        return "unknown"
    if alarm:
        return "anomaly"
    if raw_alarm:
        return "warning"
    return "no_alarm"


def _data_status(recovery_family: str, known: bool, score: Any) -> str:
    if known and score is not None:
        return "supported"
    if recovery_family == "R0":
        return "unsupported_r0"
    if recovery_family == "R2":
        return "unsupported_r2"
    return "missing_score"


def _historical_decision(raw_alarm: bool, alarm: bool) -> str:
    if alarm:
        return "alarm"
    if raw_alarm:
        return "raw_hit_only"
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


def _build_decision_context(
    cur: dict[str, Any],
    spec: Any,
    threshold: float,
) -> dict[str, Any]:
    """Build factual plain-language and engineering explanations strictly from current cursor data."""
    model_id = spec.model_id
    persistence_k = spec.persistence_k
    recovery_family = spec.recovery_family
    threshold_type = spec.threshold_type
    threshold_label = spec.threshold_label
    threshold_short_ref = "fixed rule threshold" if threshold_type == "fixed_rule" else "P99.5 threshold"

    st = str(cur.get("operating_state") or "unknown")
    motor = cur.get("Motor_current_mean")
    res = cur.get("Reservoirs_mean")
    act_r = cur.get("active_actual_rate")
    exp_r = cur.get("active_expected_rate")
    deficit = cur.get("active_recovery_deficit")
    supported_pairs = int(cur.get("active_supported_pairs") or 0)
    score = cur.get("score")
    known = bool(cur.get("known", True))
    raw_alarm = bool(cur.get("raw_alarm", False))
    alarm = bool(cur.get("alarm", False))
    streak = int(cur.get("streak") or 0)
    status = str(cur.get("detection_status") or "unknown")
    data_status = str(cur.get("data_status") or _data_status(recovery_family, known, score))
    hist_decision = str(cur.get("historical_decision") or _historical_decision(raw_alarm, alarm))

    state_descriptions = {
        "off": "Compressor motor is idle / off (< 1.0 A); reservoir pressure normally holds steady or bleeds slowly.",
        "offloaded": "Motor is running offloaded (1.0–5.5 A) without compressing air into reservoirs.",
        "loaded": "Compressor is actively pumping air into reservoirs (5.5–8.5 A); pressure is expected to rise.",
        "starting": "Motor startup surge (>= 8.5 A); transient state with insufficient training support (6 raw rows).",
    }
    comp_activity = state_descriptions.get(st, f"Operating state '{st}' is unmapped.")

    if act_r is not None and exp_r is not None and recovery_family in ("R0", "R2"):
        pressure_behavior = (
            f"Reservoirs at {res:.2f} bar; actual rate {act_r:+.3f} bar/min vs "
            f"{recovery_family} reference {exp_r:+.3f} bar/min (deficit {deficit:.3f} bar/min across "
            f"{supported_pairs} supported reference pairs)."
            if res is not None and deficit is not None
            else "Pressure rate available."
        )
    elif recovery_family == "none":
        rule_suffix = (
            " Uses physical rule Reservoirs_min < 7.0 bar or active LPS switch."
            if model_id == "E00_rule"
            else f" Model {model_id} does not use pressure recovery reference."
        )
        pressure_behavior = (
            f"Reservoirs at {res:.2f} bar.{rule_suffix}"
            if res is not None
            else f"Model {model_id} does not use pressure recovery reference."
        )
    else:
        pressure_behavior = (
            f"Reservoirs at {res:.2f} bar, but {recovery_family} recovery reference has 0 supported pairs in this window (Unknown)."
            if res is not None
            else "Recovery reference unavailable for this window."
        )

    if not known or (score is None):
        if data_status == "unsupported_r0":
            frozen_score_txt = f"{score:.4f}" if isinstance(score, (int, float)) else "null"
            simple_reason = (
                "Status is Unknown: the Phase 1.4 R0 state recovery baseline lacks sufficient training pairs "
                "for this 60 s window (unsupported R0 is never treated as a healthy no-alarm status)."
            )
            eng_reason = (
                f"data_status=unsupported_r0 (known=False, supported_pairs={cur.get('active_supported_pairs', 0)}). "
                f"Preserved frozen Phase 1.4 benchmark: historical_decision={hist_decision} "
                f"(raw_alarm={raw_alarm}, alarm={alarm}, frozen_score={frozen_score_txt}); live status enforced as 'unknown'."
            )
        else:
            simple_reason = (
                "Cannot evaluate anomaly status because this 60 s window lacks supported pressure-recovery pairs "
                "(explicit Unknown state; persistence streak reset)."
            )
            eng_reason = (
                f"data_status={data_status} (known=False, supported_pairs={cur.get('active_supported_pairs', 0)}). "
                f"Score preserved as NaN/null (never zero-filled); streak reset to 0."
            )
    elif alarm:
        if threshold_type == "fixed_rule":
            simple_reason = (
                "Rule-Based Detection triggered: reservoir pressure dropped below 7.0 bar or the Low Pressure Switch "
                "(LPS) activated in this 60 s window. Flags physical threshold breach, not component diagnosis."
            )
            eng_reason = (
                f"Rule-Based Detection triggered: binary score ({score:.1f}) > {threshold_short_ref} "
                f"({threshold:.1f}); data_status={data_status}, historical_decision={hist_decision}."
            )
        else:
            simple_reason = (
                f"Active anomaly alarm: system behavior deviated above the reference threshold for {streak} "
                f"consecutive valid minutes (required k={persistence_k}). This flags abnormal system telemetry, "
                f"not a localized component failure diagnosis or probability."
            )
            eng_reason = (
                f"score ({score:.4f}) > {threshold_short_ref} ({threshold:.4f}) for streak={streak} >= k={persistence_k} "
                f"within continuity_id={cur.get('continuity_id')}; data_status={data_status}."
            )
    elif raw_alarm:
        simple_reason = (
            f"Threshold exceeded ({streak} of {persistence_k} required consecutive minutes), so persistent alarm "
            f"is NOT active yet. Single-minute spikes are filtered until sustained."
        )
        eng_reason = (
            f"raw_alarm=True (score {score:.4f} > {threshold_short_ref} {threshold:.4f}), "
            f"but streak={streak} < persistence_k={persistence_k}."
        )
    else:
        simple_reason = (
            "No active anomaly alarm at this timestamp. Note: absence of an alarm does not guarantee the "
            "compressor is fault-free."
        )
        eng_reason = (
            f"score ({score:.4f}) <= {threshold_short_ref} ({threshold:.4f}); "
            f"raw_alarm=False, streak=0; data_status={data_status}."
        )

    return {
        "operating_state": st,
        "motor_current_mean": motor,
        "compressor_activity": comp_activity,
        "pressure_behavior": pressure_behavior,
        "recovery_family": recovery_family,
        "score": score if known else None,
        "raw_frozen_score": score,
        "threshold": threshold,
        "threshold_type": threshold_type,
        "threshold_label": threshold_label,
        "threshold_exceeded": bool(known and raw_alarm),
        "streak": streak,
        "persistence_k": persistence_k,
        "status": status,
        "data_status": data_status,
        "historical_decision": hist_decision,
        "decision_reason_simple": simple_reason,
        "decision_reason_engineering": eng_reason,
    }


app = FastAPI(
    title="MetroGuard AI — Historical Replay & Scientific Data API",
    version=get_app_metadata()["app_version"],
    description=(
        "Porto Rail Intelligence V2.0 Workstation API serving frozen Phase 1.4 benchmarks and "
        "verified Phase 1.6 retrospective candidates (M01_R2_residual_k3, M04_IF_R2_k3, M07_M06_k3)."
    ),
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
        row = con.execute(
            "SELECT COUNT(*) AS n, MIN(window_end) AS first_end, MAX(window_end) AS last_end FROM windows"
        ).fetchone()
        models_in_db = [
            r[0] for r in con.execute("SELECT DISTINCT model FROM scores ORDER BY model").fetchall()
        ]
    finally:
        con.close()
    return {
        "status": "ok",
        "mode": "historical_replay",
        "app_metadata": get_app_metadata(),
        "default_model": DEFAULT_DEMO_MODEL,
        "raw_sha256": art["protocol"]["raw_sha256"],
        "review_windows": int(row["n"]),
        "review_start": row["first_end"],
        "review_end": row["last_end"],
        "models": ALL_MODELS,
        "models_in_cache": models_in_db,
        "registry": art["registry"],
        "tokens": art["tokens"],
    }


@app.get("/api/overview")
def overview() -> dict[str, Any]:
    art = _load_static_artifacts()
    return {
        "app_metadata": get_app_metadata(),
        "default_model": DEFAULT_DEMO_MODEL,
        "registry": art["registry"],
        "phase24_provenance": art["phase24_provenance"],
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
        "phase1_6_retro_comparison": art["retro16_comparison"],
        "phase1_6_retro_events": art["retro16_events"],
        "state_counts": art["state_counts"],
        "recovery_reference": art["recovery_reference"],
        "sensor_describe": art["sensor_describe"],
        "tokens": art["tokens"],
    }


def _attach_first_alarm_idx(
    con: sqlite3.Connection, rows: list[dict[str, Any]]
) -> list[dict[str, Any]]:
    """Attach exact causal SQLite window_idx for each detected model's verified first_alarm."""
    out: list[dict[str, Any]] = []
    for row in rows:
        item = dict(row)
        fa = item.get("first_alarm")
        fa_idx: int | None = None
        if item.get("detected") is True and isinstance(fa, str) and fa.strip():
            hit = con.execute(
                "SELECT idx FROM windows WHERE window_end = ? LIMIT 1", (fa,)
            ).fetchone()
            if hit is not None:
                fa_idx = int(hit["idx"])
        item["first_alarm_idx"] = fa_idx
        out.append(item)
    return out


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
            per_model_14 = _attach_first_alarm_idx(
                con, [r for r in art["event_results"] if r["event_id"] == ev["id"]]
            )
            per_model_16 = _attach_first_alarm_idx(
                con, [r for r in art["retro16_events"] if r["event_id"] == ev["id"]]
            )
            events_out.append(
                {
                    **ev,
                    "start_idx": int(bounds["start_idx"]),
                    "end_idx": int(bounds["end_idx"]),
                    "preview_start_idx": int(pre_idx["idx"]) if pre_idx else int(bounds["start_idx"]),
                    "n_windows": int(bounds["n_windows"]),
                    "per_model": per_model_14,
                    "per_model_phase1_6": per_model_16,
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
    normalized_timestamp = _normalize_seek_timestamp(timestamp) if timestamp is not None else None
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
                (normalized_timestamp,),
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
    model: str = Query(default=DEFAULT_DEMO_MODEL),
    bins: int = Query(default=400, ge=50, le=1200),
) -> dict[str, Any]:
    if model not in MODEL_REGISTRY:
        raise HTTPException(status_code=400, detail=f"Unknown model: {model}")
    art = _load_static_artifacts()
    spec = get_model_spec(model)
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
            "model_spec": spec.to_dict(),
            "threshold": art["thresholds"][model],
            "total_windows": total,
            "bins": [dict(r) for r in rows],
            "events": art["protocol"]["events"],
        }
    finally:
        con.close()


@app.get("/api/replay/slice")
def replay_slice(
    model: str = Query(default=DEFAULT_DEMO_MODEL),
    cursor_idx: int = Query(default=0, ge=0),
    lookback_windows: int = Query(default=240, ge=10, le=1440),
) -> dict[str, Any]:
    """Causal replay endpoint: strictly returns windows with idx <= cursor_idx and model-matched recovery."""
    if model not in MODEL_REGISTRY:
        raise HTTPException(status_code=400, detail=f"Unknown model: {model}")
    art = _load_static_artifacts()
    spec = get_model_spec(model)
    th = float(art["thresholds"][model])
    k = spec.persistence_k

    con = _get_con()
    try:
        max_idx = int(con.execute("SELECT MAX(idx) FROM windows").fetchone()[0])
        clamped_cursor = min(cursor_idx, max_idx)
        lo = max(0, clamped_cursor - lookback_windows + 1)
        rows = con.execute(
            """
            SELECT w.*,
                   r2.r2_recovery_score, r2.r2_actual_rate, r2.r2_expected_rate,
                   r2.r2_supported_pairs, r2.r2_exact_pairs, r2.r2_fallback_pairs,
                   s.score, s.raw_alarm, s.alarm, s.known, s.streak
            FROM windows w
            LEFT JOIN recovery_r2 r2 ON r2.window_idx = w.idx
            JOIN scores s ON s.window_idx = w.idx AND s.model = ?
            WHERE w.idx BETWEEN ? AND ?
            ORDER BY w.idx ASC
            """,
            (model, lo, clamped_cursor),
        ).fetchall()
        if not rows:
            raise HTTPException(
                status_code=503,
                detail=f"Model '{model}' not found in SQLite replay cache. Run python -m src.phase2_4.",
            )

        annotated = _annotate_gaps([dict(r) for r in rows])
        gap_count = 0
        for r in annotated:
            if r["gap_before"]:
                gap_count += 1
            raw_b = bool(r["raw_alarm"])
            alm_b = bool(r["alarm"])
            raw_score = r["score"]
            known_b = bool(r["known"]) and (raw_score is not None)
            d_status = _data_status(spec.recovery_family, known_b, raw_score)
            hist_dec = _historical_decision(raw_b, alm_b)

            r["threshold"] = th
            r["threshold_type"] = spec.threshold_type
            r["threshold_label"] = spec.threshold_label
            r["known"] = known_b
            r["raw_frozen_score"] = raw_score
            if not known_b:
                # Never expose legacy 0-filled score as an active live evaluation score
                r["score"] = None
            r["raw_alarm"] = raw_b
            r["alarm"] = alm_b
            r["streak"] = int(r["streak"])
            r["data_status"] = d_status
            r["historical_decision"] = hist_dec
            r["detection_status"] = _detection_status(known_b, raw_b, alm_b)
            r["operating_state"] = r["window_state"]

            # Never substitute R0 recovery expectations for R2 models (or vice versa)
            if spec.recovery_family == "R2":
                sup = int(r.get("r2_supported_pairs") or 0)
                r["active_recovery_family"] = "R2"
                r["active_supported_pairs"] = sup
                r["active_actual_rate"] = r["r2_actual_rate"] if sup > 0 else None
                r["active_expected_rate"] = r["r2_expected_rate"] if sup > 0 else None
                r["active_recovery_deficit"] = r["r2_recovery_score"] if sup > 0 else None
            elif spec.recovery_family == "R0":
                sup = int(r.get("supported_pairs") or 0)
                r["active_recovery_family"] = "R0"
                r["active_supported_pairs"] = sup
                r["active_actual_rate"] = r["actual_rate"] if sup > 0 else None
                r["active_expected_rate"] = r["expected_rate"] if sup > 0 else None
                r["active_recovery_deficit"] = r["recovery_score"] if sup > 0 else None
            else:
                r["active_recovery_family"] = "none"
                r["active_supported_pairs"] = None
                r["active_actual_rate"] = None
                r["active_expected_rate"] = None
                r["active_recovery_deficit"] = None

        cur = annotated[-1]
        cur_ts = pd.Timestamp(cur["window_end"])
        first_ts = pd.Timestamp(annotated[0]["window_end"])
        calendar_span_minutes = float((cur_ts - first_ts).total_seconds() / 60.0)
        active_events = [
            ev["id"]
            for ev in art["protocol"]["events"]
            if pd.Timestamp(ev["start"]) <= cur_ts <= pd.Timestamp(ev["end"])
        ]

        # Ensure cur passes raw_frozen_score while keeping known semantics intact
        cur_for_ctx = dict(cur)
        if not cur["known"] and cur.get("raw_frozen_score") is not None:
            cur_for_ctx["score"] = cur["raw_frozen_score"]
        decision_ctx = _build_decision_context(cur_for_ctx, spec, th)

        return {
            "provenance": {
                "mode": "historical_replay",
                "experiment_id": spec.experiment_id,
                "scope": spec.scope,
                "scope_label": spec.scope_label,
                "causal_constraint": "No observations or alarm states after cursor_end are exposed.",
            },
            "model": model,
            "model_spec": spec.to_dict(),
            "threshold": th,
            "threshold_type": spec.threshold_type,
            "threshold_label": spec.threshold_label,
            "persistence_k": k,
            "cursor_idx": clamped_cursor,
            "requested_cursor_idx": cursor_idx,
            "requested_lookback_windows": lookback_windows,
            "clamped": clamped_cursor != cursor_idx,
            "max_idx": max_idx,
            "cursor_window_end": cur["window_end"],
            "observed_windows_in_slice": len(annotated),
            "calendar_span_minutes": calendar_span_minutes,
            "continuity_gaps_in_slice": gap_count,
            "active_reported_events": active_events,
            "decision_context": decision_ctx,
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
            "requested_cursor_idx": cursor_idx,
            "requested_lookback_windows": lookback_windows,
            "clamped": clamped != cursor_idx,
            "max_idx": max_idx,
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
        "registry": art["registry"],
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
            """
            SELECT w.*, r2.r2_recovery_score, r2.r2_actual_rate, r2.r2_expected_rate, r2.r2_supported_pairs
            FROM windows w
            LEFT JOIN recovery_r2 r2 ON r2.window_idx = w.idx
            WHERE w.window_end BETWEEN ? AND ?
            ORDER BY w.idx ASC
            """,
            (lo, hi),
        ).fetchall()
        if not win_rows:
            raise HTTPException(status_code=404, detail="No windows in event range")
        idx_lo = int(win_rows[0]["idx"])
        idx_hi = int(win_rows[-1]["idx"])
        score_rows = con.execute(
            "SELECT window_idx, model, score, raw_alarm, alarm, known, streak FROM scores "
            "WHERE window_idx BETWEEN ? AND ? ORDER BY window_idx ASC",
            (idx_lo, idx_hi),
        ).fetchall()
        frozen_with_idx = _attach_first_alarm_idx(
            con, [r for r in art["event_results"] if r["event_id"] == event_id]
        )
        retro_with_idx = _attach_first_alarm_idx(
            con, [r for r in art["retro16_events"] if r.get("event_id") == event_id]
        )
    finally:
        con.close()

    by_model: dict[str, list[dict[str, Any]]] = {m: [] for m in ALL_MODELS}
    for sr in score_rows:
        m = sr["model"]
        if m in by_model:
            by_model[m].append(
                {
                    "window_idx": int(sr["window_idx"]),
                    "score": float(sr["score"]) if sr["score"] is not None else None,
                    "raw_alarm": bool(sr["raw_alarm"]),
                    "alarm": bool(sr["alarm"]),
                    "known": bool(sr["known"]),
                    "streak": int(sr["streak"]),
                }
            )

    return {
        "scope": "retrospective_event_investigation",
        "event": ev,
        "registry": art["registry"],
        "thresholds": art["thresholds"],
        "frozen_per_model": frozen_with_idx,
        "phase1_6_retrospective_per_model": retro_with_idx,
        "windows": _annotate_gaps([dict(r) for r in win_rows]),
        "model_scores": by_model,
    }


FRONTEND_DIST = ROOT / "frontend/dist"
if FRONTEND_DIST.is_dir():
    app.mount("/", StaticFiles(directory=FRONTEND_DIST, html=True), name="frontend")
