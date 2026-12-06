"""Porto Rail Intelligence scientific figures; all plotted values come from Evidence."""
from __future__ import annotations

from collections.abc import Callable
from pathlib import Path

import matplotlib.pyplot as plt
from matplotlib.figure import Figure

from .evidence import CANDIDATE, LABELS, Evidence, number

NAVY, YELLOW, TEAL, SILVER = "#102537", "#D9A600", "#007C82", "#DCE4EA"
MUTED, BG = "#526374", "#F5F8FA"
STYLE = {"font.family": "DejaVu Sans", "font.size": 10, "text.color": NAVY,
         "axes.labelcolor": NAVY, "axes.edgecolor": SILVER, "axes.titleweight": "bold",
         "xtick.color": MUTED, "ytick.color": MUTED, "axes.spines.top": False,
         "axes.spines.right": False, "figure.facecolor": BG, "axes.facecolor": "white",
         "savefig.facecolor": BG, "svg.fonttype": "none"}


def canvas(title: str, subtitle: str, source: str, count: int = 2, height: float = 5.4):
    fig, axes = plt.subplots(1, count, figsize=(12, height), squeeze=False)
    fig.subplots_adjust(left=.095, right=.965, top=.70, bottom=.20, wspace=.48)
    fig.text(.075, .95, "METROGUARD AI  /  RESEARCH OUTPUT STUDIO", color=TEAL, fontsize=9, weight="bold")
    fig.text(.075, .885, title, fontsize=20, weight="bold")
    fig.text(.075, .82, subtitle, fontsize=10, color=MUTED)
    fig.text(.075, .045, source, fontsize=8, color=MUTED, wrap=True)
    return fig, list(axes[0])


def bars(ax, labels, values, title, unit, fmt, colors=None, horizontal=False):
    colors = colors or [TEAL] * len(labels)
    if horizontal:
        b = ax.barh(labels, values, color=colors, height=.58)
        ax.invert_yaxis()
        ax.set_xlabel(unit)
        ax.xaxis.grid(True, color=SILVER, alpha=.65)
        ax.bar_label(b, labels=[fmt(v) for v in values], padding=4, fontsize=10)
        ax.set_xlim(0, max(values, default=1) * 1.27 or 1)
    else:
        b = ax.bar(labels, values, color=colors, width=.55)
        ax.set_ylabel(unit)
        ax.yaxis.grid(True, color=SILVER, alpha=.65)
        ax.bar_label(b, labels=[fmt(v) for v in values], padding=4, fontsize=10)
        ax.set_ylim(0, max(values, default=1) * 1.24 or 1)
    ax.set_axisbelow(True)
    ax.set_title(title, loc="left", pad=12, fontsize=12)
    ax.tick_params(length=0)


def dataset(e: Evidence) -> Figure:
    with plt.rc_context(STYLE):
        fig, axes = canvas("RM1 · Kualitas data dan pembagian waktu",
                           f"{e.manifest['raw_dataset']['raw_rows']:,} observasi mentah · window 60 detik · chronological split",
                           "Sumber: EVIDENCE-MANIFEST.json dan MODEL-CONFIGURATION.json · menit kalender kosong tidak masuk window layak.")
        audit = e.manifest["raw_dataset"]["window_audit"]
        bars(axes[0], ["Layak", "Ditolak\n(nonempty)", "Kosong\n(kalender)"],
             [audit[k] for k in ("usable_windows", "rejected_nonempty_windows", "empty_calendar_windows")],
             "Audit window", "Jumlah window / menit", lambda v:f"{v:,}", [TEAL, "#E5484D", "#94A3B8"])
        split = e.configuration["split"]
        bars(axes[1], ["Training", "Calibration", "Review"], [split[k]["rows"] for k in ("train", "calibration", "review")],
             "Pembagian kronologis", "Window layak", lambda v:f"{v:,}", ["#64748B", TEAL, YELLOW])
        return fig


def baselines(e: Evidence) -> Figure:
    with plt.rc_context(STYLE):
        fig, axes = canvas("RM2 · Evaluasi tiga baseline", "Benchmark historis Phase 1.4 · all eligible support · bukan accuracy",
                           "Sumber: MASTER-METRICS.csv · alarm di luar reported event bukan false positive terverifikasi.")
        labels = ["Rule-Based\nDetection", "Isolation\nForest", "Local Outlier\nFactor"]
        colors = ["#64748B", "#2563EB", "#9333EA"]
        bars(axes[0], labels, [number(r,"detected_events") for r in e.baselines], "Kejadian yang terdeteksi", "Jumlah reported event", lambda v:f"{v:.0f}", colors)
        axes[0].set_ylim(0, max(number(r,"observable_events") for r in e.baselines)*1.15)
        bars(axes[1], labels, [number(r,"non_event_alarm_episodes_per_observed_day") for r in e.baselines], "Beban alarm non-event", "Episode / hari observasi", lambda v:f"{v:.3f}", colors)
        return fig


def persistence(e: Evidence) -> Figure:
    with plt.rc_context(STYLE):
        fig, axes = canvas("RM3 · Pengaruh temporal persistence", f"R2, global P99.5, native support · episode non-event turun {e.reduction:.2%} · recall tetap {e.selected['detected_events']}/{e.selected['observable_events']}",
                           "Sumber: MASTER-METRICS.csv · evaluasi retrospektif eksploratif; coverage berkurang dan delay meningkat.", count=3)
        rows = [e.before, e.selected]
        for ax, key, title, unit, multiplier, formatter in zip(axes,
            ("non_event_alarm_episodes", "macro_event_coverage_eligible", "median_detection_delay_minutes"),
            ("Episode non-event", "Macro coverage", "Median delay"), ("Episode", "% window event", "Menit"),
            (1,100,1), (lambda x:f"{x:.0f}", lambda x:f"{x:.2f}%", lambda x:f"{x:g}")):
            bars(ax, ["k=1", "k=3"], [number(r,key)*multiplier for r in rows], title, unit, formatter, [TEAL,YELLOW])
        return fig


def events(e: Evidence) -> Figure:
    with plt.rc_context(STYLE):
        fig, axes = canvas("RM3 · Bukti per reported event", "Kandidat R2 + k=3 · coverage menggunakan eligible event windows",
                           "Sumber: EVENT-RESULTS.csv · waktu tunda sejak awal interval yang dilaporkan, bukan prediksi kegagalan.")
        labels = [r["event_id"].replace("event_", "Event ") for r in e.events]
        bars(axes[0], labels, [number(r,"event_coverage_eligible")*100 for r in e.events], "Proporsi window dengan alarm", "%", lambda v:f"{v:.2f}%", [TEAL]*4)
        bars(axes[1], labels, [number(r,"detection_delay_minutes") for r in e.events], "Waktu tunda alarm pertama", "Menit", lambda v:f"{v:g}", [YELLOW]*4)
        return fig


def recovery(e: Evidence) -> Figure:
    with plt.rc_context(STYLE):
        fig, axes = canvas("RM3 · Apakah konteks selalu membantu?", "Development-only, pre-event · common pairs · MAE lebih kecil lebih baik",
                           "Sumber: recovery-isolation-metrics.csv · bukan benchmark event; konteks R2 tidak selalu meningkatkan akurasi estimasi.")
        for ax, fold in zip(axes, ("fold_a","fold_b")):
            rows = [r for r in e.recovery if r["fold"] == fold]
            bars(ax, ["Global", "R0", "R1", "R2"], [number(r,"MAE") for r in rows], fold.replace("_", " ").title(), "MAE (bar/menit)", lambda v:f"{v:.4f}", ["#64748B",TEAL,"#2563EB",YELLOW])
        return fig

FIGURES: dict[str, Callable[[Evidence], Figure]] = {
    "01_dataset_split": dataset, "02_baseline_comparison": baselines,
    "03_persistence_tradeoff": persistence, "04_event_evidence": events,
    "05_context_recovery": recovery,
}


def export_figures(e: Evidence, directory: Path, on_complete: Callable[[str], None] | None = None) -> list[Path]:
    directory.mkdir(parents=True, exist_ok=False)
    paths = []
    for name, build in FIGURES.items():
        fig = build(e)
        try:
            for suffix in ("png", "svg"):
                path = directory / f"{name}.{suffix}"
                fig.savefig(path, dpi=300)
                paths.append(path)
        finally:
            plt.close(fig)
        if on_complete is not None:
            on_complete(name)
    return paths
