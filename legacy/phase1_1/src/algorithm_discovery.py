"""Phase 1.1 exploratory analysis for MetroPT-3.

This module produces audit artifacts and development-only baselines. It does not
implement the proposed STRL method. Reported failure intervals are used only to
label the audit and held-out review windows. Model thresholds are calibrated on
normal windows before the first reported failure.
"""

from __future__ import annotations

import json
import os
import time
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
os.environ.setdefault("MPLCONFIGDIR", str(PROJECT_ROOT / ".matplotlib"))

import matplotlib

matplotlib.use("Agg")

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest
from sklearn.impute import SimpleImputer
from sklearn.neighbors import LocalOutlierFactor
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import RobustScaler


RAW_CSV = PROJECT_ROOT / "data" / "raw" / "MetroPT3(AirCompressor).csv"
FIG_ROOT = PROJECT_ROOT / "outputs" / "figures"
METRIC_ROOT = PROJECT_ROOT / "outputs" / "metrics"

ANALOG_COLUMNS = [
    "TP2",
    "TP3",
    "H1",
    "DV_pressure",
    "Reservoirs",
    "Oil_temperature",
    "Motor_current",
]
DIGITAL_COLUMNS = [
    "COMP",
    "DV_eletric",
    "Towers",
    "MPG",
    "LPS",
    "Pressure_switch",
    "Oil_level",
    "Caudal_impulses",
]
RELATION_COLUMNS = [
    "Motor_current",
    "COMP",
    "MPG",
    "TP2",
    "TP3",
    "Reservoirs",
    "DV_pressure",
    "Oil_temperature",
]

FAILURE_EVENTS = [
    {
        "event_id": "event_1",
        "start": "2020-04-18 00:00:00",
        "end": "2020-04-18 23:59:00",
        "description": "Air leak",
    },
    {
        "event_id": "event_2",
        "start": "2020-05-29 23:30:00",
        "end": "2020-05-30 06:00:00",
        "description": "Air leak",
    },
    {
        "event_id": "event_3",
        "start": "2020-06-05 10:00:00",
        "end": "2020-06-07 14:30:00",
        "description": "Air leak",
    },
    {
        "event_id": "event_4",
        "start": "2020-07-15 14:30:00",
        "end": "2020-07-15 19:00:00",
        "description": "Air leak",
    },
]


def ensure_output_dirs() -> None:
    for path in (
        FIG_ROOT / "operating-state",
        FIG_ROOT / "pressure-recovery",
        FIG_ROOT / "sensor-relationships",
        METRIC_ROOT,
    ):
        path.mkdir(parents=True, exist_ok=True)


def load_data() -> pd.DataFrame:
    frame = pd.read_csv(RAW_CSV, parse_dates=["timestamp"])
    frame = frame.rename(columns={"Unnamed: 0": "index"})
    frame = frame.sort_values("timestamp").reset_index(drop=True)
    frame["gap_seconds"] = frame["timestamp"].diff().dt.total_seconds()
    frame["valid_gap"] = frame["gap_seconds"].between(0.1, 60, inclusive="both")
    frame["operating_state"] = classify_operating_state(frame["Motor_current"])
    state_break = frame["operating_state"].ne(frame["operating_state"].shift())
    state_break = state_break | ~frame["valid_gap"].fillna(False)
    frame["state_run_id"] = state_break.cumsum()
    frame["next_gap_seconds"] = frame["timestamp"].shift(-1).sub(
        frame["timestamp"]
    ).dt.total_seconds()
    frame["duration_seconds"] = frame["next_gap_seconds"].where(
        frame["next_gap_seconds"].between(0.1, 60, inclusive="both"), 0
    )
    frame["reservoir_rate_bar_per_min"] = (
        frame["Reservoirs"].diff() / frame["gap_seconds"] * 60
    ).where(frame["valid_gap"])
    frame["event_id"] = label_reported_events(frame["timestamp"])
    return frame


def classify_operating_state(current: pd.Series) -> pd.Series:
    # Thresholds follow the UCI description: approximately 0 A off, 4 A
    # offloaded, 7 A loaded, and 9 A starting.
    return pd.cut(
        current,
        bins=[-np.inf, 1.0, 5.5, 8.5, np.inf],
        labels=["off", "offloaded", "loaded", "starting"],
        right=False,
    ).astype("string")


def label_reported_events(timestamp: pd.Series) -> pd.Series:
    labels = pd.Series(pd.NA, index=timestamp.index, dtype="string")
    for event in FAILURE_EVENTS:
        start = pd.Timestamp(event["start"])
        end = pd.Timestamp(event["end"])
        labels.loc[timestamp.between(start, end)] = event["event_id"]
    return labels


def write_json(payload: dict, path: Path) -> None:
    path.write_text(json.dumps(payload, indent=2, default=str), encoding="utf-8")


def operating_state_analysis(frame: pd.DataFrame) -> None:
    runs = (
        frame.groupby("state_run_id", sort=False)
        .agg(
            operating_state=("operating_state", "first"),
            start=("timestamp", "first"),
            end=("timestamp", "last"),
            rows=("timestamp", "size"),
            duration_seconds=("duration_seconds", "sum"),
        )
        .reset_index(drop=True)
    )
    runs["duration_minutes"] = runs["duration_seconds"] / 60
    runs.to_csv(METRIC_ROOT / "operating-state-runs.csv", index=False)

    summary = (
        runs.groupby("operating_state")
        .agg(
            run_count=("operating_state", "size"),
            rows=("rows", "sum"),
            total_duration_hours=("duration_seconds", lambda values: values.sum() / 3600),
            median_duration_minutes=("duration_minutes", "median"),
            p10_duration_minutes=("duration_minutes", lambda values: values.quantile(0.10)),
            p90_duration_minutes=("duration_minutes", lambda values: values.quantile(0.90)),
        )
        .reset_index()
    )
    summary["row_share"] = summary["rows"] / summary["rows"].sum()
    summary.to_csv(METRIC_ROOT / "operating-state-summary.csv", index=False)

    transitions = frame.copy()
    transitions["previous_state"] = transitions["operating_state"].shift()
    transitions = transitions[
        transitions["valid_gap"]
        & transitions["previous_state"].notna()
        & transitions["operating_state"].ne(transitions["previous_state"])
    ]
    transition_summary = (
        transitions.groupby(["previous_state", "operating_state"])
        .size()
        .rename("transition_count")
        .reset_index()
        .sort_values("transition_count", ascending=False)
    )
    transition_summary.to_csv(METRIC_ROOT / "state-transition-summary.csv", index=False)

    daily = transitions.assign(day=transitions["timestamp"].dt.date)
    daily = daily.groupby("day").size().rename("transition_count").reset_index()
    daily.to_csv(METRIC_ROOT / "state-transition-daily.csv", index=False)

    state_sensor = (
        frame.groupby("operating_state")[RELATION_COLUMNS]
        .agg(["mean", "std"])
        .round(6)
    )
    state_sensor.columns = ["_".join(column) for column in state_sensor.columns]
    state_sensor.reset_index().to_csv(
        METRIC_ROOT / "sensor-state-summary.csv", index=False
    )

    make_bar_plot(
        summary["operating_state"],
        summary["total_duration_hours"],
        "Operating state duration",
        "State",
        "Hours",
        FIG_ROOT / "operating-state" / "operating-state-duration.png",
    )
    make_bar_plot(
        transition_summary["previous_state"] + " → " + transition_summary["operating_state"],
        transition_summary["transition_count"],
        "Most frequent operating-state transitions",
        "Transition",
        "Count",
        FIG_ROOT / "operating-state" / "state-transition-frequency.png",
        rotate_labels=True,
    )


def pressure_recovery_analysis(frame: pd.DataFrame) -> None:
    by_state = (
        frame.groupby("operating_state")["reservoir_rate_bar_per_min"]
        .agg(
            valid_rate_count="count",
            median_rate="median",
            p10_rate=lambda values: values.quantile(0.10),
            p90_rate=lambda values: values.quantile(0.90),
            positive_rate_share=lambda values: (values > 0).mean(),
        )
        .reset_index()
    )
    by_state.to_csv(METRIC_ROOT / "pressure-recovery-summary.csv", index=False)

    loaded = frame[frame["operating_state"].eq("loaded")].copy()
    loaded = loaded[loaded["state_run_id"].notna()]
    run_summary = (
        loaded.groupby("state_run_id", sort=False)
        .agg(
            start=("timestamp", "first"),
            end=("timestamp", "last"),
            rows=("timestamp", "size"),
            pressure_start=("Reservoirs", "first"),
            pressure_end=("Reservoirs", "last"),
            median_rate=("reservoir_rate_bar_per_min", "median"),
            positive_rate_share=("reservoir_rate_bar_per_min", lambda values: (values > 0).mean()),
        )
        .reset_index()
    )
    run_summary["duration_minutes"] = (
        run_summary["end"] - run_summary["start"]
    ).dt.total_seconds() / 60
    run_summary["pressure_delta_bar"] = (
        run_summary["pressure_end"] - run_summary["pressure_start"]
    )
    run_summary["net_recovery_rate_bar_per_min"] = (
        run_summary["pressure_delta_bar"] / run_summary["duration_minutes"]
    ).replace([np.inf, -np.inf], np.nan)
    run_summary = run_summary[run_summary["rows"] >= 6]
    run_summary.to_csv(METRIC_ROOT / "pressure-recovery-runs.csv", index=False)

    make_box_plot(
        frame,
        "operating_state",
        "reservoir_rate_bar_per_min",
        "Reservoir pressure rate by operating state",
        "State",
        "bar per minute",
        FIG_ROOT / "pressure-recovery" / "pressure-recovery-by-state.png",
    )
    plot_event_replays(frame)


def relationship_analysis(frame: pd.DataFrame) -> None:
    sample = frame[RELATION_COLUMNS].dropna().iloc[::5]
    correlation = sample.corr(method="pearson").round(6)
    correlation.to_csv(METRIC_ROOT / "sensor-correlation.csv")

    fig, axis = plt.subplots(figsize=(9, 7))
    image = axis.imshow(correlation.values, vmin=-1, vmax=1, cmap="coolwarm")
    axis.set_xticks(range(len(correlation.columns)), correlation.columns, rotation=45, ha="right")
    axis.set_yticks(range(len(correlation.index)), correlation.index)
    axis.set_title("Pearson correlation of selected sensors")
    fig.colorbar(image, ax=axis, label="Correlation")
    fig.tight_layout()
    fig.savefig(FIG_ROOT / "sensor-relationships" / "sensor-correlation-heatmap.png", dpi=160)
    plt.close(fig)


def build_window_features(frame: pd.DataFrame) -> pd.DataFrame:
    indexed = frame.set_index("timestamp")
    aggregations = {column: ["mean", "std", "min", "max", "first", "last"] for column in ANALOG_COLUMNS}
    aggregations.update({column: ["mean"] for column in DIGITAL_COLUMNS})
    windows = indexed[ANALOG_COLUMNS + DIGITAL_COLUMNS].resample("1min").agg(aggregations)
    windows.columns = ["_".join(column) for column in windows.columns]
    for column in ANALOG_COLUMNS:
        windows[f"{column}_delta"] = windows[f"{column}_last"] - windows[f"{column}_first"]
    windows = windows.dropna(how="all").reset_index()
    windows["event_id"] = label_reported_events(windows["timestamp"])
    return windows


def score_model(model, train: pd.DataFrame, calibration: pd.DataFrame, windows: pd.DataFrame) -> tuple[pd.Series, float, float]:
    feature_columns = [column for column in windows.columns if column not in {"timestamp", "event_id"}]
    train_values = train[feature_columns]
    calibration_values = calibration[feature_columns]
    all_values = windows[feature_columns]
    model.fit(train_values)
    train_scores = -model.score_samples(train_values)
    calibration_scores = -model.score_samples(calibration_values)
    all_scores = -model.score_samples(all_values)
    threshold = float(np.quantile(calibration_scores, 0.995))
    return pd.Series(all_scores, index=windows.index), threshold, float(np.quantile(train_scores, 0.995))


def evaluate_scores(
    windows: pd.DataFrame,
    scores: pd.Series,
    threshold: float,
    model_name: str,
    evaluation_start: pd.Timestamp,
) -> tuple[dict, pd.DataFrame]:
    alarms = scores >= threshold
    event_rows = []
    for event in FAILURE_EVENTS:
        start = pd.Timestamp(event["start"])
        end = pd.Timestamp(event["end"])
        mask = windows["timestamp"].between(start, end)
        event_scores = scores.loc[mask]
        event_alarms = alarms.loc[mask]
        first_alarm = windows.loc[mask & alarms, "timestamp"].min()
        delay = np.nan if pd.isna(first_alarm) else (first_alarm - start).total_seconds() / 60
        event_rows.append(
            {
                "model": model_name,
                "event_id": event["event_id"],
                "event_windows": int(mask.sum()),
                "alarm_windows": int(event_alarms.sum()),
                "event_coverage": float(event_alarms.mean()) if mask.sum() else np.nan,
                "detected": bool(event_alarms.any()),
                "detection_delay_minutes": delay,
                "max_score": float(event_scores.max()) if len(event_scores) else np.nan,
            }
        )
    event_table = pd.DataFrame(event_rows)
    evaluation_window = windows["timestamp"] > evaluation_start
    non_event = windows["event_id"].isna() & evaluation_window
    alarm_series = alarms & non_event
    previous_alarm = alarm_series.shift(fill_value=False)
    gap = windows["timestamp"].diff().dt.total_seconds().fillna(60)
    episode_start = alarm_series & (~previous_alarm | gap.gt(120))
    episode_count = int(episode_start.sum())
    evaluation_timestamps = windows.loc[evaluation_window, "timestamp"]
    observed_days = (
        evaluation_timestamps.max() - evaluation_timestamps.min()
    ).total_seconds() / 86400
    summary = {
        "model": model_name,
        "threshold": threshold,
        "reported_events": len(FAILURE_EVENTS),
        "detected_events": int(event_table["detected"].sum()),
        "mean_event_coverage": float(event_table["event_coverage"].mean()),
        "median_detection_delay_minutes": float(event_table["detection_delay_minutes"].median()),
        "non_event_alarm_episodes": episode_count,
        "non_event_alarm_episodes_per_day": episode_count / observed_days,
        "evaluation_start": str(evaluation_start),
        "non_event_alarm_window_share": float(alarm_series.sum() / non_event.sum()),
        "interpretation_note": "Non-event alarms are not confirmed false positives because the remainder of MetroPT-3 is unlabeled.",
    }
    return summary, event_table


def baseline_experiment(windows: pd.DataFrame) -> None:
    first_event = pd.Timestamp(FAILURE_EVENTS[0]["start"])
    development = windows[windows["timestamp"] < first_event].copy()
    calibration_size = max(1, int(len(development) * 0.2))
    train = development.iloc[:-calibration_size]
    calibration = development.iloc[-calibration_size:]
    evaluation_start = calibration["timestamp"].max()
    feature_columns = [column for column in windows.columns if column not in {"timestamp", "event_id"}]

    def make_pipeline(estimator):
        return Pipeline(
            [
                ("imputer", SimpleImputer(strategy="median")),
                ("scaler", RobustScaler()),
                ("estimator", estimator),
            ]
        )

    train_if = train.sample(n=min(50000, len(train)), random_state=42)
    train_lof = train.sample(n=min(15000, len(train)), random_state=42)
    calibration = calibration[feature_columns]
    all_windows = windows.copy()
    records = []
    event_tables = []
    estimators = [
        (
            "isolation_forest",
            make_pipeline(
                IsolationForest(
                    n_estimators=100,
                    max_samples="auto",
                    random_state=42,
                    n_jobs=-1,
                )
            ),
            train_if,
        ),
        (
            "local_outlier_factor",
            make_pipeline(
                LocalOutlierFactor(
                    n_neighbors=35,
                    novelty=True,
                    contamination="auto",
                    n_jobs=1,
                )
            ),
            train_lof,
        ),
    ]
    for name, model, training_frame in estimators:
        started = time.perf_counter()
        try:
            scores, threshold, train_threshold = score_model(
                model,
                training_frame,
                calibration,
                all_windows,
            )
            summary, event_table = evaluate_scores(
                all_windows,
                scores,
                threshold,
                name,
                evaluation_start,
            )
            summary.update(
                {
                    "training_rows": len(training_frame),
                    "feature_count": len(feature_columns),
                    "calibration_rows": len(calibration),
                    "train_score_p995": train_threshold,
                    "runtime_seconds": time.perf_counter() - started,
                    "status": "completed",
                }
            )
        except Exception as error:  # Keep the feasibility report explicit.
            summary = {
                "model": name,
                "training_rows": len(training_frame),
                "feature_count": len(feature_columns),
                "calibration_rows": len(calibration),
                "runtime_seconds": time.perf_counter() - started,
                "status": "failed",
                "error": repr(error),
            }
            event_table = pd.DataFrame()
        records.append(summary)
        if not event_table.empty:
            event_tables.append(event_table)

    pd.DataFrame(records).to_csv(METRIC_ROOT / "baseline-comparison.csv", index=False)
    if event_tables:
        pd.concat(event_tables, ignore_index=True).to_csv(
            METRIC_ROOT / "baseline-event-results.csv", index=False
        )
    write_json(
        {
            "training_window_end": str(train["timestamp"].max()),
            "calibration_window_start": str(development.iloc[-calibration_size]["timestamp"])
            if len(calibration)
            else None,
            "evaluation_start": str(evaluation_start),
            "threshold_rule": "99.5th percentile of scores on chronological calibration windows before event_1",
            "models": [record["model"] for record in records],
        },
        METRIC_ROOT / "baseline-protocol.json",
    )


def plot_event_replays(frame: pd.DataFrame) -> None:
    for event in FAILURE_EVENTS:
        start = pd.Timestamp(event["start"]) - pd.Timedelta(hours=12)
        end = pd.Timestamp(event["end"]) + pd.Timedelta(hours=12)
        window = frame[frame["timestamp"].between(start, end)]
        if window.empty:
            continue
        fig, axes = plt.subplots(3, 1, figsize=(13, 8), sharex=True)
        axes[0].plot(window["timestamp"], window["Reservoirs"], label="Reservoirs")
        axes[0].plot(window["timestamp"], window["TP3"], label="TP3", alpha=0.7)
        axes[0].set_ylabel("Pressure bar")
        axes[0].legend()
        axes[1].plot(window["timestamp"], window["Motor_current"], color="tab:orange")
        axes[1].set_ylabel("Motor current A")
        axes[2].plot(window["timestamp"], window["reservoir_rate_bar_per_min"], color="tab:green")
        axes[2].axhline(0, color="black", linewidth=0.7)
        axes[2].set_ylabel("Recovery bar/min")
        axes[2].set_xlabel("Timestamp")
        fig.suptitle(f"Sensor replay around {event['event_id']}")
        fig.tight_layout()
        fig.savefig(FIG_ROOT / "pressure-recovery" / f"{event['event_id']}-replay.png", dpi=150)
        plt.close(fig)


def make_bar_plot(x, y, title, xlabel, ylabel, output: Path, rotate_labels: bool = False) -> None:
    fig, axis = plt.subplots(figsize=(10, 5))
    axis.bar(x.astype(str), y)
    axis.set_title(title)
    axis.set_xlabel(xlabel)
    axis.set_ylabel(ylabel)
    if rotate_labels:
        axis.tick_params(axis="x", rotation=45)
    fig.tight_layout()
    fig.savefig(output, dpi=160)
    plt.close(fig)


def make_box_plot(frame: pd.DataFrame, category: str, value: str, title: str, xlabel: str, ylabel: str, output: Path) -> None:
    categories = [category for category in frame[category].dropna().unique()]
    values = [frame.loc[frame[category].eq(item), value].dropna().values for item in categories]
    fig, axis = plt.subplots(figsize=(9, 5))
    axis.boxplot(values, tick_labels=categories, showfliers=False)
    axis.set_title(title)
    axis.set_xlabel(xlabel)
    axis.set_ylabel(ylabel)
    fig.tight_layout()
    fig.savefig(output, dpi=160)
    plt.close(fig)


def main() -> None:
    ensure_output_dirs()
    started = time.perf_counter()
    frame = load_data()
    operating_state_analysis(frame)
    pressure_recovery_analysis(frame)
    relationship_analysis(frame)
    windows = build_window_features(frame)
    baseline_experiment(windows)
    write_json(
        {
            "rows": len(frame),
            "raw_sensor_columns": len(ANALOG_COLUMNS) + len(DIGITAL_COLUMNS),
            "derived_columns": len(frame.columns) - (len(ANALOG_COLUMNS) + len(DIGITAL_COLUMNS) + 2),
            "start": str(frame["timestamp"].min()),
            "end": str(frame["timestamp"].max()),
            "missing_cells": int(frame[ANALOG_COLUMNS + DIGITAL_COLUMNS].isna().sum().sum()),
            "median_gap_seconds": float(frame["gap_seconds"].median()),
            "p95_gap_seconds": float(frame["gap_seconds"].quantile(0.95)),
            "gaps_over_one_hour": int((frame["gap_seconds"] > 3600).sum()),
            "reported_event_rows": int(frame["event_id"].notna().sum()),
            "runtime_seconds": time.perf_counter() - started,
            "source": "https://archive.ics.uci.edu/dataset/791/metropt+3+dataset",
        },
        METRIC_ROOT / "dataset-audit.json",
    )


if __name__ == "__main__":
    main()
