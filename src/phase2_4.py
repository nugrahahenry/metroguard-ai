"""Phase 2.4 — Scientific Replay Integration, Validation, and Cache Migration.

Integrates M01_R2_residual_k3 (plus M04_IF_R2_k3 ablation control and M07_M06_k3 hybrid comparison)
into the historical replay SQLite cache from verified Phase 1.6 retrospective traces without
retraining or tuning on reported events, and exports exact R2 recovery expectations.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import sqlite3
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from src import phase1_2 as p
from src import phase1_5 as p15
from src import phase1_6 as p16
from src.model_registry import MODEL_REGISTRY

ROOT = Path(__file__).resolve().parents[1]
FROZEN_14_DIR = ROOT / "outputs/phase1_4/run_001"
RETRO_16_DIR = ROOT / "outputs/phase1_6/retrospective_exploratory_001"
RAW_CSV_DEFAULT = ROOT / "data/raw/MetroPT3(AirCompressor).csv"
DB_DEFAULT = ROOT / "outputs/phase2_cache/metroguard_replay.sqlite"
OUT_DIR_DEFAULT = ROOT / "outputs/phase2_4"

RECONSTRUCT_MODELS = {
    "M01_R2_residual_k3": "M01_R2_residual",
    "M04_IF_R2_k3": "M04_IF_R2",
    "M07_M06_k3": "M07_M06_k3",
}

EXPECTED_M01_K3_TARGETS = {
    "detected_events": 4,
    "observable_events": 4,
    "macro_event_coverage_eligible": 0.34951107563149364,
    "micro_event_coverage_eligible": 0.3119951534733441,
    "median_detection_delay_minutes": 22.5,
    "non_event_alarm_episodes": 51,
    "non_event_alarm_episodes_per_observed_day": 0.47720228464492487,
    "non_event_alarm_duration_minutes": 275.0,
    "review_windows_eligible": 158852,
    "review_windows_supported": 158808,
    "unknown_windows": 44,
    "event_delays": {
        "event_1": 27.0,
        "event_2": 0.0,
        "event_3": 18.0,
        "event_4": 32.0,
    },
}


class Reporter:
    """Readable terminal reporter using Rich when available with plain-text fallback."""

    def __init__(self, plain: bool = False) -> None:
        self.console = None
        if not plain:
            try:
                from rich.console import Console

                self.console = Console()
            except ImportError:
                self.console = None

    def header(self, title: str, subtitle: str) -> None:
        if self.console is not None:
            self.console.rule(f"[bold yellow]{title}[/bold yellow]")
            self.console.print(f"[cyan]{subtitle}[/cyan]\n")
        else:
            print("=" * 68)
            print(title)
            print(subtitle)
            print("=" * 68)

    def step(self, idx: int, total: int, label: str, status: str = "OK", detail: str = "") -> None:
        tag = f"[{idx}/{total}]"
        if self.console is not None:
            color = {"OK": "green", "WARNING": "yellow", "ERROR": "red", "SKIPPED": "dim"}.get(
                status, "white"
            )
            msg = f"[bold]{tag}[/bold] {label} ... [{color}]{status}[/{color}]"
            if detail:
                msg += f" [dim]({detail})[/dim]"
            self.console.print(msg)
        else:
            suffix = f" ({detail})" if detail else ""
            print(f"{tag} {label} ... {status}{suffix}")

    def summary_table(self, title: str, rows: list[tuple[str, str]]) -> None:
        if self.console is not None:
            from rich.table import Table

            tbl = Table(title=title, show_header=True, header_style="bold yellow")
            tbl.add_column("Metric", style="cyan")
            tbl.add_column("Verified Value", justify="right", style="white")
            for k, v in rows:
                tbl.add_row(k, v)
            self.console.print(tbl)
        else:
            print(f"\n--- {title} ---")
            for k, v in rows:
                print(f"  {k:<42} {v}")


def compute_streaks(
    continuity_id: np.ndarray, raw_alarm: np.ndarray, known: np.ndarray
) -> np.ndarray:
    """Compute causal consecutive exceedance streak h_w, resetting on gaps and unknown."""
    n = len(continuity_id)
    streaks = np.zeros(n, dtype=np.int32)
    cur = 0
    prev_c = None
    for i in range(n):
        c = continuity_id[i]
        if prev_c is not None and c != prev_c:
            cur = 0
        prev_c = c
        if not bool(known[i]) or not bool(raw_alarm[i]):
            cur = 0
        else:
            cur += 1
        streaks[i] = cur
    return streaks


def _sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1048576), b""):
            h.update(chunk)
    return h.hexdigest()


def check_provenance(raw_csv: Path, frozen14_dir: Path, retro16_dir: Path) -> dict[str, Any]:
    """Step 1: Compute actual raw CSV SHA-256 and verify protocol compatibility across Phase 1.4 and 1.6."""
    if not raw_csv.is_file():
        raise FileNotFoundError(
            f"Raw dataset CSV missing: {raw_csv}. Place MetroPT3(AirCompressor).csv at data/raw/."
        )
    p14_proto_path = frozen14_dir / "protocol.json"
    p16_proto_path = retro16_dir / "protocol.json"
    trace_path = retro16_dir / "window-scores.csv"
    comp_path = retro16_dir / "retrospective-model-comparison.csv"
    ev_path = retro16_dir / "retrospective-event-results.csv"

    for req in [p14_proto_path, p16_proto_path, trace_path, comp_path, ev_path]:
        if not req.is_file():
            raise FileNotFoundError(
                f"Required frozen artifact missing: {req}. "
                "Reproduce Phase 1.6 retrospective outputs before running Phase 2.4."
            )

    p14 = json.loads(p14_proto_path.read_text(encoding="utf-8"))
    p16_proto = json.loads(p16_proto_path.read_text(encoding="utf-8"))
    actual_raw_sha256 = _sha256_file(raw_csv)
    if p14["raw_sha256"] != p16_proto["raw_sha256"]:
        raise ValueError(
            f"SHA-256 mismatch between Phase 1.4 ({p14['raw_sha256']}) and Phase 1.6 ({p16_proto['raw_sha256']})."
        )
    if actual_raw_sha256 != p16_proto["raw_sha256"]:
        raise ValueError(
            f"Actual raw CSV SHA-256 ({actual_raw_sha256}) does not match protocol SHA-256 ({p16_proto['raw_sha256']})."
        )
    if p16_proto.get("scope") != "retrospective_exploratory":
        raise ValueError(f"Unexpected Phase 1.6 scope: {p16_proto.get('scope')}")
    if int(p16_proto["config"]["persistence_k"]) != 3:
        raise ValueError("Phase 1.6 persistence_k must be 3.")

    return {
        "raw_csv_path": str(raw_csv),
        "raw_sha256": actual_raw_sha256,
        "raw_csv_sha256_verified": True,
        "phase1_4_protocol": p14,
        "phase1_6_protocol": p16_proto,
        "trace_path": str(trace_path),
        "trace_sha256": _sha256_file(trace_path),
    }


def load_phase16_traces(retro16_dir: Path, frozen14_dir: Path) -> dict[str, pd.DataFrame]:
    """Step 2: Stream Phase 1.6 window-scores.csv and align timestamps against Phase 1.4 windows."""
    trace_path = retro16_dir / "window-scores.csv"
    ref_windows = pd.read_csv(
        frozen14_dir / "recovery-trace.csv", usecols=["window_start", "window_end", "continuity_id"]
    )
    want_sources = set(RECONSTRUCT_MODELS.values())
    buckets: dict[str, list[pd.DataFrame]] = {src: [] for src in want_sources}

    for chunk in pd.read_csv(trace_path, chunksize=120_000):
        sub = chunk[
            (chunk["split"] == "retro_review")
            & (chunk["threshold_mode"] == "global")
            & (chunk["model"].isin(want_sources))
        ]
        if not sub.empty:
            for src_name, grp in sub.groupby("model"):
                buckets[str(src_name)].append(grp)

    loaded: dict[str, pd.DataFrame] = {}
    for src_name, parts in buckets.items():
        if not parts:
            raise RuntimeError(f"Model {src_name} missing in {trace_path}")
        df = pd.concat(parts, ignore_index=True)
        if len(df) != len(ref_windows):
            raise RuntimeError(f"{src_name} length {len(df)} != expected {len(ref_windows)}")
        if not df["window_start"].equals(ref_windows["window_start"]):
            raise RuntimeError(f"{src_name} window_start alignment mismatch")
        if not df["window_end"].equals(ref_windows["window_end"]):
            raise RuntimeError(f"{src_name} window_end alignment mismatch")
        if not df["continuity_id"].equals(ref_windows["continuity_id"]):
            raise RuntimeError(f"{src_name} continuity_id alignment mismatch")
        df["window_start_ts"] = pd.to_datetime(df["window_start"])
        df["window_end_ts"] = pd.to_datetime(df["window_end"])
        loaded[src_name] = df
    return loaded


def compute_actual_r2_trace(raw_csv: Path, retro16_dir: Path) -> pd.DataFrame:
    """Recompute exact causal R2_phase recovery expectations using Phase 1.6 train split only."""
    p16_proto = json.loads((retro16_dir / "protocol.json").read_text(encoding="utf-8"))
    c = p16_proto["config"]
    events = p.load_events(ROOT / "configs/failure-events.yaml")
    raw = pd.read_csv(raw_csv, usecols=["timestamp"] + p.ANALOG + p.DIGITAL)
    f = p.prepare_raw(raw, int(c["max_gap_seconds"]))
    del raw
    w, _ = p16.build_windows_with_state(f, c)
    tr, _, rev = p.chronological_split(w, events[0]["start"], c)
    pairs = p15.make_pairs(f, c)
    del f, w

    pairs_tr = pairs.loc[pairs["window_start"].isin(tr["window_start"])]
    pairs_rev = pairs.loc[pairs["window_start"].isin(rev["window_start"])]
    tables = p16.fit_recovery_tables(pairs_tr, int(c["minimum_pairs"]))
    r2_rev = p16.recovery_window_scores(pairs_rev, rev, tables, "R2_phase")
    r2_rev["window_start"] = rev["window_start"].astype(str).to_numpy()
    r2_rev["window_end"] = rev["window_end"].astype(str).to_numpy()
    return r2_rev


def reconstruct_and_validate(
    loaded: dict[str, pd.DataFrame],
    retro16_dir: Path,
    raw_csv: Path,
) -> dict[str, Any]:
    """Steps 3 & 4: Reconstruct k=3 alarms, verify R2 score parity, and assert benchmark match."""
    p16_proto = json.loads((retro16_dir / "protocol.json").read_text(encoding="utf-8"))
    c = p16_proto["config"]
    events = p.load_events(ROOT / "configs/failure-events.yaml")
    comp_csv = pd.read_csv(retro16_dir / "retrospective-model-comparison.csv")
    ev_csv = pd.read_csv(retro16_dir / "retrospective-event-results.csv")

    # Reconstruct exact R2 trace and verify alignment + parity with M01_R2_residual scores
    r2_trace = compute_actual_r2_trace(raw_csv, retro16_dir)
    m01_df = loaded["M01_R2_residual"]
    if len(r2_trace) != len(m01_df):
        raise AssertionError(f"R2 trace row count {len(r2_trace)} != M01 trace {len(m01_df)}")
    if not np.array_equal(r2_trace["window_start"].to_numpy(), m01_df["window_start"].to_numpy()):
        raise AssertionError("R2 trace window_start alignment mismatch vs M01 trace")
    if not np.array_equal(r2_trace["window_end"].to_numpy(), m01_df["window_end"].to_numpy()):
        raise AssertionError("R2 trace window_end alignment mismatch vs M01 trace")
    if "continuity_id" in r2_trace.columns and not np.array_equal(
        r2_trace["continuity_id"].to_numpy(dtype=np.int64),
        m01_df["continuity_id"].to_numpy(dtype=np.int64),
    ):
        raise AssertionError("R2 trace continuity_id alignment mismatch vs M01 trace")
    known_m01 = m01_df["known"].to_numpy(dtype=bool)
    m01_scores = m01_df["score"].to_numpy(dtype=float)
    r2_scores = r2_trace["score"].to_numpy(dtype=float)
    if not np.array_equal(np.isfinite(r2_scores), known_m01):
        raise AssertionError("R2 known mask mismatch vs M01_R2_residual trace")
    if not np.allclose(r2_scores[known_m01], m01_scores[known_m01], atol=1e-12, rtol=1e-12):
        raise AssertionError("Reconstructed R2 deficit score diverges from M01_R2_residual CSV score")

    reconstructed: dict[str, pd.DataFrame] = {}
    validation_summary: dict[str, Any] = {}

    for target_model, src_model in RECONSTRUCT_MODELS.items():
        df = loaded[src_model].copy()
        scores = df["score"].to_numpy(dtype=float)
        known = df["known"].to_numpy(dtype=bool)
        th = float(df["threshold"].iloc[0])
        fb = df["threshold_fallback"].to_numpy(dtype=bool)

        raw_alarm = np.zeros(len(df), dtype=bool)
        raw_alarm[known] = scores[known] > th
        if not np.array_equal(raw_alarm, df["raw_alarm"].to_numpy(dtype=bool)):
            raise AssertionError(f"Raw alarm mismatch for {target_model}")

        eval_w = pd.DataFrame(
            {
                "window_start": df["window_start_ts"],
                "window_end": df["window_end_ts"],
                "continuity_id": df["continuity_id"].to_numpy(),
            }
        )
        final_alarm = p16.persistence_with_unknown(eval_w, raw_alarm, known, k=3)
        if src_model == target_model:
            # M07_M06_k3 was already k=3 in CSV; verify 100% parity
            if not np.array_equal(final_alarm, df["alarm"].to_numpy(dtype=bool)):
                raise AssertionError(f"M07_M06_k3 alarm parity mismatch")

        streaks = compute_streaks(df["continuity_id"].to_numpy(), raw_alarm, known)
        summary, ev_df = p16.evaluate_retrospective_events(
            eval_w,
            scores,
            raw_alarm,
            final_alarm,
            known,
            fb,
            events,
            c,
            target_model,
            "global",
            "native",
        )

        # Match against Phase 1.6 retrospective CSV benchmark
        ref_row = comp_csv[
            (comp_csv["model"] == target_model)
            & (comp_csv["threshold_mode"] == "global")
            & (comp_csv["support_scope"] == "native")
        ]
        if len(ref_row) != 1:
            raise AssertionError(f"Missing reference comparison row for {target_model}")
        ref = ref_row.iloc[0]

        checks_float = [
            "macro_event_coverage_eligible",
            "micro_event_coverage_eligible",
            "median_detection_delay_minutes",
            "non_event_alarm_episodes_per_observed_day",
            "non_event_alarm_duration_minutes",
            "alarm_duration_minutes",
        ]
        checks_int = [
            "detected_events",
            "observable_events",
            "non_event_alarm_episodes",
            "review_windows_eligible",
            "review_windows_supported",
            "unknown_windows",
        ]
        for k_int in checks_int:
            if int(summary[k_int]) != int(ref[k_int]):
                raise AssertionError(f"{target_model} {k_int}: {summary[k_int]} != {ref[k_int]}")
        for k_flt in checks_float:
            if not np.isclose(float(summary[k_flt]), float(ref[k_flt]), atol=1e-10, rtol=1e-10):
                raise AssertionError(f"{target_model} {k_flt}: {summary[k_flt]} != {ref[k_flt]}")

        ref_ev = ev_csv[
            (ev_csv["model"] == target_model)
            & (ev_csv["threshold_mode"] == "global")
            & (ev_csv["support_scope"] == "native")
        ].set_index("event_id")
        for r in ev_df.itertuples():
            rr = ref_ev.loc[r.event_id]
            if int(r.alarm_windows) != int(rr["alarm_windows"]):
                raise AssertionError(f"{target_model} {r.event_id} alarm_windows mismatch")
            if not np.isclose(float(r.detection_delay_minutes), float(rr["detection_delay_minutes"]), atol=1e-9):
                raise AssertionError(f"{target_model} {r.event_id} delay mismatch")

        if target_model == "M01_R2_residual_k3":
            for k_int in ["detected_events", "observable_events", "non_event_alarm_episodes", "review_windows_eligible", "review_windows_supported", "unknown_windows"]:
                assert int(summary[k_int]) == EXPECTED_M01_K3_TARGETS[k_int]
            for k_flt in ["macro_event_coverage_eligible", "micro_event_coverage_eligible", "median_detection_delay_minutes", "non_event_alarm_episodes_per_observed_day", "non_event_alarm_duration_minutes"]:
                assert np.isclose(float(summary[k_flt]), float(EXPECTED_M01_K3_TARGETS[k_flt]), atol=1e-9)
            for r in ev_df.itertuples():
                assert np.isclose(
                    float(r.detection_delay_minutes),
                    float(EXPECTED_M01_K3_TARGETS["event_delays"][r.event_id]),
                    atol=1e-9,
                )

        df["reconstructed_raw_alarm"] = raw_alarm
        df["reconstructed_alarm"] = final_alarm
        df["streak"] = streaks
        reconstructed[target_model] = df
        validation_summary[target_model] = {
            "threshold": th,
            "summary": summary,
            "events": ev_df.where(pd.notna(ev_df), None).to_dict("records"),
        }

    return {
        "reconstructed": reconstructed,
        "r2_trace": r2_trace,
        "validation_summary": validation_summary,
    }


def validate_windows_table_alignment(
    con: sqlite3.Connection,
    ref_df: pd.DataFrame,
    r2_trace: pd.DataFrame,
) -> dict[str, Any]:
    """Validate SQLite windows index, timestamps, and continuity alignment against trace BEFORE migration."""
    win_rows = con.execute(
        "SELECT idx, window_start, window_end, continuity_id, supported_pairs FROM windows ORDER BY idx ASC"
    ).fetchall()
    n_expected = len(ref_df)
    if len(win_rows) != n_expected:
        raise RuntimeError(f"SQLite windows row count {len(win_rows)} != expected trace {n_expected}")

    idx_arr = np.array([int(r[0]) for r in win_rows], dtype=np.int64)
    if not np.array_equal(idx_arr, np.arange(n_expected, dtype=np.int64)):
        raise RuntimeError("SQLite windows idx is not a contiguous 0..N-1 sequence")

    db_starts = np.array([str(r[1]) for r in win_rows], dtype=object)
    db_ends = np.array([str(r[2]) for r in win_rows], dtype=object)
    db_cont = np.array([int(r[3]) for r in win_rows], dtype=np.int64)
    db_sup = np.array([int(r[4] or 0) for r in win_rows], dtype=np.int64)

    if not np.array_equal(db_starts, ref_df["window_start"].to_numpy(dtype=object)):
        raise RuntimeError("SQLite windows.window_start does not align with trace window_start")
    if not np.array_equal(db_ends, ref_df["window_end"].to_numpy(dtype=object)):
        raise RuntimeError("SQLite windows.window_end does not align with trace window_end")
    if not np.array_equal(db_cont, ref_df["continuity_id"].to_numpy(dtype=np.int64)):
        raise RuntimeError("SQLite windows.continuity_id does not align with trace continuity_id")

    if not np.array_equal(db_starts, r2_trace["window_start"].to_numpy(dtype=object)):
        raise RuntimeError("SQLite windows.window_start does not align with R2 trace")
    if not np.array_equal(db_ends, r2_trace["window_end"].to_numpy(dtype=object)):
        raise RuntimeError("SQLite windows.window_end does not align with R2 trace")

    idx_names = {r[1] for r in con.execute("PRAGMA index_list('windows')").fetchall()}
    return {
        "rows_verified": n_expected,
        "idx_contiguous": True,
        "timestamps_and_continuity_aligned": True,
        "windows_indexes": sorted(idx_names),
        "r0_unsupported_windows": int(np.sum(db_sup == 0)),
        "continuity_arr": db_cont,
        "supported_pairs_arr": db_sup,
    }


def migrate_replay_sqlite(
    db_path: Path,
    reconstructed: dict[str, pd.DataFrame],
    r2_trace: pd.DataFrame,
    frozen14_dir: Path,
    retro16_dir: Path,
) -> dict[str, Any]:
    """Step 5: Validate DB alignment, audit E-series R0 support, and atomically migrate SQLite (Windows-safe)."""
    if not db_path.is_file():
        raise FileNotFoundError(
            f"Base SQLite replay cache missing at {db_path}. Run python -m src.build_replay_cache first."
        )

    ablation14 = pd.read_csv(frozen14_dir / "ablation-comparison.csv").set_index("model")
    thresh16 = pd.read_csv(retro16_dir / "thresholds.csv").set_index("model")
    ref_df = reconstructed["M01_R2_residual_k3"]

    tmp_path = db_path.with_suffix(".sqlite.tmp")
    if tmp_path.exists():
        tmp_path.unlink()
    shutil.copy2(db_path, tmp_path)

    con: sqlite3.Connection | None = None
    try:
        con = sqlite3.connect(tmp_path)
        con.execute("PRAGMA journal_mode=OFF")
        con.execute("PRAGMA synchronous=OFF")

        # Mandatory pre-migration validation of windows idx, timestamps, continuity & indexes
        pre_align = validate_windows_table_alignment(con, ref_df, r2_trace)
        cont_arr = pre_align["continuity_arr"]
        sup_pairs_arr = pre_align["supported_pairs_arr"]
        expected_idx = np.arange(len(ref_df), dtype=np.int64)

        # Verify existing E-series index alignment before touching scores table
        e_models = [
            "E00_rule",
            "E01_IF",
            "E02_LOF",
            "E03_residual",
            "E04_IF_LOF",
            "E05_IF_LOF_residual",
            "E06_STRL",
        ]
        e_cached: dict[str, list[tuple[Any, ...]]] = {}
        for m_id in e_models:
            s_rows = con.execute(
                "SELECT window_idx, score, raw_alarm, alarm FROM scores WHERE model = ? ORDER BY window_idx ASC",
                (m_id,),
            ).fetchall()
            if len(s_rows) != len(ref_df):
                raise RuntimeError(f"Existing E-series model {m_id} row count {len(s_rows)} != {len(ref_df)}")
            s_idx = np.array([int(r[0]) for r in s_rows], dtype=np.int64)
            if not np.array_equal(s_idx, expected_idx):
                raise RuntimeError(f"Existing E-series model {m_id} window_idx misaligned vs windows.idx")
            e_cached[m_id] = s_rows

        # Ensure windows indexes exist for fast lookup
        con.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_windows_idx ON windows(idx)")
        con.execute("CREATE INDEX IF NOT EXISTS idx_windows_end ON windows(window_end)")

        # Rebuild scores table cleanly in bulk (preserves frozen E-series scores & alarms; audits R0 support)
        con.execute("DROP TABLE IF EXISTS scores_new")
        con.execute(
            "CREATE TABLE scores_new ("
            "window_idx INTEGER NOT NULL, "
            "model TEXT NOT NULL, "
            "score REAL, "
            "raw_alarm INTEGER NOT NULL, "
            "alarm INTEGER NOT NULL, "
            "known INTEGER NOT NULL DEFAULT 1, "
            "streak INTEGER NOT NULL DEFAULT 0)"
        )

        e_series_audit: dict[str, dict[str, Any]] = {}
        for m_id in e_models:
            s_rows = e_cached[m_id]
            spec = MODEL_REGISTRY[m_id]
            score_arr = np.array(
                [float(r[1]) if r[1] is not None else np.nan for r in s_rows], dtype=float
            )
            raw_arr = np.array([bool(r[2]) for r in s_rows], dtype=bool)
            alm_arr = np.array([bool(r[3]) for r in s_rows], dtype=bool)
            # R0-dependent E-series (E03, E05, E06) had 44 unsupported windows legacy 0-filled in Phase 1.4.
            # Preserve frozen scores/raw_alarm/alarm intact, while marking known=0 on unsupported R0 so
            # live replay never regresses unsupported R0 windows into 'no_alarm'.
            if spec.recovery_family == "R0":
                known_arr = (sup_pairs_arr > 0) & np.isfinite(score_arr)
            else:
                known_arr = np.isfinite(score_arr)

            st_arr = compute_streaks(cont_arr, raw_arr, known_arr)
            con.executemany(
                "INSERT INTO scores_new (window_idx, model, score, raw_alarm, alarm, known, streak) "
                "VALUES (?, ?, ?, ?, ?, ?, ?)",
                [
                    (
                        int(s_rows[i][0]),
                        m_id,
                        s_rows[i][1],
                        int(bool(raw_arr[i])),
                        int(bool(alm_arr[i])),
                        int(bool(known_arr[i])),
                        int(st_arr[i]),
                    )
                    for i in range(len(s_rows))
                ],
            )
            e_series_audit[m_id] = {
                "recovery_family": spec.recovery_family,
                "frozen_raw_alarms_preserved": int(np.sum(raw_arr)),
                "frozen_alarms_preserved": int(np.sum(alm_arr)),
                "known_supported_rows": int(np.sum(known_arr)),
                "known_unsupported_rows": int(np.sum(~known_arr)),
            }

        # Insert reconstructed Phase 1.6 k=3 models
        for target_model, df in reconstructed.items():
            scores = df["score"].to_numpy(dtype=float)
            known = df["known"].to_numpy(dtype=bool)
            raw_a = df["reconstructed_raw_alarm"].to_numpy(dtype=bool)
            fin_a = df["reconstructed_alarm"].to_numpy(dtype=bool)
            streaks = df["streak"].to_numpy(dtype=int)
            payload = [
                (
                    i,
                    target_model,
                    float(scores[i]) if bool(known[i]) and np.isfinite(scores[i]) else None,
                    int(bool(raw_a[i])),
                    int(bool(fin_a[i])),
                    int(bool(known[i])),
                    int(streaks[i]),
                )
                for i in range(len(df))
            ]
            con.executemany(
                "INSERT INTO scores_new (window_idx, model, score, raw_alarm, alarm, known, streak) "
                "VALUES (?, ?, ?, ?, ?, ?, ?)",
                payload,
            )

        con.execute("DROP TABLE scores")
        con.execute("ALTER TABLE scores_new RENAME TO scores")
        con.execute("CREATE UNIQUE INDEX idx_scores_model_idx ON scores(model, window_idx)")

        # Write exact R2 recovery table
        r2_df = pd.DataFrame(
            {
                "window_idx": np.arange(len(r2_trace), dtype=int),
                "r2_recovery_score": r2_trace["score"].to_numpy(dtype=float),
                "r2_actual_rate": r2_trace["actual_rate"].to_numpy(dtype=float),
                "r2_expected_rate": r2_trace["expected_rate"].to_numpy(dtype=float),
                "r2_supported_pairs": r2_trace["supported_pairs"].to_numpy(dtype=int),
                "r2_exact_pairs": r2_trace["exact_pairs"].to_numpy(dtype=int),
                "r2_fallback_pairs": r2_trace["fallback_pairs"].to_numpy(dtype=int),
            }
        )
        r2_df.to_sql("recovery_r2", con, if_exists="replace", index=False)
        con.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_recovery_r2_idx ON recovery_r2(window_idx)")

        # Write authoritative model_registry table with calibrated thresholds
        reg_rows = []
        for m_id, spec in MODEL_REGISTRY.items():
            if spec.experiment_id == "phase1_4/run_001":
                th = float(ablation14.loc[m_id, "threshold"])
            else:
                src_k = RECONSTRUCT_MODELS[m_id]
                th = float(thresh16.loc[src_k, "global_threshold"])
            reg_rows.append({**spec.to_dict(), "threshold": th})
        pd.DataFrame(reg_rows).to_sql("model_registry", con, if_exists="replace", index=False)

        con.commit()
        counts = dict(con.execute("SELECT model, COUNT(*) FROM scores GROUP BY model").fetchall())
        r2_count = int(con.execute("SELECT COUNT(*) FROM recovery_r2").fetchone()[0])
    finally:
        if con is not None:
            con.close()

    # Ensure all handles are closed before atomic replace on Windows
    os.replace(tmp_path, db_path)
    return {
        "model_counts": counts,
        "recovery_r2_rows": r2_count,
        "db_path": str(db_path),
        "pre_migration_alignment": {
            k: v for k, v in pre_align.items() if k not in ("continuity_arr", "supported_pairs_arr")
        },
        "e_series_audit": e_series_audit,
    }


def write_outputs(
    out_dir: Path,
    prov: dict[str, Any],
    val_res: dict[str, Any],
    migration: dict[str, Any],
) -> None:
    """Persist provenance manifest and scientific validation reports."""
    out_dir.mkdir(parents=True, exist_ok=True)
    m01 = val_res["validation_summary"]["M01_R2_residual_k3"]
    manifest = {
        "phase": "2.4A",
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "selected_demonstration_candidate": "M01_R2_residual_k3",
        "scientific_position": (
            "Selected demonstration candidate from retrospective exploratory Phase 1.6 evaluation; "
            "NOT an independently validated final production model."
        ),
        "raw_csv_path": prov["raw_csv_path"],
        "raw_sha256": prov["raw_sha256"],
        "raw_csv_sha256_verified": prov["raw_csv_sha256_verified"],
        "phase1_6_trace_path": prov["trace_path"],
        "phase1_6_trace_sha256": prov["trace_sha256"],
        "reconstruction_method": {
            "source_model": "M01_R2_residual",
            "threshold_mode": "global",
            "threshold_quantile": 0.995,
            "threshold_value": m01["threshold"],
            "persistence_k": 3,
            "persistence_function": "src.phase1_6.persistence_with_unknown",
            "unknown_policy": "preserve NaN as unknown; reset persistence streak on continuity break or unknown",
            "e_series_r0_policy": (
                "Preserve frozen Phase 1.4 scores/raw_alarm/alarm unchanged; mark R0-dependent E03/E05/E06 "
                "windows with supported_pairs==0 as known=0 (data_status=unsupported_r0) so they never "
                "regress into no_alarm."
            ),
            "retrained": False,
            "retuned": False,
        },
        "r2_trace_verification": "exact_match_within_1e-12_vs_M01_R2_residual_scores",
        "sqlite_migration": migration,
    }
    (out_dir / "replay-provenance-manifest.json").write_text(
        json.dumps(manifest, indent=2), encoding="utf-8"
    )
    (out_dir / "validation-report.json").write_text(
        json.dumps(val_res["validation_summary"], indent=2, default=str), encoding="utf-8"
    )

    s = m01["summary"]
    lines = [
        "# Phase 2.4 — Scientific Replay Validation Report",
        "",
        f"- **Selected Demonstration Candidate**: `M01_R2_residual_k3` (Contextual Pressure Recovery + Temporal Persistence)",
        f"- **Source Experiment**: `phase1_6/retrospective_exploratory_001` (`global` P99.5 = `{m01['threshold']:.12f}`, `k=3`)",
        f"- **Dataset SHA-256**: `{prov['raw_sha256']}`",
        "- **Retraining / Retuning**: None (reconstructed directly from Phase 1.6 trace via `persistence_with_unknown`)",
        "",
        "## Verified Benchmark Parity (`M01_R2_residual_k3`)",
        f"- Detected events: **{s['detected_events']}/{s['observable_events']}**",
        f"- Macro event coverage (eligible): **{s['macro_event_coverage_eligible']*100:.4f}%**",
        f"- Micro event coverage (eligible): **{s['micro_event_coverage_eligible']*100:.4f}%**",
        f"- Median detection delay: **{s['median_detection_delay_minutes']:.1f} min**",
        f"- Non-event alarm episodes: **{s['non_event_alarm_episodes']}** ({s['non_event_alarm_episodes_per_observed_day']:.4f} / observed day)",
        f"- Non-event alarm duration: **{s['non_event_alarm_duration_minutes']:.1f} min**",
        f"- Windows: **{s['review_windows_eligible']}** eligible / **{s['review_windows_supported']}** supported / **{s['unknown_windows']}** unknown",
        "",
        "## Per-Event Delays",
    ]
    for ev in m01["events"]:
        lines.append(
            f"- `{ev['event_id']}`: **{ev['detection_delay_minutes']:.1f} min** "
            f"({ev['alarm_windows']}/{ev['event_windows_eligible']} windows, cov `{ev['event_coverage_eligible']*100:.2f}%`)"
        )
    (out_dir / "VALIDATION-REPORT.md").write_text("\n".join(lines) + "\n", encoding="utf-8")


def run_phase24(
    raw_csv: Path = RAW_CSV_DEFAULT,
    frozen14_dir: Path = FROZEN_14_DIR,
    retro16_dir: Path = RETRO_16_DIR,
    db_path: Path = DB_DEFAULT,
    out_dir: Path = OUT_DIR_DEFAULT,
    plain: bool = False,
) -> dict[str, Any]:
    """Execute full Phase 2.4 scientific replay validation and SQLite cache migration."""
    rep = Reporter(plain=plain)
    rep.header("METROGUARD AI", "Scientific Replay Validation (Phase 2.4)")
    t0 = time.perf_counter()

    try:
        prov = check_provenance(raw_csv, frozen14_dir, retro16_dir)
        rep.step(
            1,
            5,
            "Checking experiment provenance",
            "OK",
            f"Raw CSV SHA256 verified: {prov['raw_sha256'][:12]}...",
        )
    except Exception as exc:
        rep.step(1, 5, "Checking experiment provenance", "ERROR", str(exc))
        raise

    try:
        loaded = load_phase16_traces(retro16_dir, frozen14_dir)
        rep.step(2, 5, "Loading historical scores", "OK", f"{len(loaded)} source traces aligned (158,852 windows)")
    except Exception as exc:
        rep.step(2, 5, "Loading historical scores", "ERROR", str(exc))
        raise

    try:
        val_res = reconstruct_and_validate(loaded, retro16_dir, raw_csv)
        rep.step(3, 5, "Reconstructing temporal decisions", "OK", "k=3 persistence + R2 exact rate verified")
        rep.step(4, 5, "Validating benchmark consistency", "OK", "M01+k3, M04+k3, M07 matched Phase 1.6 CSV")
    except Exception as exc:
        rep.step(3, 5, "Reconstructing temporal decisions", "ERROR", str(exc))
        rep.step(4, 5, "Validating benchmark consistency", "ERROR", "Halted due to validation mismatch")
        raise

    try:
        migration = migrate_replay_sqlite(
            db_path, val_res["reconstructed"], val_res["r2_trace"], frozen14_dir, retro16_dir
        )
        write_outputs(out_dir, prov, val_res, migration)
        rep.step(5, 5, "Building replay cache", "OK", f"Atomic migration complete ({time.perf_counter()-t0:.2f}s)")
    except Exception as exc:
        rep.step(5, 5, "Building replay cache", "ERROR", str(exc))
        raise

    m01_s = val_res["validation_summary"]["M01_R2_residual_k3"]["summary"]
    m01_e = {e["event_id"]: e for e in val_res["validation_summary"]["M01_R2_residual_k3"]["events"]}
    rep.summary_table(
        "M01_R2_residual_k3 — Verified Replay Parity",
        [
            ("Detected Events", f"{m01_s['detected_events']}/{m01_s['observable_events']}"),
            ("Macro Event Coverage (Eligible)", f"{m01_s['macro_event_coverage_eligible']*100:.4f}%"),
            ("Micro Event Coverage (Eligible)", f"{m01_s['micro_event_coverage_eligible']*100:.4f}%"),
            ("Median Detection Delay", f"{m01_s['median_detection_delay_minutes']:.1f} min"),
            ("Non-Event Alarm Episodes", f"{m01_s['non_event_alarm_episodes']} ({m01_s['non_event_alarm_episodes_per_observed_day']:.4f}/day)"),
            ("Non-Event Alarm Duration", f"{m01_s['non_event_alarm_duration_minutes']:.1f} min"),
            ("Eligible / Supported / Unknown", f"{m01_s['review_windows_eligible']:,} / {m01_s['review_windows_supported']:,} / {m01_s['unknown_windows']}"),
            ("Event Delays (E1 / E2 / E3 / E4)", f"{m01_e['event_1']['detection_delay_minutes']:.0f}m / {m01_e['event_2']['detection_delay_minutes']:.0f}m / {m01_e['event_3']['detection_delay_minutes']:.0f}m / {m01_e['event_4']['detection_delay_minutes']:.0f}m"),
        ],
    )
    return {"provenance": prov, "validation": val_res["validation_summary"], "migration": migration}


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--raw", type=Path, default=RAW_CSV_DEFAULT)
    ap.add_argument("--db", type=Path, default=DB_DEFAULT)
    ap.add_argument("--out", type=Path, default=OUT_DIR_DEFAULT)
    ap.add_argument("--plain", action="store_true", help="Force plain-text terminal output")
    args = ap.parse_args()
    try:
        run_phase24(raw_csv=args.raw, db_path=args.db, out_dir=args.out, plain=args.plain)
    except Exception as exc:
        print(f"ERROR: Phase 2.4 halted: {exc}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
