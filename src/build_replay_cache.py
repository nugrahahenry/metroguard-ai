"""Precompute fast SQLite replay cache from frozen Phase 1.4 artifacts and causal raw sensor windows.

Never retrains models; strictly preserves frozen Phase 1.4 scores, thresholds, and alarms.
"""
from __future__ import annotations

import argparse
import json
import sqlite3
from pathlib import Path

import pandas as pd

from src import phase1_2 as p
from src import phase1_6 as p16

ROOT = Path(__file__).resolve().parents[1]


def build_cache(
    raw_csv: Path,
    frozen_dir: Path,
    db_path: Path,
) -> dict[str, int]:
    """Build metroguard_replay.sqlite from frozen Phase 1.4 outputs and causal sensor windows."""
    proto = json.loads((frozen_dir / "protocol.json").read_text(encoding="utf-8"))
    assert proto["status"] == "completed"

    trace = pd.read_csv(frozen_dir / "recovery-trace.csv")
    n_rev = len(trace)
    assert n_rev == proto["split"]["review"]["rows"]

    # Build causal 60 s window sensor summaries strictly matching Phase 1.2/1.4 protocol
    c = proto["config"]
    raw = pd.read_csv(raw_csv, usecols=["timestamp"] + p.ANALOG + p.DIGITAL)
    f = p.prepare_raw(raw, int(c["max_gap_seconds"]))
    del raw
    w, _ = p16.build_windows_with_state(f, c)
    del f

    w["window_start"] = w["window_start"].astype(str)
    w["window_end"] = w["window_end"].astype(str)

    sensor_cols = [
        "window_start",
        "window_end",
        "n_samples",
        "window_state",
        "TP2_mean",
        "TP3_mean",
        "H1_mean",
        "DV_pressure_mean",
        "Oil_temperature_mean",
        "COMP_mean",
        "DV_eletric_mean",
        "Towers_mean",
        "MPG_mean",
        "LPS_mean",
        "Pressure_switch_mean",
        "Oil_level_mean",
        "Caudal_impulses_mean",
    ]
    merged = trace.merge(w[sensor_cols], on=["window_start", "window_end"], how="inner", validate="one_to_one")
    if len(merged) != n_rev:
        raise RuntimeError(f"Expected {n_rev} joined review windows, got {len(merged)}")

    merged.insert(0, "idx", range(len(merged)))

    scores = pd.read_csv(frozen_dir / "window-scores.csv")
    idx_map = merged.set_index(["window_start", "window_end"])["idx"]
    scores["window_idx"] = scores.set_index(["window_start", "window_end"]).index.map(idx_map)
    if scores["window_idx"].isna().any():
        raise RuntimeError("Unmapped window_scores rows encountered")
    scores["window_idx"] = scores["window_idx"].astype(int)
    scores["raw_alarm"] = scores["raw_alarm"].astype(int)
    scores["alarm"] = scores["alarm"].astype(int)

    db_path.parent.mkdir(parents=True, exist_ok=True)
    if db_path.exists():
        db_path.unlink()

    con = sqlite3.connect(db_path)
    try:
        merged.to_sql("windows", con, if_exists="replace", index=False)
        scores[["window_idx", "model", "score", "raw_alarm", "alarm"]].to_sql(
            "scores", con, if_exists="replace", index=False
        )
        con.execute("CREATE UNIQUE INDEX idx_windows_idx ON windows(idx)")
        con.execute("CREATE INDEX idx_windows_end ON windows(window_end)")
        con.execute("CREATE UNIQUE INDEX idx_scores_model_idx ON scores(model, window_idx)")
        con.commit()
    finally:
        con.close()

    return {"windows": len(merged), "scores": len(scores)}


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument(
        "--raw",
        type=Path,
        default=ROOT / "data/raw/MetroPT3(AirCompressor).csv",
    )
    ap.add_argument("--frozen", type=Path, default=ROOT / "outputs/phase1_4/run_001")
    ap.add_argument("--db", type=Path, default=ROOT / "outputs/phase2_cache/metroguard_replay.sqlite")
    args = ap.parse_args()
    stats = build_cache(args.raw, args.frozen, args.db)
    print("Replay SQLite cache built:", stats, "at", args.db)


if __name__ == "__main__":
    main()
