"""Porto Rail Intelligence V1.0 scientific visualizations for Phase 1.6 CSV outputs."""
from __future__ import annotations

import argparse
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

from src.theme import BRAND, STATUS

INK = BRAND["railway_navy"]
MUTED = BRAND["graphite_steel"]
GRID = BRAND["metallic_silver"]

REC_COLORS = {
    "R_global": "#94A3B8",
    "R0_state": "#64748B",
    "R1_pressure": "#00A9D6",
    "R2_phase": "#D9A600",
}
REC_LABELS = {
    "R_global": "R-Global (No State)",
    "R0_state": "R0 (State)",
    "R1_pressure": "R1 (State + Pressure)",
    "R2_phase": "R2 (State + Pressure + Age)",
}
MODEL_COLORS = {
    "M00_R0_residual": "#007C82",
    "M01_R2_residual": "#00A9D6",
    "M02_IF": "#2563EB",
    "M03_LOF": "#9333EA",
    "M04_IF_R2": "#5367A3",
    "M05_LOF_R2": "#0D9488",
    "M06_IF_LOF_R2": "#007CA8",
    "M07_M06_k3": "#D9A600",
}


def _setup_rc() -> None:
    plt.rcParams.update(
        {
            "font.family": "DejaVu Sans",
            "font.size": 10,
            "text.color": INK,
            "axes.labelcolor": INK,
            "xtick.color": MUTED,
            "ytick.color": MUTED,
            "axes.edgecolor": GRID,
            "axes.spines.top": False,
            "axes.spines.right": False,
            "axes.grid": True,
            "grid.color": GRID,
            "grid.linewidth": 0.7,
            "axes.axisbelow": True,
            "figure.facecolor": "white",
            "axes.facecolor": "white",
            "legend.frameon": False,
        }
    )


def _finish(fig: plt.Figure, dest: Path, name: str, title: str, sub: str, footer: str) -> None:
    fig.suptitle(title, x=0.07, y=0.98, ha="left", fontsize=16, fontweight="bold", color=INK)
    fig.text(0.07, 0.98 - 0.34 / fig.get_figheight(), sub, ha="left", va="top", fontsize=9, color=MUTED)
    fig.text(0.07, 0.015, footer, fontsize=8, color=MUTED)
    fig.tight_layout(rect=[0.045, 0.055, 0.98, 1 - 0.66 / fig.get_figheight()])
    fig.savefig(dest / f"{name}.png", dpi=300, bbox_inches="tight")
    fig.savefig(dest / f"{name}.svg", bbox_inches="tight")
    plt.close(fig)


def render_dev(dev_dir: Path) -> Path:
    """Render Phase 1.6 development-only figures from CSV outputs."""
    dev_dir = Path(dev_dir)
    dest = dev_dir / "figures"
    dest.mkdir(parents=True, exist_ok=True)
    _setup_rc()
    footer = "METROGUARD AI  /  PORTO RAIL INTELLIGENCE  /  PHASE 1.6  ·  DEVELOPMENT ONLY (PRE-EVENT)"

    # 1. Recovery isolation (R_global vs R0 vs R1 vs R2)
    rec = pd.read_csv(dev_dir / "recovery-isolation-metrics.csv")
    rec_c = rec[rec["support_scope"] == "common"]
    fig, axs = plt.subplots(1, 2, figsize=(11, 4.6), sharey=True)
    folds = ["fold_a", "fold_b"]
    models = ["R_global", "R0_state", "R1_pressure", "R2_phase"]
    y = np.arange(len(models))
    h = 0.34
    for ax, metric, label in zip(axs, ["MAE", "RMSE"], ["MAE (bar/min)", "RMSE (bar/min)"]):
        for idx, fold in enumerate(folds):
            sub = rec_c[rec_c["fold"] == fold].set_index("recovery_model").reindex(models)
            offset = -h / 2 if idx == 0 else h / 2
            alpha = 0.95 if idx == 0 else 0.65
            bars = ax.barh(
                y + offset,
                sub[metric],
                height=h,
                color=[REC_COLORS[m] for m in models],
                alpha=alpha,
                label="Fold A (40/20/20)" if idx == 0 else "Fold B (60/20/20)",
            )
            ax.bar_label(bars, fmt="%.4f", padding=3, fontsize=8)
        ax.set_xlabel(label)
        ax.set_xlim(0, rec_c[metric].max() * 1.24)
        ax.grid(axis="y", visible=False)
    axs[0].set_yticks(y, [REC_LABELS[m] for m in models])
    axs[0].invert_yaxis()
    axs[0].legend(fontsize=8, loc="lower right")
    _finish(
        fig,
        dest,
        "dev-recovery-isolation",
        "Recovery Context Isolation (Common Support)",
        "R-Global isolates state conditioning; R0->R1->R2 isolate pressure bin and state age.",
        footer,
    )

    # 2. Global vs State-Conditioned Thresholds (Development alarm episodes/day)
    dm = pd.read_csv(dev_dir / "development-model-comparison.csv")
    dm_sub = dm[(dm["support_scope"] == "native") & (~dm["model"].str.endswith("_k3") | (dm["model"] == "M07_M06_k3"))]
    avg = (
        dm_sub.groupby(["model", "threshold_mode"], as_index=False)["dev_alarm_episodes_per_observed_day"]
        .mean()
    )
    cand_order = [
        "M00_R0_residual",
        "M01_R2_residual",
        "M02_IF",
        "M03_LOF",
        "M04_IF_R2",
        "M05_LOF_R2",
        "M06_IF_LOF_R2",
        "M07_M06_k3",
    ]
    y = np.arange(len(cand_order))
    fig, ax = plt.subplots(figsize=(10, 5.0))
    for idx, mode, col, lbl in [
        (0, "global", "#007CA8", "Global P99.5"),
        (1, "state_conditioned", "#D9A600", "State-Conditioned P99.5 (min 1,000 cal/state)"),
    ]:
        s = avg[avg["threshold_mode"] == mode].set_index("model").reindex(cand_order)
        bars = ax.barh(
            y + (-0.18 if idx == 0 else 0.18),
            s["dev_alarm_episodes_per_observed_day"],
            height=0.35,
            color=col,
            label=lbl,
        )
        ax.bar_label(bars, fmt="%.2f", padding=3, fontsize=8)
    ax.set_yticks(y, cand_order)
    ax.invert_yaxis()
    ax.set_xlabel("Mean development alarm episodes / observed day (Fold A & Fold B)")
    ax.set_xlim(0, avg["dev_alarm_episodes_per_observed_day"].max() * 1.2)
    ax.grid(axis="y", visible=False)
    ax.legend(fontsize=8, loc="lower right")
    _finish(
        fig,
        dest,
        "dev-threshold-comparison",
        "Development Alarm Burden: Global vs State-Conditioned",
        "Development alarms are NOT verified false positives; reflects calibration-to-validation drift.",
        footer,
    )

    # 3. Effective score contribution in M06
    ec = pd.read_csv(dev_dir / "effective-score-contribution.csv")
    ec_val = ec[ec["split"].str.endswith("_val")]
    fig, ax = plt.subplots(figsize=(8.5, 4.2))
    comps = ["z_IF", "z_LOF", "z_R2"]
    x = np.arange(len(comps))
    for idx, sp in enumerate(["fold_a_val", "fold_b_val"]):
        s = ec_val[ec_val["split"] == sp].set_index("component").reindex(comps)
        bars = ax.bar(
            x + (-0.17 if idx == 0 else 0.17),
            s["variance_contribution_share"] * 100,
            width=0.33,
            color="#00A9D6" if idx == 0 else "#102537",
            label=sp.replace("_", " ").upper(),
        )
        ax.bar_label(bars, fmt="%.1f%%", padding=3, fontsize=8)
    ax.set_xticks(x, ["IF (z_IF)", "LOF (z_LOF)", "R2 Residual (z_R2)"])
    ax.set_ylabel("Variance Contribution to M06 (%)")
    ax.set_ylim(0, 105)
    ax.legend(fontsize=8)
    _finish(
        fig,
        dest,
        "dev-effective-contribution",
        "Effective Score Contribution in Equal-Weight Fusion (M06)",
        "Equal weights on robust-normalized components do not yield equal variance contribution.",
        footer,
    )
    return dest


def render_retrospective(retro_dir: Path) -> Path:
    """Render Phase 1.6 retrospective exploratory benchmark figures."""
    retro_dir = Path(retro_dir)
    dest = retro_dir / "figures"
    dest.mkdir(parents=True, exist_ok=True)
    _setup_rc()
    footer = (
        "METROGUARD AI  /  PORTO RAIL INTELLIGENCE  /  PHASE 1.6  ·  "
        "RETROSPECTIVE EXPLORATORY (PREVIOUSLY INSPECTED 4-EVENT BENCHMARK)"
    )

    rc = pd.read_csv(retro_dir / "retrospective-model-comparison.csv")
    cand_order = [
        "M00_R0_residual",
        "M01_R2_residual",
        "M02_IF",
        "M03_LOF",
        "M04_IF_R2",
        "M05_LOF_R2",
        "M06_IF_LOF_R2",
        "M07_M06_k3",
    ]
    sub = rc[(rc["support_scope"] == "native") & (rc["model"].isin(cand_order))]

    # 1. Trade-off coverage vs non-event alarm episodes/day (Global vs State-Conditioned)
    fig, axs = plt.subplots(1, 2, figsize=(12.5, 5.2), sharex=True, sharey=True)
    for ax, mode, title in zip(axs, ["global", "state_conditioned"], ["Global P99.5 Threshold", "State-Conditioned P99.5 Threshold"]):
        m = sub[sub["threshold_mode"] == mode].set_index("model").reindex(cand_order).reset_index()
        for r in m.itertuples():
            ax.scatter(
                r.non_event_alarm_episodes_per_observed_day,
                r.macro_event_coverage_eligible * 100,
                s=65 + 35 * r.detected_events,
                color=MODEL_COLORS.get(r.model, "#64748B"),
                edgecolor="white",
                linewidth=1,
                zorder=3,
            )
            ax.annotate(
                f"{r.model.split('_')[0]} ({r.detected_events}/4)",
                (r.non_event_alarm_episodes_per_observed_day, r.macro_event_coverage_eligible * 100),
                xytext=(5, 4),
                textcoords="offset points",
                fontsize=8,
            )
        ax.set_title(title, fontsize=11, fontweight="bold")
        ax.set_xlabel("Non-event episodes / observed day (lower is quieter)")
    axs[0].set_ylabel("Macro event coverage (%) (eligible denominator)")
    _finish(
        fig,
        dest,
        "retro-tradeoff-global-vs-state",
        "Retrospective Exploratory: Coverage vs Non-Event Alarm Burden",
        "Single-shot predeclared evaluation of M00-M07 (native support). Marker size = detected events.",
        footer,
    )

    # 2. Persistence control comparison (k=1 vs k=3 across baselines, residuals, and fusion)
    ctrl_pairs = [
        ("M00_R0_residual", "M00_R0_residual_k3", "R0"),
        ("M01_R2_residual", "M01_R2_residual_k3", "R2"),
        ("M02_IF", "M02_IF_k3", "IF"),
        ("M03_LOF", "M03_LOF_k3", "LOF"),
        ("M04_IF_R2", "M04_IF_R2_k3", "IF+R2"),
        ("M05_LOF_R2", "M05_LOF_R2_k3", "LOF+R2"),
        ("M06_IF_LOF_R2", "M07_M06_k3", "IF+LOF+R2"),
    ]
    g = rc[(rc["support_scope"] == "native") & (rc["threshold_mode"] == "global")].set_index("model")
    fig, axs = plt.subplots(1, 2, figsize=(12, 4.8), sharey=True)
    y = np.arange(len(ctrl_pairs))
    k1_ep = [g.loc[a, "non_event_alarm_episodes_per_observed_day"] for a, _, _ in ctrl_pairs]
    k3_ep = [g.loc[b, "non_event_alarm_episodes_per_observed_day"] for _, b, _ in ctrl_pairs]
    k1_det = [g.loc[a, "detected_events"] for a, _, _ in ctrl_pairs]
    k3_det = [g.loc[b, "detected_events"] for _, b, _ in ctrl_pairs]

    b1 = axs[0].barh(y - 0.18, k1_ep, height=0.34, color="#007CA8", label="k=1 (raw threshold)")
    b2 = axs[0].barh(y + 0.18, k3_ep, height=0.34, color="#D9A600", label="k=3 (temporal persistence)")
    axs[0].bar_label(b1, fmt="%.2f", padding=3, fontsize=8)
    axs[0].bar_label(b2, fmt="%.2f", padding=3, fontsize=8)
    axs[0].set_xlabel("Non-event episodes / observed day")
    axs[0].set_xlim(0, max(k1_ep) * 1.22)
    axs[0].legend(fontsize=8, loc="lower right")
    axs[0].grid(axis="y", visible=False)

    d1 = axs[1].barh(y - 0.18, k1_det, height=0.34, color="#007CA8", label="k=1")
    d2 = axs[1].barh(y + 0.18, k3_det, height=0.34, color="#D9A600", label="k=3")
    axs[1].bar_label(d1, fmt="%d/4", padding=3, fontsize=8)
    axs[1].bar_label(d2, fmt="%d/4", padding=3, fontsize=8)
    axs[1].set_xlabel("Detected events (out of 4)")
    axs[1].set_xlim(0, 4.9)
    axs[1].grid(axis="y", visible=False)

    axs[0].set_yticks(y, [lbl for _, _, lbl in ctrl_pairs])
    axs[0].invert_yaxis()
    _finish(
        fig,
        dest,
        "retro-persistence-controls",
        "Controlled Persistence Effect Across Baselines, Residuals, and Fusion",
        "Global P99.5 threshold: k=3 reduces non-event episodes for every detector, with recall trade-off.",
        footer,
    )
    return dest


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--dev", type=Path, default=Path("outputs/phase1_6/dev_run_001"))
    ap.add_argument("--retro", type=Path, default=Path("outputs/phase1_6/retrospective_exploratory_001"))
    args = ap.parse_args()
    if args.dev.exists():
        print("Dev figures:", render_dev(args.dev))
    if args.retro.exists():
        print("Retro figures:", render_retrospective(args.retro))


if __name__ == "__main__":
    main()
