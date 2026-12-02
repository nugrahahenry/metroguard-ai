"""Build outputs/presentation_ready/ with verified figures, tables, illustrative diagram, and manifest."""
from __future__ import annotations

import json
import shutil
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.patches as mpatches
import numpy as np
import pandas as pd

from src import phase1_2 as p
from src.theme import BRAND

ROOT = Path(__file__).resolve().parents[1]
INK = BRAND["railway_navy"]
MUTED = BRAND["graphite_steel"]
GRID = BRAND["metallic_silver"]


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


def _render_compressor_cycle_and_gaps(raw_csv: Path, dest_fig: Path) -> None:
    _setup_rc()
    raw = pd.read_csv(raw_csv, usecols=["timestamp", "Reservoirs", "Motor_current", "COMP", "DV_eletric", "TP2"])
    raw["timestamp"] = pd.to_datetime(raw["timestamp"])
    raw = raw.sort_values("timestamp", kind="stable").reset_index(drop=True)

    # 1. Actual 2-hour compressor operating cycle from training window (2020-02-02 10:00 to 12:00)
    t_lo, t_hi = pd.Timestamp("2020-02-02 10:00:00"), pd.Timestamp("2020-02-02 12:00:00")
    sl = raw[raw["timestamp"].between(t_lo, t_hi)].copy()
    fig, axs = plt.subplots(3, 1, sharex=True, figsize=(11, 6.4))
    axs[0].plot(sl["timestamp"], sl["Reservoirs"], color=BRAND["telemetry_cyan"], lw=1.4, label="Reservoirs (bar)")
    axs[0].plot(sl["timestamp"], sl["TP2"], color=BRAND["graphite_steel"], lw=0.9, alpha=0.75, label="TP2 (bar)")
    axs[0].set_ylabel("Pressure (bar)")
    axs[0].legend(loc="upper right", ncol=2, fontsize=8)

    axs[1].plot(sl["timestamp"], sl["Motor_current"], color=BRAND["railway_navy"], lw=1.2)
    axs[1].axhline(1.0, color=MUTED, ls=":", lw=0.9)
    axs[1].axhline(5.5, color=BRAND["warning"] if "warning" in BRAND else "#F28C28", ls="--", lw=0.9)
    axs[1].axhline(8.5, color="#E5484D", ls="--", lw=0.9)
    axs[1].set_ylabel("Motor Current (A)")

    axs[2].step(sl["timestamp"], sl["DV_eletric"], where="post", color="#D9A600", lw=1.3, label="DV_eletric (outlet)")
    axs[2].step(sl["timestamp"], sl["COMP"], where="post", color="#007C82", lw=1.1, alpha=0.8, label="COMP (intake)")
    axs[2].set_ylabel("Digital Valve")
    axs[2].set_ylim(-0.1, 1.2)
    axs[2].legend(loc="upper right", ncol=2, fontsize=8)
    fig.autofmt_xdate()
    fig.suptitle("Actual Compressor Operating Cycle (Training Period Slice)", x=0.07, y=0.98, ha="left", fontsize=16, fontweight="bold")
    fig.text(0.07, 0.98 - 0.34 / fig.get_figheight(), "2020-02-02 10:00–12:00: Motor current regimes drive off / offloaded / loaded transitions.", fontsize=9, color=MUTED, va="top")
    fig.text(0.07, 0.015, "METROGUARD AI  /  MetroPT-3  /  RM1 Actual Training Telemetry", fontsize=8, color=MUTED)
    fig.tight_layout(rect=[0.045, 0.055, 0.98, 1 - 0.66 / fig.get_figheight()])
    fig.savefig(dest_fig / "compressor-operating-cycle.png", dpi=300, bbox_inches="tight")
    fig.savefig(dest_fig / "compressor-operating-cycle.svg", bbox_inches="tight")
    plt.close(fig)

    # 2. Daily gap & usable window availability across Feb-Sep 2020
    f = p.prepare_raw(
        pd.read_csv(raw_csv, usecols=["timestamp"] + p.ANALOG + p.DIGITAL),
        gap_seconds=15,
    )
    c = p.read_yaml(ROOT / "configs/phase1_3.yaml")
    w, _ = p.build_windows(f, c)
    w["day"] = w["window_start"].dt.floor("D")
    daily = w.groupby("day").size().reindex(pd.date_range("2020-02-01", "2020-09-01", freq="D"), fill_value=0)
    missing_per_day = np.maximum(0, 1440 - daily.to_numpy())
    fig, ax = plt.subplots(figsize=(11, 4.3))
    ax.bar(daily.index, daily.to_numpy(), color="#16A879", width=0.85, label="Usable 60 s windows")
    ax.bar(daily.index, missing_per_day, bottom=daily.to_numpy(), color="#CBD5E1", width=0.85, label="Empty / rejected minutes")
    ax.axvline(pd.Timestamp("2020-04-18"), color="#E5484D", ls="--", lw=1.2, label="Dev/Review cutoff (2020-04-18)")
    ax.set_ylabel("Minutes per calendar day")
    ax.set_ylim(0, 1520)
    ax.legend(loc="lower left", ncol=3, fontsize=8)
    fig.autofmt_xdate()
    fig.suptitle("Daily Data Availability & Temporal Gaps (Feb–Sep 2020)", x=0.07, y=0.98, ha="left", fontsize=16, fontweight="bold")
    fig.text(0.07, 0.98 - 0.34 / fig.get_figheight(), "251,847 usable windows vs 54,240 empty and 873 rejected minutes across 214 calendar days.", fontsize=9, color=MUTED, va="top")
    fig.text(0.07, 0.015, "METROGUARD AI  /  MetroPT-3  /  RM1 Actual Dataset Audit", fontsize=8, color=MUTED)
    fig.tight_layout(rect=[0.045, 0.055, 0.98, 1 - 0.66 / fig.get_figheight()])
    fig.savefig(dest_fig / "gap-availability-timeline.png", dpi=300, bbox_inches="tight")
    fig.savefig(dest_fig / "gap-availability-timeline.svg", bbox_inches="tight")
    plt.close(fig)


def _render_illustrative_diagram(dest_diag: Path) -> None:
    _setup_rc()
    fig, ax = plt.subplots(figsize=(12.5, 4.4))
    ax.set_xlim(0, 12.5)
    ax.set_ylim(0, 4.4)
    ax.axis("off")

    boxes = [
        (0.3, 1.5, 2.0, 1.5, "1. Raw Stream\n15 Sensors (~0.1 Hz)\nGap >15 s Segmentation", "#102537", "white"),
        (2.7, 1.5, 2.1, 1.5, "2. Causal 60 s Window\n& Motor-Current State\n(off/offloaded/loaded)", "#354654", "white"),
        (5.2, 2.35, 2.3, 1.15, "3a. Context Recovery\nR2 (State+Bin+Age)\nPositive Deficit (NaN=Unknown)", "#007C82", "white"),
        (5.2, 0.85, 2.3, 1.15, "3b. Multivariate Points\nIF (100 trees) & LOF (k=35)\nFit on 15k Shared Train", "#2563EB", "white"),
        (7.9, 1.5, 2.1, 1.5, "4. Cal-Only Scaling\nMedian/IQR + P99.5\nGlobal / State Threshold", "#007CA8", "white"),
        (10.35, 1.5, 1.9, 1.5, "5. Temporal Persistence\nk=3 Window Streak\nReset on Gap & Unknown", "#F5C400", "#102537"),
    ]
    for x, y, w, h, txt, fc, tc in boxes:
        rect = mpatches.FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.08,rounding_size=0.12", facecolor=fc, edgecolor=INK, linewidth=1.1)
        ax.add_patch(rect)
        ax.text(x + w / 2, y + h / 2, txt, ha="center", va="center", color=tc, fontsize=8.5, fontweight="bold")

    arrows = [
        ((2.35, 2.25), (2.65, 2.25)),
        ((4.85, 2.45), (5.15, 2.90)),
        ((4.85, 2.05), (5.15, 1.45)),
        ((7.55, 2.90), (7.85, 2.45)),
        ((7.55, 1.45), (7.85, 2.05)),
        ((10.05, 2.25), (10.30, 2.25)),
    ]
    for (x1, y1), (x2, y2) in arrows:
        ax.annotate("", xy=(x2, y2), xytext=(x1, y1), arrowprops=dict(arrowstyle="->", color=INK, lw=1.6))

    ax.text(0.3, 4.15, "MetroGuard AI — Causal Anomaly Detection Pipeline (ILLUSTRATIVE DIAGRAM)", fontsize=14, fontweight="bold", color=INK)
    ax.text(0.3, 3.82, "Strictly separates Training (fit), Calibration (scaling & P99.5), and Validation/Review; never interpolates across gaps.", fontsize=9, color=MUTED)
    ax.text(0.3, 0.15, "ILLUSTRATIVE ARCHITECTURE DIAGRAM — NOT AN EXPERIMENTAL RESULT PLOT", fontsize=8.5, fontweight="bold", color="#E5484D")

    fig.tight_layout()
    fig.savefig(dest_diag / "method-formulation-diagram.png", dpi=300, bbox_inches="tight")
    fig.savefig(dest_diag / "method-formulation-diagram.svg", bbox_inches="tight")
    plt.close(fig)


def main() -> None:
    dest = ROOT / "outputs/presentation_ready"
    f14 = dest / "figures_phase1_4"
    f15 = dest / "figures_phase1_5"
    f16 = dest / "figures_phase1_6"
    f_rm1 = dest / "figures_rm1_actual"
    diag = dest / "diagrams"
    tabs = dest / "tables"
    for d in [f14, f15, f16, f_rm1, diag, tabs]:
        d.mkdir(parents=True, exist_ok=True)

    # Copy verified frozen Phase 1.4 figures & tables
    src14 = ROOT / "outputs/phase1_4/run_001/publication_porto_v1"
    for pth in src14.glob("*"):
        if pth.is_file():
            shutil.copy2(pth, f14 / pth.name)
    for csv_name in ["ablation-comparison.csv", "event-results.csv", "train-sensor-describe.csv", "train-state-counts.csv", "recovery-reference.csv", "actual-run-validation.json"]:
        shutil.copy2(ROOT / "outputs/phase1_4/run_001" / csv_name, tabs / f"phase1_4_{csv_name}")

    # Copy verified Phase 1.5 figures & tables
    for pth in (ROOT / "outputs/phase1_5/run_001/figures").glob("*"):
        if pth.is_file():
            shutil.copy2(pth, f15 / pth.name)
    for csv_name in ["fold-metrics.csv", "state-metrics.csv", "calibration-daily.csv"]:
        shutil.copy2(ROOT / "outputs/phase1_5/run_001" / csv_name, tabs / f"phase1_5_{csv_name}")

    # Copy verified Phase 1.6 figures & tables
    for sub, prefix in [("dev_run_001", "phase1_6_dev_"), ("retrospective_exploratory_001", "phase1_6_retro_")]:
        sdir = ROOT / "outputs/phase1_6" / sub
        for pth in (sdir / "figures").glob("*"):
            if pth.is_file():
                shutil.copy2(pth, f16 / pth.name)
        for pth in sdir.glob("*.csv"):
            if pth.name != "window-scores.csv":
                shutil.copy2(pth, tabs / f"{prefix}{pth.name}")

    # Render RM1 cycle & gap figures + illustrative diagram
    raw_csv = ROOT / "data/raw/MetroPT3(AirCompressor).csv"
    _render_compressor_cycle_and_gaps(raw_csv, f_rm1)
    _render_illustrative_diagram(diag)

    manifest = {
        "pack": "MetroGuard AI — Presentation Evidence Pack",
        "design_system": "Porto Rail Intelligence V1.0",
        "raw_sha256": "db30ccb4ea402e3c8bf2c99db06e288d4f2a772f6928f9dbe26a920d69793e24",
        "strict_rules": [
            "Illustrative diagram in diagrams/ is strictly separated from experimental data plots.",
            "Phase 1.4 frozen benchmark (E00-E06) and Phase 1.6 retrospective exploratory (M00-M07) are previously inspected 4-event benchmarks, NOT untouched tests.",
            "Phase 1.5 and Phase 1.6 dev_run_001 are development-only (pre-2020-04-18) and alarms are NOT verified false positives.",
        ],
        "groups": {
            "figures_rm1_actual": ["compressor-operating-cycle", "gap-availability-timeline"],
            "figures_phase1_4": sorted({p.stem for p in f14.glob("*.png")}),
            "figures_phase1_5": sorted({p.stem for p in f15.glob("*.png")}),
            "figures_phase1_6": sorted({p.stem for p in f16.glob("*.png")}),
            "diagrams_illustrative": ["method-formulation-diagram"],
            "tables": sorted([p.name for p in tabs.glob("*")]),
        },
    }
    (dest / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")

    md = [
        "# Presentation Evidence Pack Manifest — MetroGuard AI",
        "",
        "Seluruh artefak terverifikasi dari dataset aktual MetroPT-3 (`SHA256: db30ccb4...e24`). Diagram ilustrasi dipisahkan secara eksplisit di `diagrams/`.",
        "",
        "## Pemetaan Kebutuhan Presentasi -> File Terverifikasi",
        "| Topik Slide / Bukti | File Visual / Tabel | Experiment ID & Scope | Interpretasi & Batasan |",
        "|---|---|---|---|",
        "| Dataset audit & gap | `figures_phase1_4/audit-window.png`, `figures_rm1_actual/gap-availability-timeline.png` | Phase 1.4 (`run_001`) · Actual audit | `251.847` window layak, `363` gap `>15s`, `54.240` menit kosong. Tidak ada interpolasi melewati gap. |",
        "| Statistik & korelasi sensor | `figures_phase1_4/train-correlation.png`, `tables/phase1_4_train-sensor-describe.csv` | Phase 1.4 (`run_001`) · Training only | Korelasi Pearson training-only; korelasi bukan kausalitas. |",
        "| Siklus & distribusi state APU | `figures_rm1_actual/compressor-operating-cycle.png`, `figures_phase1_4/train-state.png` | Phase 1.4 (`run_001`) · Training only | State berasal dari heuristik `Motor_current`, bukan label mesin PLC. |",
        "| Recovery bersyarat state & R0-R2 | `figures_phase1_4/train-recovery.png`, `figures_phase1_5/recovery-fold-errors.png`, `figures_phase1_6/dev-recovery-isolation.png` | Phase 1.4, 1.5, 1.6 (`dev_run_001`) · Dev only | `R2` menurunkan MAE vs `R0` pada Fold B & F1-F3/CAL; Fold A menunjukkan bias `-1.176 bar/min` di `loaded`. |",
        "| Diagram formulasi metode | `diagrams/method-formulation-diagram.png` | **Illustrative Diagram** | Diagram alur konseptual; bukan plot data empiris. |",
        "| Perbandingan baseline (RM2) | `figures_phase1_4/ablation-summary.png`, `figures_phase1_4/event-coverage.png`, `figures_phase1_4/event-delay.png` | Phase 1.4 (`run_001`) · Reviewed benchmark | `E00` 2/4, `E01_IF` 2/4, `E02_LOF` 1/4 pada `158.852` window review. |",
        "| Trade-off & kontrol persistensi (RM3) | `figures_phase1_4/persistence-effect.png`, `figures_phase1_6/retro-tradeoff-global-vs-state.png`, `figures_phase1_6/retro-persistence-controls.png` | Phase 1.4 & 1.6 (`retrospective_exploratory_001`) | `R2` membawa recall ke 4/4; `k=3` memangkas episode di semua model namun menjatuhkan `IF_k3` (1/4) & `LOF_k3` (0/4). |",
        "| Kontribusi komponen fusi & threshold | `figures_phase1_6/dev-effective-contribution.png`, `figures_phase1_6/dev-threshold-comparison.png` | Phase 1.6 (`dev_run_001`) · Dev only | `z_LOF` mendominasi `83.6%–93.3%` varians `M06`. |",
        "| Replay Event 1–4 & analisis Event 4 | `figures_phase1_4/event_1-replay.png` .. `event_4-replay.png`, `tables/phase1_4_actual-run-validation.json` | Phase 1.4 (`run_001`) · Reviewed benchmark | `E06_STRL` gagal di `event_4` (7 hit, streak maks 2); `M07_M06_k3` & `M01_R2_k3` mendeteksi 4/4 di retrospektif. |",
        "| Kesimpulan per RM & Keterbatasan | `docs/paper_support/RESEARCH_QUESTION_TRACEABILITY.md`, `docs/paper_support/LIMITATIONS.md` | Konsolidasi Phase 1.7 | Kesimpulan sementara berbasis bukti; menunggu review Research Lead sebelum penetapan metode final. |",
    ]
    (dest / "MANIFEST.md").write_text("\n".join(md) + "\n", encoding="utf-8")
    print("Built presentation_ready successfully:", dest)


if __name__ == "__main__":
    main()
