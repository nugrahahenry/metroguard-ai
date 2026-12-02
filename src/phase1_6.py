"""Phase 1.6 — Model refinement, recovery isolation, and threshold validation.

Implements:
- Development-only chronological validation (Fold A: 40/20/20, Fold B: 60/20/20)
  strictly before the first reported event (2020-04-18 00:00:00).
- Recovery isolation across R_global, R0_state, R1_pressure, and R2_phase.
- Candidate detectors M00-M07 plus k=3 persistence controls on baselines/residuals.
- Global vs state-conditioned P99.5 thresholding with >=1000 calibration window
  support per state and global fallback.
- Separate predeclared single-shot retrospective exploratory evaluation on the
  previously inspected 4-event benchmark for RM3 evidence (zero post-hoc tuning).
"""
from __future__ import annotations

import argparse
import json
import platform
import time
import tracemalloc
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
import psutil
import sklearn
from sklearn.ensemble import IsolationForest
from sklearn.impute import SimpleImputer
from sklearn.neighbors import LocalOutlierFactor
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import RobustScaler

from src import phase1_2 as p
from src import phase1_3 as p13
from src import phase1_5 as p15

ROOT = p.ROOT
STATES = ["off", "offloaded", "loaded", "starting"]
RECOVERY_MODELS = ["R_global", "R0_state", "R1_pressure", "R2_phase"]
CANDIDATE_MODELS = [
    "M00_R0_residual",
    "M01_R2_residual",
    "M02_IF",
    "M03_LOF",
    "M04_IF_R2",
    "M05_LOF_R2",
    "M06_IF_LOF_R2",
    "M07_M06_k3",
]
PERSISTENCE_CONTROLS = [
    "M00_R0_residual_k3",
    "M01_R2_residual_k3",
    "M02_IF_k3",
    "M03_LOF_k3",
    "M04_IF_R2_k3",
    "M05_LOF_R2_k3",
]
ALL_MODELS = CANDIDATE_MODELS + PERSISTENCE_CONTROLS


def build_windows_with_state(f: pd.DataFrame, c: dict[str, Any]) -> tuple[pd.DataFrame, dict[str, int]]:
    """Build causal 60 s windows and attach causal window-level operating state.

    Window state is the mode of raw sample states strictly inside [window_start, window_end),
    breaking ties deterministically with the last sample's state in that window.
    """
    w, audit = p.build_windows(f, c)
    freq = f"{c['window_seconds']}s"
    z = f.assign(window_start=f.timestamp.dt.floor(freq), state_str=f.state.astype(str))
    counts = z.groupby(["window_start", "state_str"], sort=False).size().unstack(fill_value=0)
    last_state = z.groupby("window_start", sort=False)["state_str"].last()
    n_unique = z.groupby("window_start", sort=False)["state_str"].nunique()

    # Deterministic tie-breaking: pick state with max count, favoring last_state on ties.
    max_cnt = counts.max(axis=1)
    mode_state = counts.idxmax(axis=1)
    for ws in counts.index:
        ls = last_state.loc[ws]
        if ls in counts.columns and counts.loc[ws, ls] == max_cnt.loc[ws]:
            mode_state.loc[ws] = ls

    w = w.copy()
    w["window_state"] = w["window_start"].map(mode_state).astype(str)
    w["window_state_last"] = w["window_start"].map(last_state).astype(str)
    w["window_state_changes"] = w["window_start"].map(n_unique).fillna(1).astype(int) - 1
    return w, audit


def fit_recovery_tables(pairs: pd.DataFrame, min_pairs: int) -> dict[str, pd.DataFrame]:
    """Fit R_global alongside R0_state, R1_pressure, and R2_phase on training pairs only."""
    tables = p15.fit_tables(pairs, min_pairs)
    cnt = int(len(pairs))
    med = float(pairs["rate"].median()) if cnt > 0 else np.nan
    tables["R_global"] = pd.DataFrame(
        [{"count": cnt, "expected": med, "supported": cnt >= min_pairs}]
    )
    return tables


def predict_recovery(
    pairs: pd.DataFrame, tables: dict[str, pd.DataFrame], name: str
) -> tuple[np.ndarray, np.ndarray]:
    """Predict expected recovery rate and exact/backoff/unknown level."""
    if name == "R_global":
        t = tables["R_global"]
        if bool(t["supported"].iloc[0]):
            val = float(t["expected"].iloc[0])
            z = np.full(len(pairs), val, dtype=float)
            lvl = np.full(len(pairs), "R_global", dtype=object)
        else:
            z = np.full(len(pairs), np.nan, dtype=float)
            lvl = np.full(len(pairs), "unknown", dtype=object)
        return z, lvl
    return p15.predict(pairs, tables, name)


def recovery_window_scores(
    pairs: pd.DataFrame, w: pd.DataFrame, tables: dict[str, pd.DataFrame], name: str
) -> pd.DataFrame:
    """Aggregate pair-level recovery deficit to windows, preserving NaN for unknown support."""
    z, lvl = predict_recovery(pairs, tables, name)
    known = np.isfinite(z)
    deficit = np.where(known, np.maximum(0.0, z - pairs["rate"].to_numpy()), np.nan)
    tmp = pd.DataFrame(
        {
            "window_start": pairs["window_start"].to_numpy(),
            "rate": pairs["rate"].to_numpy(),
            "expected": z,
            "deficit": deficit,
            "is_supported": known.astype(int),
            "is_exact": (lvl == name).astype(int),
            "is_fallback": (known & (lvl != name)).astype(int),
        }
    )
    agg = tmp.groupby("window_start", sort=False).agg(
        score=("deficit", "mean"),
        actual_rate=("rate", "mean"),
        expected_rate=("expected", "mean"),
        supported_pairs=("is_supported", "sum"),
        total_pairs=("rate", "size"),
        exact_pairs=("is_exact", "sum"),
        fallback_pairs=("is_fallback", "sum"),
    )
    res = w[["window_start"]].join(agg, on="window_start")
    for col in ["supported_pairs", "total_pairs", "exact_pairs", "fallback_pairs"]:
        res[col] = res[col].fillna(0).astype(int)
    # Explicit policy: zero supported pairs => NaN (unknown), NOT zero deficit.
    res.loc[res["supported_pairs"] == 0, "score"] = np.nan
    return res


def normalization_finite(cal_scores: np.ndarray) -> tuple[float, float]:
    """Compute robust median/IQR normalization strictly on finite calibration scores."""
    a = np.asarray(cal_scores, dtype=float)
    finite = a[np.isfinite(a)]
    if len(finite) == 0:
        raise ValueError("No finite calibration scores for normalization")
    return p13.normalization(finite)


def persistence_with_unknown(
    w: pd.DataFrame, raw_alarm: np.ndarray, known_mask: np.ndarray, k: int
) -> np.ndarray:
    """Apply k-window temporal persistence, resetting on continuity gaps AND unknown windows."""
    if k < 1:
        raise ValueError("Persistence k must be >= 1")
    known = pd.Series(np.asarray(known_mask, dtype=bool), index=w.index)
    a = pd.Series(np.asarray(raw_alarm, dtype=bool), index=w.index) & known
    if len(a) != len(w):
        raise ValueError("Length mismatch in persistence_with_unknown")
    reset = w["continuity_id"].ne(w["continuity_id"].shift()) | (~known) | (~a)
    streak = a.groupby(reset.cumsum()).cumsum()
    return (a & streak.ge(k)).to_numpy()


def fit_thresholds(
    cal_scores: np.ndarray,
    cal_states: np.ndarray,
    q: float,
    min_state_windows: int,
) -> dict[str, Any]:
    """Fit global and state-conditioned quantile thresholds on finite calibration windows."""
    scores = np.asarray(cal_scores, dtype=float)
    states = np.asarray(cal_states, dtype=str)
    finite = np.isfinite(scores)
    if not finite.any():
        raise ValueError("Calibration scores have no finite values")
    tau_global = float(np.quantile(scores[finite], q))
    state_thresholds: dict[str, float] = {}
    state_counts: dict[str, int] = {}
    state_fallback: dict[str, bool] = {}
    for st in STATES:
        m = finite & (states == st)
        cnt = int(m.sum())
        state_counts[st] = cnt
        if cnt >= min_state_windows:
            state_thresholds[st] = float(np.quantile(scores[m], q))
            state_fallback[st] = False
        else:
            state_thresholds[st] = tau_global
            state_fallback[st] = True
    return {
        "global_threshold": tau_global,
        "global_supported_cal": int(finite.sum()),
        "state_thresholds": state_thresholds,
        "state_supported_cal": state_counts,
        "state_fallback": state_fallback,
    }


def apply_threshold(
    scores: np.ndarray,
    states: np.ndarray,
    thresh_spec: dict[str, Any],
    mode: str,
) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """Apply global or state_conditioned threshold while keeping unknown scores missing."""
    s = np.asarray(scores, dtype=float)
    st = np.asarray(states, dtype=str)
    known = np.isfinite(s)
    if mode == "global":
        th_arr = np.full(len(s), thresh_spec["global_threshold"], dtype=float)
        fb_arr = np.zeros(len(s), dtype=bool)
    elif mode == "state_conditioned":
        st_map = thresh_spec["state_thresholds"]
        fb_map = thresh_spec["state_fallback"]
        g_th = thresh_spec["global_threshold"]
        th_arr = np.array([st_map.get(x, g_th) for x in st], dtype=float)
        fb_arr = np.array([fb_map.get(x, True) for x in st], dtype=bool)
    else:
        raise ValueError(f"Unsupported threshold mode: {mode}")

    raw_alarm = np.zeros(len(s), dtype=bool)
    raw_alarm[known] = s[known] > th_arr[known]
    return raw_alarm, known, th_arr, fb_arr


def _episode_lengths_minutes(w: pd.DataFrame, mask: np.ndarray, window_seconds: int) -> list[float]:
    """Compute duration in minutes for each contiguous alarm episode (breaking on gaps)."""
    m = pd.Series(np.asarray(mask, dtype=bool), index=w.index)
    if not m.any():
        return []
    new_ep = m & (~m.shift(fill_value=False) | w["continuity_id"].ne(w["continuity_id"].shift()))
    ep_id = new_ep.cumsum()
    counts = m.groupby(ep_id).sum()
    counts = counts[counts > 0]
    return [float(c * window_seconds / 60.0) for c in counts.tolist()]


def _daily_concentration(w: pd.DataFrame, alarm_mask: np.ndarray, denom_mask: np.ndarray) -> dict[str, float]:
    """Compute daily alarm concentration statistics over observed eligible days."""
    df = pd.DataFrame(
        {
            "day": w["window_start"].dt.floor("D"),
            "alarm": np.asarray(alarm_mask, dtype=bool),
            "denom": np.asarray(denom_mask, dtype=bool),
        }
    )
    df = df.loc[df["denom"]]
    if df.empty:
        return {
            "observed_days": 0,
            "days_with_alarms": 0,
            "max_daily_alarm_share": np.nan,
            "top3_days_alarm_fraction": np.nan,
        }
    daily = df.groupby("day").agg(alarms=("alarm", "sum"), n=("denom", "sum"))
    daily["share"] = daily["alarms"] / daily["n"]
    total_alarms = float(daily["alarms"].sum())
    top3_frac = (
        float(daily["alarms"].nlargest(3).sum() / total_alarms) if total_alarms > 0 else 0.0
    )
    return {
        "observed_days": int(len(daily)),
        "days_with_alarms": int((daily["alarms"] > 0).sum()),
        "max_daily_alarm_share": float(daily["share"].max()),
        "top3_days_alarm_fraction": top3_frac,
    }


def evaluate_development_window_set(
    w: pd.DataFrame,
    scores: np.ndarray,
    raw_alarm: np.ndarray,
    final_alarm: np.ndarray,
    known_mask: np.ndarray,
    fb_mask: np.ndarray,
    c: dict[str, Any],
    model: str,
    threshold_mode: str,
    support_scope: str,
    fold_name: str,
) -> dict[str, Any]:
    """Compute development-only metrics (never labeled as verified false positives)."""
    win_sec = int(c["window_seconds"])
    n_total = int(len(w))
    n_known = int(known_mask.sum())
    n_unknown = n_total - n_known
    denom = known_mask if support_scope == "native" else np.ones(n_total, dtype=bool)
    obs_days = float(denom.sum() * win_sec / 86400.0)
    a = np.asarray(final_alarm, dtype=bool) & denom
    ep_starts = int(p.episode_starts(w, a).sum())
    ep_durs = _episode_lengths_minutes(w, a, win_sec)
    daily = _daily_concentration(w, a, denom)

    return {
        "fold": fold_name,
        "scope": "development_only",
        "model": model,
        "threshold_mode": threshold_mode,
        "support_scope": support_scope,
        "eligible_windows": n_total,
        "supported_windows": n_known,
        "unknown_windows": n_unknown,
        "unknown_coverage_share": float(n_unknown / n_total) if n_total else np.nan,
        "threshold_fallback_windows": int((fb_mask & known_mask).sum()),
        "threshold_fallback_share": float((fb_mask & known_mask).sum() / n_known) if n_known else np.nan,
        "raw_alarm_windows": int((raw_alarm & denom).sum()),
        "alarm_windows": int(a.sum()),
        "dev_alarm_rate_over_supported": float(a.sum() / n_known) if n_known else np.nan,
        "dev_alarm_rate_over_eligible": float(a.sum() / n_total) if n_total else np.nan,
        "dev_alarm_episodes": ep_starts,
        "dev_alarm_episodes_per_observed_day": float(ep_starts / obs_days) if obs_days > 0 else np.nan,
        "alarm_duration_minutes": float(a.sum() * win_sec / 60.0),
        "mean_alarm_episode_duration_minutes": float(np.mean(ep_durs)) if ep_durs else 0.0,
        "observed_days": obs_days,
        **daily,
    }


def evaluate_retrospective_events(
    w: pd.DataFrame,
    scores: np.ndarray,
    raw_alarm: np.ndarray,
    final_alarm: np.ndarray,
    known_mask: np.ndarray,
    fb_mask: np.ndarray,
    events: list[dict[str, Any]],
    c: dict[str, Any],
    model: str,
    threshold_mode: str,
    support_scope: str,
) -> tuple[dict[str, Any], pd.DataFrame]:
    """Evaluate retrospective exploratory event metrics with explicit denominators."""
    win_sec = int(c["window_seconds"])
    masks, non_event = p.event_masks(w, events)
    n_total = int(len(w))
    n_known = int(known_mask.sum())
    n_unknown = n_total - n_known

    rows = []
    tot_ev_eligible = 0
    tot_ev_supported = 0
    tot_ev_hits = 0
    for e in events:
        m = masks[e["id"]]
        m_sup = m & known_mask
        hit = m & final_alarm
        first = w.loc[hit, "window_end"].min()
        ev_elig = int(m.sum())
        ev_sup = int(m_sup.sum())
        ev_hits = int(hit.sum())
        tot_ev_eligible += ev_elig
        tot_ev_supported += ev_sup
        tot_ev_hits += ev_hits
        rows.append(
            {
                "model": model,
                "threshold_mode": threshold_mode,
                "support_scope": support_scope,
                "event_id": e["id"],
                "event_windows_eligible": ev_elig,
                "event_windows_supported": ev_sup,
                "alarm_windows": ev_hits,
                "event_coverage_eligible": float(ev_hits / ev_elig) if ev_elig else np.nan,
                "event_coverage_supported": float(ev_hits / ev_sup) if ev_sup else np.nan,
                "detected": bool(hit.any()) if ev_elig else None,
                "first_alarm": first,
                "detection_delay_minutes": (
                    float((first - e["start"]).total_seconds() / 60.0) if pd.notna(first) else np.nan
                ),
                "max_score": float(np.nanmax(scores[m])) if m_sup.any() else np.nan,
            }
        )
    ev_df = pd.DataFrame(rows)

    ne_denom = non_event & (known_mask if support_scope == "native" else np.ones(n_total, dtype=bool))
    ne_alarms = np.asarray(final_alarm, dtype=bool) & non_event
    ne_days_eligible = float(non_event.sum() * win_sec / 86400.0)
    ne_days_supported = float(ne_denom.sum() * win_sec / 86400.0)
    ne_episodes = int(p.episode_starts(w, ne_alarms).sum())
    ne_ep_durs = _episode_lengths_minutes(w, ne_alarms, win_sec)
    all_ep_durs = _episode_lengths_minutes(w, final_alarm, win_sec)
    daily = _daily_concentration(w, ne_alarms, ne_denom)
    missed = ev_df.loc[ev_df["detected"] == False, "event_id"].tolist()

    obs_events = int(ev_df["event_windows_eligible"].gt(0).sum())
    det_events = int(ev_df["detected"].eq(True).sum())

    summary = {
        "scope": "retrospective_exploratory_previously_inspected_benchmark",
        "model": model,
        "threshold_mode": threshold_mode,
        "support_scope": support_scope,
        "reported_events": len(events),
        "observable_events": obs_events,
        "detected_events": det_events,
        "event_recall": float(det_events / obs_events) if obs_events else np.nan,
        "missed_events_count": len(missed),
        "missed_events": ",".join(missed) if missed else "none",
        "macro_event_coverage_eligible": float(ev_df["event_coverage_eligible"].mean()),
        "macro_event_coverage_supported": float(ev_df["event_coverage_supported"].mean()),
        "micro_event_coverage_eligible": float(tot_ev_hits / tot_ev_eligible) if tot_ev_eligible else np.nan,
        "micro_event_coverage_supported": float(tot_ev_hits / tot_ev_supported) if tot_ev_supported else np.nan,
        "median_detection_delay_minutes": (
            float(ev_df["detection_delay_minutes"].median())
            if ev_df["detection_delay_minutes"].notna().any()
            else np.nan
        ),
        "non_event_alarm_episodes": ne_episodes,
        "non_event_observed_days_eligible": ne_days_eligible,
        "non_event_observed_days_supported": ne_days_supported,
        "non_event_alarm_episodes_per_observed_day": (
            float(ne_episodes / ne_days_eligible) if ne_days_eligible > 0 else np.nan
        ),
        "non_event_alarm_episodes_per_supported_day": (
            float(ne_episodes / ne_days_supported) if ne_days_supported > 0 else np.nan
        ),
        "alarm_duration_minutes": float(np.asarray(final_alarm, dtype=bool).sum() * win_sec / 60.0),
        "non_event_alarm_duration_minutes": float(ne_alarms.sum() * win_sec / 60.0),
        "mean_all_alarm_episode_duration_minutes": float(np.mean(all_ep_durs)) if all_ep_durs else 0.0,
        "mean_non_event_alarm_episode_duration_minutes": float(np.mean(ne_ep_durs)) if ne_ep_durs else 0.0,
        "review_windows_eligible": n_total,
        "review_windows_supported": n_known,
        "unknown_windows": n_unknown,
        "unknown_coverage_share": float(n_unknown / n_total) if n_total else np.nan,
        "threshold_fallback_windows": int((fb_mask & known_mask).sum()),
        "threshold_fallback_share": float((fb_mask & known_mask).sum() / n_known) if n_known else np.nan,
        **daily,
    }
    return summary, ev_df


def compute_component_diagnostics(
    comp_df: pd.DataFrame,
    z_if: np.ndarray,
    z_lof: np.ndarray,
    z_r2: np.ndarray,
    split_label: str,
) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Compute pairwise component correlations and effective contribution to M06 fused score."""
    corr_rows = []
    cols = ["IF", "LOF", "R0", "R2"]
    for i, a in enumerate(cols):
        for b in cols[i + 1 :]:
            valid = comp_df[[a, b]].dropna()
            corr_rows.append(
                {
                    "split": split_label,
                    "component_a": a,
                    "component_b": b,
                    "n_pairs": int(len(valid)),
                    "pearson_r": float(valid[a].corr(valid[b], method="pearson")) if len(valid) > 2 else np.nan,
                    "spearman_rho": float(valid[a].corr(valid[b], method="spearman")) if len(valid) > 2 else np.nan,
                }
            )

    m06 = (z_if + z_lof + z_r2) / 3.0
    valid = np.isfinite(m06)
    m06_v = m06[valid]
    var_m06 = float(np.var(m06_v, ddof=1)) if valid.sum() > 1 else np.nan
    contrib_rows = []
    for name, z in [("z_IF", z_if), ("z_LOF", z_lof), ("z_R2", z_r2)]:
        zv = z[valid]
        cov = float(np.cov(zv, m06_v, ddof=1)[0, 1]) if valid.sum() > 1 else np.nan
        var_share = float(cov / (3.0 * var_m06)) if np.isfinite(var_m06) and var_m06 > 0 else np.nan
        contrib_rows.append(
            {
                "split": split_label,
                "component": name,
                "n_valid": int(valid.sum()),
                "std": float(np.std(zv, ddof=1)) if valid.sum() > 1 else np.nan,
                "corr_with_M06": float(np.corrcoef(zv, m06_v)[0, 1]) if valid.sum() > 1 else np.nan,
                "variance_contribution_share": var_share,
            }
        )
    return pd.DataFrame(corr_rows), pd.DataFrame(contrib_rows)


def compute_alarm_overlap(
    alarm_dict: dict[str, np.ndarray],
    split_label: str,
    threshold_mode: str,
    support_scope: str,
) -> pd.DataFrame:
    """Compute pairwise Jaccard and overlap counts across candidate model alarm vectors."""
    names = list(alarm_dict.keys())
    rows = []
    for i, a in enumerate(names):
        va = alarm_dict[a]
        for b in names[i + 1 :]:
            vb = alarm_dict[b]
            inter = int((va & vb).sum())
            union = int((va | vb).sum())
            rows.append(
                {
                    "split": split_label,
                    "threshold_mode": threshold_mode,
                    "support_scope": support_scope,
                    "model_a": a,
                    "model_b": b,
                    "alarms_a": int(va.sum()),
                    "alarms_b": int(vb.sum()),
                    "intersection": inter,
                    "union": union,
                    "jaccard": float(inter / union) if union > 0 else 0.0,
                }
            )
    return pd.DataFrame(rows)


def _fit_and_score_split(
    fit_w: pd.DataFrame,
    cal_w: pd.DataFrame,
    eval_w: pd.DataFrame,
    pairs: pd.DataFrame,
    c: dict[str, Any],
) -> dict[str, Any]:
    """Fit all detectors and recovery references on fit_w, normalize/calibrate on cal_w, score eval_w."""
    t0 = time.perf_counter()
    tracemalloc.start()
    proc = psutil.Process()
    rss_start = proc.memory_info().rss

    shared = p.shared_training(fit_w, int(c["training_cap"]))
    pairs_fit = pairs.loc[pairs["window_start"].isin(fit_w["window_start"])]
    pairs_cal = pairs.loc[pairs["window_start"].isin(cal_w["window_start"])]
    pairs_eval = pairs.loc[pairs["window_start"].isin(eval_w["window_start"])]

    # 1. Recovery references (fit ONLY on fit_w)
    t_rec = time.perf_counter()
    tables = fit_recovery_tables(pairs_fit, int(c["minimum_pairs"]))
    rec_cal = {m: recovery_window_scores(pairs_cal, cal_w, tables, m) for m in RECOVERY_MODELS}
    rec_eval = {m: recovery_window_scores(pairs_eval, eval_w, tables, m) for m in RECOVERY_MODELS}
    rec_seconds = time.perf_counter() - t_rec

    # 2. Pair-level recovery isolation metrics (common support across all 4 recovery models)
    pair_preds = {m: predict_recovery(pairs_eval, tables, m) for m in RECOVERY_MODELS}
    common_pair_mask = np.logical_and.reduce([np.isfinite(z) for z, _ in pair_preds.values()])
    actual_rates = pairs_eval["rate"].to_numpy()
    pair_metrics = []
    pair_state_metrics = []
    for m in RECOVERY_MODELS:
        z, lvl = pair_preds[m]
        native_m = np.isfinite(z)
        for sup_label, mask in [("common", common_pair_mask), ("native", native_m)]:
            pair_metrics.append(
                {
                    "recovery_model": m,
                    "support_scope": sup_label,
                    **p15.error_metrics(actual_rates[mask], z[mask]),
                    "support_share": float(native_m.mean()),
                    "exact_share": float((lvl == m).mean()),
                    "fallback_share": float((native_m & (lvl != m)).mean()),
                    "unknown_share": float((~native_m).mean()),
                }
            )
            for st in sorted(pairs_eval["state"].unique()):
                sm = mask & pairs_eval["state"].eq(st).to_numpy()
                pair_state_metrics.append(
                    {
                        "recovery_model": m,
                        "support_scope": sup_label,
                        "state": st,
                        **p15.error_metrics(actual_rates[sm], z[sm]),
                    }
                )

    # 3. IF & LOF (fit ONLY on shared training subset)
    t_if = time.perf_counter()
    if_pipe = Pipeline(
        [
            ("imputer", SimpleImputer(strategy="median")),
            ("scaler", RobustScaler()),
            (
                "estimator",
                IsolationForest(
                    n_estimators=int(c["if_estimators"]),
                    max_samples="auto",
                    random_state=int(c["if_seed"]),
                    n_jobs=1,
                ),
            ),
        ]
    )
    if_pipe.fit(shared[p.FEATURES])
    if_cal = p.model_scores(if_pipe, cal_w, int(c["score_batch_size"]))
    if_eval = p.model_scores(if_pipe, eval_w, int(c["score_batch_size"]))
    if_seconds = time.perf_counter() - t_if

    t_lof = time.perf_counter()
    lof_pipe = Pipeline(
        [
            ("imputer", SimpleImputer(strategy="median")),
            ("scaler", RobustScaler()),
            (
                "estimator",
                LocalOutlierFactor(
                    n_neighbors=int(c["lof_neighbors"]),
                    novelty=True,
                    contamination="auto",
                    n_jobs=1,
                ),
            ),
        ]
    )
    lof_pipe.fit(shared[p.FEATURES])
    lof_cal = p.model_scores(lof_pipe, cal_w, int(c["score_batch_size"]))
    lof_eval = p.model_scores(lof_pipe, eval_w, int(c["score_batch_size"]))
    lof_seconds = time.perf_counter() - t_lof

    # 4. Normalization strictly on calibration finite scores
    r0_cal = rec_cal["R0_state"]["score"].to_numpy()
    r0_eval = rec_eval["R0_state"]["score"].to_numpy()
    r2_cal = rec_cal["R2_phase"]["score"].to_numpy()
    r2_eval = rec_eval["R2_phase"]["score"].to_numpy()

    norm_if = normalization_finite(if_cal)
    norm_lof = normalization_finite(lof_cal)
    norm_r2 = normalization_finite(r2_cal)

    z_if_cal = p13.transform(if_cal, norm_if)
    z_lof_cal = p13.transform(lof_cal, norm_lof)
    z_r2_cal = p13.transform(r2_cal, norm_r2)

    z_if_eval = p13.transform(if_eval, norm_if)
    z_lof_eval = p13.transform(lof_eval, norm_lof)
    z_r2_eval = p13.transform(r2_eval, norm_r2)

    w_a, w_b, w_c = [float(x) for x in c["fusion_weights"]]
    m04_cal = (w_a * z_if_cal + w_c * z_r2_cal) / (w_a + w_c)
    m05_cal = (w_b * z_lof_cal + w_c * z_r2_cal) / (w_b + w_c)
    m06_cal = (w_a * z_if_cal + w_b * z_lof_cal + w_c * z_r2_cal) / (w_a + w_b + w_c)

    m04_eval = (w_a * z_if_eval + w_c * z_r2_eval) / (w_a + w_c)
    m05_eval = (w_b * z_lof_eval + w_c * z_r2_eval) / (w_b + w_c)
    m06_eval = (w_a * z_if_eval + w_b * z_lof_eval + w_c * z_r2_eval) / (w_a + w_b + w_c)

    base_scores_cal = {
        "M00_R0_residual": r0_cal,
        "M01_R2_residual": r2_cal,
        "M02_IF": if_cal,
        "M03_LOF": lof_cal,
        "M04_IF_R2": m04_cal,
        "M05_LOF_R2": m05_cal,
        "M06_IF_LOF_R2": m06_cal,
        "M07_M06_k3": m06_cal,
    }
    base_scores_eval = {
        "M00_R0_residual": r0_eval,
        "M01_R2_residual": r2_eval,
        "M02_IF": if_eval,
        "M03_LOF": lof_eval,
        "M04_IF_R2": m04_eval,
        "M05_LOF_R2": m05_eval,
        "M06_IF_LOF_R2": m06_eval,
        "M07_M06_k3": m06_eval,
    }
    # Persistence controls share identical score/threshold as base models; only k=3 differs.
    control_map = {
        "M00_R0_residual_k3": "M00_R0_residual",
        "M01_R2_residual_k3": "M01_R2_residual",
        "M02_IF_k3": "M02_IF",
        "M03_LOF_k3": "M03_LOF",
        "M04_IF_R2_k3": "M04_IF_R2",
        "M05_LOF_R2_k3": "M05_LOF_R2",
    }

    cal_states = cal_w["window_state"].to_numpy()
    eval_states = eval_w["window_state"].to_numpy()
    thresholds = {
        m: fit_thresholds(
            base_scores_cal[m],
            cal_states,
            float(c["threshold_quantile"]),
            int(c["min_state_calibration_windows"]),
        )
        for m in CANDIDATE_MODELS
    }

    # Common support mask across all candidates on eval_w
    common_eval_mask = np.logical_and.reduce(
        [np.isfinite(base_scores_eval[m]) for m in CANDIDATE_MODELS]
    )

    _, peak_tracemalloc_bytes = tracemalloc.get_traced_memory()
    tracemalloc.stop()
    rss_end = proc.memory_info().rss

    comp_df_cal = pd.DataFrame({"IF": if_cal, "LOF": lof_cal, "R0": r0_cal, "R2": r2_cal})
    comp_df_eval = pd.DataFrame({"IF": if_eval, "LOF": lof_eval, "R0": r0_eval, "R2": r2_eval})

    return {
        "shared": shared,
        "tables": tables,
        "pair_metrics": pair_metrics,
        "pair_state_metrics": pair_state_metrics,
        "base_scores_cal": base_scores_cal,
        "base_scores_eval": base_scores_eval,
        "control_map": control_map,
        "thresholds": thresholds,
        "common_eval_mask": common_eval_mask,
        "comp_df_cal": comp_df_cal,
        "comp_df_eval": comp_df_eval,
        "z_cal": (z_if_cal, z_lof_cal, z_r2_cal),
        "z_eval": (z_if_eval, z_lof_eval, z_r2_eval),
        "rec_eval_r2": rec_eval["R2_phase"],
        "normalization": {
            "IF": {"median": norm_if[0], "scale": norm_if[1]},
            "LOF": {"median": norm_lof[0], "scale": norm_lof[1]},
            "R2": {"median": norm_r2[0], "scale": norm_r2[1]},
        },
        "runtime": {
            "total_seconds": time.perf_counter() - t0,
            "recovery_seconds": rec_seconds,
            "IF_seconds": if_seconds,
            "LOF_seconds": lof_seconds,
            "peak_tracemalloc_mib": peak_tracemalloc_bytes / (1024.0 * 1024.0),
            "rss_start_mib": rss_start / (1024.0 * 1024.0),
            "rss_end_mib": rss_end / (1024.0 * 1024.0),
        },
        "eval_states": eval_states,
    }


def _evaluate_model_grid(
    eval_w: pd.DataFrame,
    fit_res: dict[str, Any],
    c: dict[str, Any],
    events: list[dict[str, Any]] | None,
    split_label: str,
) -> dict[str, Any]:
    """Evaluate all models and persistence controls across threshold modes and support scopes."""
    k_pers = int(c["persistence_k"])
    eval_states = fit_res["eval_states"]
    common_mask = fit_res["common_eval_mask"]

    dev_rows = []
    retro_rows = []
    retro_event_rows = []
    overlap_frames = []
    threshold_rows = []
    trace_frames = []

    for m_base in CANDIDATE_MODELS:
        th_spec = fit_res["thresholds"][m_base]
        threshold_rows.append(
            {
                "split": split_label,
                "model": m_base,
                "global_threshold": th_spec["global_threshold"],
                "global_supported_cal": th_spec["global_supported_cal"],
                **{f"th_{st}": th_spec["state_thresholds"][st] for st in STATES},
                **{f"cal_n_{st}": th_spec["state_supported_cal"][st] for st in STATES},
                **{f"fallback_{st}": th_spec["state_fallback"][st] for st in STATES},
            }
        )

    for th_mode in c["threshold_modes"]:
        # Compute native alarms for every model + persistence control
        native_alarms: dict[str, np.ndarray] = {}
        native_raw: dict[str, np.ndarray] = {}
        native_known: dict[str, np.ndarray] = {}
        native_fb: dict[str, np.ndarray] = {}
        native_scores: dict[str, np.ndarray] = {}

        for m in ALL_MODELS:
            src_m = fit_res["control_map"].get(m, m)
            k = k_pers if (m == "M07_M06_k3" or m.endswith("_k3")) else 1
            scores = fit_res["base_scores_eval"][src_m]
            raw_a, known_m, th_arr, fb_arr = apply_threshold(
                scores, eval_states, fit_res["thresholds"][src_m], th_mode
            )
            final_a = persistence_with_unknown(eval_w, raw_a, known_m, k)
            native_scores[m] = scores
            native_raw[m] = raw_a
            native_known[m] = known_m
            native_fb[m] = fb_arr
            native_alarms[m] = final_a

            if m in CANDIDATE_MODELS:
                trace_frames.append(
                    eval_w[["window_start", "window_end", "continuity_id", "window_state"]].assign(
                        split=split_label,
                        threshold_mode=th_mode,
                        model=m,
                        score=scores,
                        threshold=th_arr,
                        known=known_m,
                        raw_alarm=raw_a,
                        alarm=final_a,
                        threshold_fallback=fb_arr,
                    )
                )

        # Verify M06 == M07 invariant on score and raw_alarm
        assert np.array_equal(
            native_scores["M06_IF_LOF_R2"], native_scores["M07_M06_k3"], equal_nan=True
        )
        assert np.array_equal(native_raw["M06_IF_LOF_R2"], native_raw["M07_M06_k3"])

        # Common-support alarms (restrict evaluation window set to common_mask)
        eval_w_common = eval_w.loc[common_mask].reset_index(drop=True)
        # Recompute continuity_id break if common_mask dropped a window
        eval_w_common["continuity_id"] = (
            eval_w_common["continuity_id"].ne(eval_w_common["continuity_id"].shift())
            | eval_w_common["window_end"].diff().dt.total_seconds().ne(c["window_seconds"])
        ).cumsum()

        common_alarms: dict[str, np.ndarray] = {}
        for m in ALL_MODELS:
            src_m = fit_res["control_map"].get(m, m)
            k = k_pers if (m == "M07_M06_k3" or m.endswith("_k3")) else 1
            c_scores = native_scores[m][common_mask]
            c_raw = native_raw[m][common_mask]
            c_known = np.ones(len(eval_w_common), dtype=bool)
            c_fb = native_fb[m][common_mask]
            c_final = persistence_with_unknown(eval_w_common, c_raw, c_known, k)
            common_alarms[m] = c_final

            # Native evaluation
            if events is None:
                dev_rows.append(
                    evaluate_development_window_set(
                        eval_w,
                        native_scores[m],
                        native_raw[m],
                        native_alarms[m],
                        native_known[m],
                        native_fb[m],
                        c,
                        m,
                        th_mode,
                        "native",
                        split_label,
                    )
                )
                dev_rows.append(
                    evaluate_development_window_set(
                        eval_w_common,
                        c_scores,
                        c_raw,
                        c_final,
                        c_known,
                        c_fb,
                        c,
                        m,
                        th_mode,
                        "common",
                        split_label,
                    )
                )
            else:
                s_nat, e_nat = evaluate_retrospective_events(
                    eval_w,
                    native_scores[m],
                    native_raw[m],
                    native_alarms[m],
                    native_known[m],
                    native_fb[m],
                    events,
                    c,
                    m,
                    th_mode,
                    "native",
                )
                s_com, e_com = evaluate_retrospective_events(
                    eval_w_common,
                    c_scores,
                    c_raw,
                    c_final,
                    c_known,
                    c_fb,
                    events,
                    c,
                    m,
                    th_mode,
                    "common",
                )
                retro_rows.extend([s_nat, s_com])
                retro_event_rows.extend([e_nat, e_com])

        overlap_frames.append(
            compute_alarm_overlap(
                {m: native_alarms[m] for m in CANDIDATE_MODELS},
                split_label,
                th_mode,
                "native",
            )
        )
        overlap_frames.append(
            compute_alarm_overlap(
                {m: common_alarms[m] for m in CANDIDATE_MODELS},
                split_label,
                th_mode,
                "common",
            )
        )

    return {
        "dev_rows": dev_rows,
        "retro_rows": retro_rows,
        "retro_event_rows": retro_event_rows,
        "overlap_df": pd.concat(overlap_frames, ignore_index=True),
        "threshold_df": pd.DataFrame(threshold_rows),
        "trace_df": pd.concat(trace_frames, ignore_index=True),
    }


def run_dev(
    raw_path: Path,
    out: Path,
    config_path: Path = ROOT / "configs/phase1_6_dev.yaml",
    events_path: Path = ROOT / "configs/failure-events.yaml",
) -> pd.DataFrame:
    """Execute Phase 1.6 development-only validation on Fold A and Fold B."""
    raw_path, out = Path(raw_path), Path(out)
    if not raw_path.is_file():
        raise FileNotFoundError(raw_path)
    if out.exists() and any(out.iterdir()):
        raise FileExistsError(f"Use empty/new output directory: {out}")

    c = p.read_yaml(config_path)
    events = p.load_events(events_path)
    first_event = events[0]["start"]

    # Exclude raw timestamps >= 2020-04-18 00:00:00 BEFORE feature engineering.
    raw = pd.read_csv(raw_path, usecols=["timestamp"] + p.ANALOG + p.DIGITAL)
    ts = pd.to_datetime(raw["timestamp"])
    raw = raw.loc[ts < first_event].copy()
    del ts

    f = p.prepare_raw(raw, int(c["max_gap_seconds"]))
    del raw
    w, audit = build_windows_with_state(f, c)
    dev = w.loc[w["window_end"] < first_event].reset_index(drop=True)
    pairs = p15.make_pairs(f, c)
    pairs = pairs.loc[pairs["window_start"].isin(dev["window_start"])].reset_index(drop=True)
    del f, w

    n_dev = len(dev)
    out.mkdir(parents=True, exist_ok=True)

    fold_splits = []
    rec_metrics_all = []
    rec_state_all = []
    dev_summary_all = []
    corr_all = []
    contrib_all = []
    overlap_all = []
    thresh_all = []
    runtimes = {}
    norms = {}

    for fold_spec in c["folds"]:
        fname = fold_spec["name"]
        f_end = int(round(n_dev * float(fold_spec["fit_fraction"])))
        c_end = int(round(n_dev * (float(fold_spec["fit_fraction"]) + float(fold_spec["cal_fraction"]))))
        v_end = int(round(n_dev * (float(fold_spec["fit_fraction"]) + float(fold_spec["cal_fraction"]) + float(fold_spec["val_fraction"]))))
        fit_w = dev.iloc[:f_end].copy()
        cal_w = dev.iloc[f_end:c_end].copy()
        val_w = dev.iloc[c_end:v_end].copy()
        assert fit_w["window_end"].max() <= cal_w["window_start"].min()
        assert cal_w["window_end"].max() <= val_w["window_start"].min()

        fold_splits.append(
            {
                "fold": fname,
                "fit_windows": len(fit_w),
                "cal_windows": len(cal_w),
                "val_windows": len(val_w),
                "fit_start": str(fit_w["window_start"].min()),
                "fit_end": str(fit_w["window_end"].max()),
                "cal_start": str(cal_w["window_start"].min()),
                "cal_end": str(cal_w["window_end"].max()),
                "val_start": str(val_w["window_start"].min()),
                "val_end": str(val_w["window_end"].max()),
            }
        )

        fit_res = _fit_and_score_split(fit_w, cal_w, val_w, pairs, c)
        runtimes[fname] = fit_res["runtime"]
        norms[fname] = fit_res["normalization"]

        for r in fit_res["pair_metrics"]:
            rec_metrics_all.append({"fold": fname, **r})
        for r in fit_res["pair_state_metrics"]:
            rec_state_all.append({"fold": fname, **r})

        c_cal, k_cal = compute_component_diagnostics(
            fit_res["comp_df_cal"], *fit_res["z_cal"], f"{fname}_cal"
        )
        c_val, k_val = compute_component_diagnostics(
            fit_res["comp_df_eval"], *fit_res["z_eval"], f"{fname}_val"
        )
        corr_all.extend([c_cal, c_val])
        contrib_all.extend([k_cal, k_val])

        grid = _evaluate_model_grid(val_w, fit_res, c, events=None, split_label=fname)
        dev_summary_all.extend(grid["dev_rows"])
        overlap_all.append(grid["overlap_df"])
        thresh_all.append(grid["threshold_df"])

    pd.DataFrame(fold_splits).to_csv(out / "fold-splits.csv", index=False)
    pd.DataFrame(rec_metrics_all).to_csv(out / "recovery-isolation-metrics.csv", index=False)
    pd.DataFrame(rec_state_all).to_csv(out / "recovery-isolation-state-metrics.csv", index=False)
    dev_df = pd.DataFrame(dev_summary_all)
    dev_df.to_csv(out / "development-model-comparison.csv", index=False)
    pd.concat(corr_all, ignore_index=True).to_csv(out / "component-correlation.csv", index=False)
    pd.concat(contrib_all, ignore_index=True).to_csv(out / "effective-score-contribution.csv", index=False)
    pd.concat(overlap_all, ignore_index=True).to_csv(out / "alarm-overlap.csv", index=False)
    pd.concat(thresh_all, ignore_index=True).to_csv(out / "thresholds.csv", index=False)

    protocol = {
        "status": "completed",
        "scope": "development_only",
        "disclaimer": "Strictly pre-2020-04-18 development data. Alarms are NOT verified false positives.",
        "raw_sha256": p.sha256(raw_path),
        "cutoff_exclusive": str(first_event),
        "development_windows": n_dev,
        "audit_before_cutoff": audit,
        "config": c,
        "normalization": norms,
        "runtimes": runtimes,
        "versions": {
            "python": platform.python_version(),
            "pandas": pd.__version__,
            "numpy": np.__version__,
            "sklearn": sklearn.__version__,
        },
        "benchmark_scored": False,
    }
    (out / "protocol.json").write_text(json.dumps(protocol, indent=2), encoding="utf-8")
    return dev_df


def run_retrospective(
    raw_path: Path,
    out: Path,
    config_path: Path = ROOT / "configs/phase1_6_retrospective.yaml",
    events_path: Path = ROOT / "configs/failure-events.yaml",
) -> pd.DataFrame:
    """Execute predeclared single-shot retrospective exploratory evaluation on 4 events for RM3."""
    raw_path, out = Path(raw_path), Path(out)
    if not raw_path.is_file():
        raise FileNotFoundError(raw_path)
    if out.exists() and any(out.iterdir()):
        raise FileExistsError(f"Use empty/new output directory: {out}")

    c = p.read_yaml(config_path)
    events = p.load_events(events_path)
    raw = pd.read_csv(raw_path, usecols=["timestamp"] + p.ANALOG + p.DIGITAL)
    f = p.prepare_raw(raw, int(c["max_gap_seconds"]))
    del raw

    w, audit = build_windows_with_state(f, c)
    tr, cal, rev = p.chronological_split(w, events[0]["start"], c)
    pairs = p15.make_pairs(f, c)
    del f

    out.mkdir(parents=True, exist_ok=True)
    fit_res = _fit_and_score_split(tr, cal, rev, pairs, c)

    c_cal, k_cal = compute_component_diagnostics(
        fit_res["comp_df_cal"], *fit_res["z_cal"], "retro_cal"
    )
    c_rev, k_rev = compute_component_diagnostics(
        fit_res["comp_df_eval"], *fit_res["z_eval"], "retro_review"
    )
    grid = _evaluate_model_grid(rev, fit_res, c, events=events, split_label="retro_review")

    pd.DataFrame(fit_res["pair_metrics"]).to_csv(out / "recovery-isolation-metrics.csv", index=False)
    pd.DataFrame(fit_res["pair_state_metrics"]).to_csv(out / "recovery-isolation-state-metrics.csv", index=False)
    retro_df = pd.DataFrame(grid["retro_rows"])
    retro_df.to_csv(out / "retrospective-model-comparison.csv", index=False)
    pd.concat(grid["retro_event_rows"], ignore_index=True).to_csv(
        out / "retrospective-event-results.csv", index=False
    )
    pd.concat([c_cal, c_rev], ignore_index=True).to_csv(out / "component-correlation.csv", index=False)
    pd.concat([k_cal, k_rev], ignore_index=True).to_csv(out / "effective-score-contribution.csv", index=False)
    grid["overlap_df"].to_csv(out / "alarm-overlap.csv", index=False)
    grid["threshold_df"].to_csv(out / "thresholds.csv", index=False)
    grid["trace_df"].to_csv(out / "window-scores.csv", index=False)

    protocol = {
        "status": "completed",
        "scope": "retrospective_exploratory",
        "disclaimer": (
            "Predeclared single-shot retrospective exploratory benchmark on previously inspected "
            "4-event MetroPT-3 dataset. NOT an untouched test set and NOT post-hoc model selection."
        ),
        "raw_sha256": p.sha256(raw_path),
        "config": c,
        "events": [{"id": e["id"], "start": str(e["start"]), "end": str(e["end"])} for e in events],
        "window_audit": audit,
        "split": {
            n: {
                "rows": len(x),
                "first_start": str(x["window_start"].min()),
                "last_end": str(x["window_end"].max()),
            }
            for n, x in [("train", tr), ("shared", fit_res["shared"]), ("calibration", cal), ("review", rev)]
        },
        "normalization": fit_res["normalization"],
        "runtime": fit_res["runtime"],
        "versions": {
            "python": platform.python_version(),
            "pandas": pd.__version__,
            "numpy": np.__version__,
            "sklearn": sklearn.__version__,
        },
    }
    (out / "protocol.json").write_text(json.dumps(protocol, indent=2), encoding="utf-8")
    return retro_df


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--mode", choices=["dev", "retrospective", "both"], default="both")
    ap.add_argument("--raw", type=Path, default=ROOT / "data/raw/MetroPT3(AirCompressor).csv")
    ap.add_argument("--dev-out", type=Path, default=ROOT / "outputs/phase1_6/dev_run_001")
    ap.add_argument("--retro-out", type=Path, default=ROOT / "outputs/phase1_6/retrospective_exploratory_001")
    args = ap.parse_args()
    if args.mode in ("dev", "both"):
        df = run_dev(args.raw, args.dev_out)
        print("=== Phase 1.6 Development-Only Validation ===")
        print(df[df["support_scope"] == "native"].to_string(index=False))
    if args.mode in ("retrospective", "both"):
        rdf = run_retrospective(args.raw, args.retro_out)
        print("=== Phase 1.6 Retrospective Exploratory Benchmark ===")
        print(rdf[rdf["support_scope"] == "native"].to_string(index=False))


if __name__ == "__main__":
    main()
