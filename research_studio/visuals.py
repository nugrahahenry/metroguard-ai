"""Portable Porto Rail Intelligence figures built only from verified Evidence."""
from __future__ import annotations

from collections.abc import Callable, Sequence
from datetime import datetime
from pathlib import Path

import matplotlib.dates as mdates
import matplotlib.pyplot as plt
from matplotlib.colors import BoundaryNorm, ListedColormap
from matplotlib.figure import Figure
from matplotlib.patches import Patch
from matplotlib.ticker import FuncFormatter, MaxNLocator

from .evidence import BASELINE, BASE_MODELS, LABELS, Evidence, number

NAVY = "#102537"
YELLOW = "#F5C400"
TEAL = "#00A9D6"
SILVER = "#DCE4EA"
GRAPHITE = "#354654"
MUTED = "#526374"
BG = "#F5F8FA"
RED = "#E5484D"
BLUE = "#2563EB"
PURPLE = "#7C3AED"
MODEL_COLORS = {
    "E00_rule": "#64748B", "E01_IF": BLUE, "E02_LOF": PURPLE,
    "M00_R0_residual": "#64748B", "M00_R0_residual_k3": "#94A3B8",
    "M01_R2_residual": "#007C82", "M01_R2_residual_k3": YELLOW,
    "M04_IF_R2_k3": BLUE, "M05_LOF_R2_k3": PURPLE, "M07_M06_k3": RED,
}
STYLE = {
    "font.family": "DejaVu Sans", "font.size": 10, "text.color": NAVY,
    "axes.labelcolor": NAVY, "axes.edgecolor": SILVER, "axes.titleweight": "bold",
    "xtick.color": MUTED, "ytick.color": MUTED, "axes.spines.top": False,
    "axes.spines.right": False, "figure.facecolor": BG, "axes.facecolor": "white",
    "savefig.facecolor": BG, "svg.fonttype": "none",
}


def canvas(title: str, subtitle: str, source: str, count: int = 2, height: float = 5.4):
    """Create a consistent, portable canvas with room for titles and source notes."""
    width = 12 if count == 1 else 4.65 * count
    fig, axes = plt.subplots(1, count, figsize=(width, height), squeeze=False)
    fig.subplots_adjust(left=.145, right=.945, top=.70, bottom=.30, wspace=.50)
    fig.text(.055, .95, "METROGUARD AI  /  RESEARCH OUTPUT STUDIO", color=TEAL, fontsize=9, weight="bold")
    fig.text(.055, .885, title, fontsize=20, weight="bold")
    fig.text(.055, .82, subtitle, fontsize=10, color=MUTED)
    fig.text(.055, .045, source, fontsize=8, color=MUTED, wrap=True)
    return fig, list(axes[0])


def dot_plot(ax, labels: Sequence[str], values: Sequence[float], title: str, unit: str,
             formatter: Callable[[float], str], colors: Sequence[str], xmax: float | None = None):
    y = list(range(len(labels)))
    ax.hlines(y, 0, values, color=SILVER, linewidth=2)
    ax.scatter(values, y, s=58, color=colors, edgecolor="white", linewidth=1.1, zorder=3)
    for yi, value in zip(y, values):
        ax.text(value, yi, f"  {formatter(value)}", va="center", fontsize=9, color=NAVY)
    ax.set_yticks(y, labels)
    ax.invert_yaxis()
    ax.set_xlabel(unit)
    ax.set_title(title, loc="left", pad=12, fontsize=12)
    ax.xaxis.grid(True, color=SILVER, alpha=.75)
    ax.set_axisbelow(True)
    ax.set_xlim(0, xmax if xmax is not None else max(values, default=1) * 1.28 or 1)
    ax.tick_params(length=0)


def dumbbell(ax, labels: Sequence[str], before: Sequence[float], after: Sequence[float], title: str,
             unit: str, formatter: Callable[[float], str]):
    y = list(range(len(labels)))
    for yi, left, right in zip(y, before, after):
        ax.plot([left, right], [yi, yi], color=GRAPHITE, linewidth=2, zorder=1)
    ax.scatter(before, y, s=54, color=GRAPHITE, edgecolor="white", linewidth=1, label="k=1", zorder=2)
    ax.scatter(after, y, s=62, color=YELLOW, edgecolor=NAVY, linewidth=1.1, label="k=3", zorder=3)
    for yi, left, right in zip(y, before, after):
        ax.annotate(
            formatter(left),
            (left, yi),
            xytext=(0, -13),
            textcoords="offset points",
            ha="center",
            va="top",
            fontsize=8.5,
            color=MUTED,
            bbox={"facecolor": "white", "edgecolor": "none", "alpha": 0.86, "pad": 1.2},
        )
        ax.annotate(
            formatter(right),
            (right, yi),
            xytext=(0, 10),
            textcoords="offset points",
            ha="center",
            va="bottom",
            fontsize=9,
            color=NAVY,
            weight="bold",
            bbox={"facecolor": "white", "edgecolor": "none", "alpha": 0.86, "pad": 1.5},
        )
    ax.set_yticks(y, labels)
    ax.invert_yaxis()
    ax.set_xlabel(unit)
    ax.set_title(title, loc="left", pad=12, fontsize=11.5)
    ax.xaxis.grid(True, color=SILVER, alpha=.75)
    ax.set_axisbelow(True)
    ax.set_xlim(0, max((*before, *after), default=1) * 1.28 or 1)
    ax.legend(frameon=False, loc="lower right", fontsize=8)
    ax.tick_params(length=0)


def lollipop(ax, labels: Sequence[str], values: Sequence[float], title: str, unit: str,
             formatter: Callable[[float], str], color: str):
    x = list(range(len(labels)))
    ax.vlines(x, 0, values, color=color, linewidth=2)
    ax.scatter(x, values, s=64, color=color, edgecolor="white", linewidth=1.1, zorder=3)
    for xi, value in zip(x, values):
        ax.text(xi, value, f"  {formatter(value)}", ha="center", va="bottom", fontsize=9, color=NAVY)
    ax.set_xticks(x, labels)
    ax.set_ylabel(unit)
    ax.set_title(title, loc="left", pad=12, fontsize=12)
    ax.yaxis.grid(True, color=SILVER, alpha=.75)
    ax.set_axisbelow(True)
    ax.set_ylim(0, max(values, default=1) * 1.28 or 1)
    ax.tick_params(length=0)


def dataset(e: Evidence) -> Figure:
    with plt.rc_context(STYLE):
        fig, axes = canvas(
            "RM1 · Kualitas data dan batas waktu",
            f"{e.manifest['raw_dataset']['raw_rows']:,} observasi mentah · window 60 detik · kategori audit tidak dicampur",
            "Sumber: EVIDENCE-MANIFEST.json dan MODEL-CONFIGURATION.json · empty calendar window bukan sampel nol.",
        )
        audit = e.manifest["raw_dataset"]["window_audit"]
        categories = [("Layak", audit["usable_windows"], TEAL), ("Ditolak\n(nonempty)", audit["rejected_nonempty_windows"], RED), ("Kosong\n(kalender)", audit["empty_calendar_windows"], "#94A3B8")]
        cursor = 0
        for label, value, color in categories:
            axes[0].barh([0], [value], left=[cursor], color=color, height=.46, label=label)
            if value > audit["usable_windows"] * .04:
                axes[0].text(cursor + value / 2, 0, f"{value:,}", ha="center", va="center", fontsize=9, color="white", weight="bold")
            cursor += value
        axes[0].set_yticks([])
        axes[0].set_xlabel("Jumlah window / menit kalender")
        axes[0].set_title("Komposisi window audit", loc="left", pad=12, fontsize=12)
        axes[0].legend(frameon=False, loc="upper left", bbox_to_anchor=(0, -.12), ncol=3, fontsize=8)
        axes[0].xaxis.set_major_locator(MaxNLocator(nbins=5, integer=True))
        axes[0].xaxis.set_major_formatter(FuncFormatter(lambda value, _: f"{value:,.0f}"))
        axes[0].xaxis.grid(True, color=SILVER, alpha=.75)
        axes[0].set_axisbelow(True)
        axes[0].tick_params(length=0)

        split = e.configuration["split"]
        split_specs = [("Training", "train", "#64748B"), ("Calibration", "calibration", TEAL), ("Review", "review", YELLOW)]
        for yi, (label, key, color) in enumerate(split_specs):
            start = datetime.fromisoformat(split[key]["first_start"])
            end = datetime.fromisoformat(split[key]["last_end"])
            axes[1].barh([yi], [(end - start).total_seconds() / 86400], left=[start], color=color, height=.48, label=f"{label} · {split[key]['rows']:,}")
        axes[1].set_yticks(range(3), [s[0] for s in split_specs])
        axes[1].xaxis.set_major_locator(mdates.MonthLocator(interval=1))
        axes[1].xaxis.set_major_formatter(mdates.DateFormatter("%b\n%Y"))
        axes[1].set_xlabel("Batas kronologis aktual")
        axes[1].set_title("Timeline train / cal / review", loc="left", pad=12, fontsize=11.5)
        for event in e.configuration["events"]:
            start = datetime.fromisoformat(event["start"])
            end = datetime.fromisoformat(event["end"])
            axes[1].axvspan(start, end, color=YELLOW, alpha=.12, zorder=0)
        axes[1].xaxis.grid(True, color=SILVER, alpha=.75)
        axes[1].set_axisbelow(True)
        axes[1].tick_params(length=0)
        axes[1].tick_params(axis="x", labelsize=8)
        return fig


def _event_matrix(e: Evidence, models: Sequence[str], scope: str, support: str) -> list[list[int]]:
    matrix: list[list[int]] = []
    for model in models:
        row_values: list[int] = []
        for event_id in ("event_1", "event_2", "event_3", "event_4"):
            matches = [row for row in e.event_results if row.get("model") == model and row.get("evaluation_scope") == scope and row.get("support_scope") == support and row.get("event_id") == event_id]
            row_values.append(-1 if not matches else (1 if matches[0].get("detected", "").lower() == "true" else 0))
        matrix.append(row_values)
    return matrix


def detection_matrix(ax, e: Evidence):
    models = list(BASE_MODELS)
    matrix = _event_matrix(e, models, BASELINE, "all_eligible")
    cmap = ListedColormap(["#94A3B8", RED, TEAL])
    norm = BoundaryNorm([-1.5, -.5, .5, 1.5], cmap.N)
    ax.imshow(matrix, cmap=cmap, norm=norm, aspect="auto")
    ax.set_xticks(range(4), ["Event 1", "Event 2", "Event 3", "Event 4"])
    ax.set_yticks(range(len(models)), [LABELS[m] for m in models])
    ax.set_title("Event-model detection matrix", loc="left", pad=12, fontsize=12)
    ax.set_xlabel("Reported event · reviewed benchmark")
    for yi, row in enumerate(matrix):
        for xi, value in enumerate(row):
            ax.text(xi, yi, "✓" if value == 1 else "—" if value == 0 else "?", ha="center", va="center", color="white", fontsize=13, weight="bold")
    ax.legend(handles=[Patch(facecolor=TEAL, label="Detected"), Patch(facecolor=RED, label="Missed"), Patch(facecolor="#94A3B8", label="Unavailable")], frameon=False, fontsize=8, loc="upper left", bbox_to_anchor=(0, -.14), ncol=3)
    ax.tick_params(length=0)


def baselines(e: Evidence) -> Figure:
    with plt.rc_context(STYLE):
        fig, axes = canvas(
            "RM2 · Evaluasi baseline yang dapat dibaca",
            "Reviewed benchmark Phase 1.4 · all eligible support · bukan accuracy dan bukan validasi independen",
            "Sumber: MASTER-METRICS.csv dan EVENT-RESULTS.csv · alarm non-event bukan false positive terverifikasi.",
            count=3, height=5.7,
        )
        labels = ["Rule-Based\nDetection", "Isolation\nForest", "Local Outlier\nFactor"]
        colors = [MODEL_COLORS.get(r["model"], TEAL) for r in e.baselines]
        dot_plot(axes[0], labels, [number(r, "detected_events") for r in e.baselines], "Reported event terdeteksi", "Jumlah event", lambda v: f"{v:.0f}", colors, xmax=4.7)
        dot_plot(axes[1], labels, [number(r, "non_event_alarm_episodes_per_observed_day") for r in e.baselines], "Beban alarm non-event", "Episode / hari observasi", lambda v: f"{v:.3f}", colors)
        detection_matrix(axes[2], e)
        return fig


def persistence(e: Evidence) -> Figure:
    with plt.rc_context(STYLE):
        fig, axes = canvas(
            "RM3 · Trade-off temporal persistence",
            f"R2, global P99.5, native support · episode non-event turun {e.reduction:.2%} ({number(e.before, 'non_event_alarm_episodes'):.0f} -> {number(e.selected, 'non_event_alarm_episodes'):.0f}) · recall {e.selected['detected_events']}/{e.selected['observable_events']}",
            "Sumber: MASTER-METRICS.csv · retrospective exploratory; coverage dapat turun dan delay dapat naik saat k=3.",
            count=3,
        )
        before_episode = number(e.before, "non_event_alarm_episodes")
        after_episode = number(e.selected, "non_event_alarm_episodes")
        dumbbell(axes[0], ["R2"], [before_episode], [after_episode], "Episode non-event", "Episode", lambda v: f"{v:.0f}")
        dumbbell(axes[1], ["R2"], [number(e.before, "macro_event_coverage_eligible") * 100], [number(e.selected, "macro_event_coverage_eligible") * 100], "Macro coverage", "% eligible event windows", lambda v: f"{v:.2f}%")
        dumbbell(axes[2], ["R2"], [number(e.before, "median_detection_delay_minutes")], [number(e.selected, "median_detection_delay_minutes")], "Median detection delay", "Minutes", lambda v: f"{v:g}")
        return fig


def events(e: Evidence) -> Figure:
    with plt.rc_context(STYLE):
        fig, axes = canvas(
            "RM3 · Bukti per reported event",
            "Candidate R2 + k=3 · coverage uses eligible event windows · delay starts at the reported interval",
            "Sumber: EVENT-RESULTS.csv · bukan prediction before failure.",
        )
        labels = [r["event_id"].replace("event_", "Event ") for r in e.events]
        lollipop(axes[0], labels, [number(r, "event_coverage_eligible") * 100 for r in e.events], "Window dengan alarm", "% eligible windows", lambda v: f"{v:.2f}%", TEAL)
        lollipop(axes[1], labels, [number(r, "detection_delay_minutes") for r in e.events], "Alarm pertama", "Menit sejak event start", lambda v: f"{v:g}", YELLOW)
        return fig


def recovery(e: Evidence) -> Figure:
    with plt.rc_context(STYLE):
        fig, axes = canvas(
            "RM3 · Konteks tidak selalu membantu",
            "Development-only, pre-event · common pairs · MAE lebih kecil lebih baik; scope terpisah dari event evaluation",
            "Sumber: recovery-isolation-metrics.csv · recovery deficit dihitung per supported reference pair sebelum agregasi.",
        )
        for ax, fold in zip(axes, ("fold_a", "fold_b")):
            rows = [r for r in e.recovery if r["fold"] == fold]
            labels = ["Global", "R0", "R1", "R2"]
            values = [number(r, "MAE") for r in rows]
            dot_plot(ax, labels, values, fold.replace("_", " ").title(), "MAE (bar/min)", lambda v: f"{v:.4f}", ["#64748B", TEAL, BLUE, YELLOW])
        return fig


def tradeoffs(e: Evidence) -> Figure:
    with plt.rc_context(STYLE):
        fig, axes = canvas(
            "RM3 · Model trade-offs",
            "Retrospective exploratory only · global threshold · native support · axes keep coverage and burden separate",
            "Sumber: MASTER-METRICS.csv · position is not a ranking or production claim.",
            count=1, height=5.8,
        )
        ax = axes[0]
        short_labels = {
            "M00_R0_residual": "R0 (k=1)", "M00_R0_residual_k3": "R0 (k=3)",
            "M01_R2_residual": "R2 (k=1)", "M01_R2_residual_k3": "R2 (k=3)",
            "M04_IF_R2_k3": "IF + R2", "M05_LOF_R2_k3": "LOF + R2", "M07_M06_k3": "IF + LOF + R2",
        }
        offsets = {
            "M00_R0_residual": (8, 8),
            "M00_R0_residual_k3": (8, 8),
            "M01_R2_residual": (-48, -14),
            "M01_R2_residual_k3": (-58, -22),
            "M04_IF_R2_k3": (-42, 16),
            "M05_LOF_R2_k3": (10, -18),
            "M07_M06_k3": (10, 14),
        }
        for row in e.retrospective:
            model = row["model"]
            x = number(row, "non_event_alarm_episodes_per_observed_day")
            y = number(row, "macro_event_coverage_eligible") * 100
            is_selected = model == "M01_R2_residual_k3"
            ax.scatter(
                x,
                y,
                s=118 if is_selected else (48 if model == "M04_IF_R2_k3" else 70),
                color=MODEL_COLORS.get(model, TEAL),
                edgecolor=NAVY if is_selected else "white",
                linewidth=1.3 if is_selected else 1.1,
                zorder=2 if is_selected else 4 if model == "M04_IF_R2_k3" else 3,
            )
            dx, dy = offsets.get(model, (6, 6))
            ax.annotate(
                short_labels.get(model, LABELS.get(model, model)),
                (x, y),
                xytext=(dx, dy),
                textcoords="offset points",
                fontsize=8.5,
                weight="bold" if is_selected else "normal",
                color=NAVY,
                arrowprops={"arrowstyle": "-", "color": SILVER, "lw": 0.8},
            )
        ax.set_xlabel("Episode non-event / hari observasi")
        ax.set_ylabel("Macro event coverage (% eligible windows)")
        ax.set_title("Coverage vs alarm burden", loc="left", pad=12, fontsize=12)
        ax.xaxis.grid(True, color=SILVER, alpha=.75)
        ax.yaxis.grid(True, color=SILVER, alpha=.75)
        ax.set_axisbelow(True)
        ax.tick_params(length=0)
        return fig


FIGURES: dict[str, Callable[[Evidence], Figure]] = {
    "01_dataset_split": dataset, "02_baseline_comparison": baselines,
    "03_persistence_tradeoff": persistence, "04_event_evidence": events,
    "05_context_recovery": recovery, "06_model_tradeoffs": tradeoffs,
}


def export_figures(e: Evidence, directory: Path, on_complete: Callable[[str], None] | None = None) -> list[Path]:
    directory.mkdir(parents=True, exist_ok=False)
    paths: list[Path] = []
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
