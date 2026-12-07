"""Readable, non-interactive output and portable Rich terminal presentation."""
from __future__ import annotations
from collections.abc import Sequence
from .evidence import Evidence, LABELS, SOURCES, number

LIMITATIONS = (
    "Evaluasi retrospektif eksploratif pada empat event yang sudah ditinjau; bukan validasi independen.",
    "Alarm non-event bukan false positive terverifikasi; tidak ada label normal terverifikasi di luar event.",
    "Operating state adalah inferensi arus motor, bukan log PLC. Unknown bukan kondisi normal.",
    "R2 tidak selalu memperbaiki MAE; efek event R_global dan R1 belum diisolasi sepenuhnya.",
    "Deteksi anomali bukan prediksi kegagalan. Kandidat tidak dinyatakan siap produksi.",
    "Validasi studio memeriksa artefak dan agregat, bukan menjalankan ulang pipeline dari dataset mentah.",
)


def metric_rows(e: Evidence):
    s = e.selected
    return [
        ("Reported event terdeteksi", f"{s['detected_events']}/{s['observable_events']}"),
        ("Macro event coverage", f"{number(s,'macro_event_coverage_eligible'):.2%}"),
        ("Micro event coverage", f"{number(s,'micro_event_coverage_eligible'):.2%}"),
        ("Median / max delay", f"{number(s,'median_detection_delay_minutes'):g} / {number(s,'max_detection_delay_minutes'):g} menit"),
        ("Episode non-event", str(s["non_event_alarm_episodes"])),
        ("Episode per hari observasi", f"{number(s,'non_event_alarm_episodes_per_observed_day'):.3f}"),
        ("Durasi alarm non-event", f"{number(s,'non_event_alarm_duration_minutes'):g} menit"),
        ("Eligible / supported / unknown", " / ".join(f"{number(s,k):,.0f}" for k in ("eligible_windows","supported_windows","unknown_windows"))),
        ("Threshold / persistence", f"{number(s,'threshold_value'):.5f} bar/min / k={s['persistence_k']}"),
        ("Pengurangan episode vs R2 k=1", f"{e.reduction:.2%}"),
    ]


def model_rows(rows):
    return [(LABELS[r['model']], f"{r['detected_events']}/{r['observable_events']}",
             f"{number(r,'macro_event_coverage_eligible'):.2%}",
             f"{number(r,'median_detection_delay_minutes'):g}",
             str(r['non_event_alarm_episodes']),
             f"{number(r,'non_event_alarm_episodes_per_observed_day'):.3f}") for r in rows]


def summary_markdown(e: Evidence, figure_names: Sequence[str] | None = None) -> str:
    parts = ["# MetroGuard AI — Research Output Studio", "", "Contextual Pressure Recovery + Temporal Persistence", "", "**Retrospective exploratory · Global P99.5 · Native support**", "", "| Metrik | Nilai |", "|---|---:|"]
    parts += [f"| {k} | {v} |" for k,v in metric_rows(e)]
    for title, rows in (("RM2 — Frozen Phase 1.4 / all eligible", e.baselines),("RM3 — Retrospective Phase 1.6 / global / native",e.retrospective)):
        parts += ["",f"## {title}","", "| Model | Event | Macro coverage | Median delay (min) | Episode non-event | Episode/hari |", "|---|---:|---:|---:|---:|---:|"]
        parts += ["| " + " | ".join(row) + " |" for row in model_rows(rows)]
    parts += ["", "## Hasil per event", "", "| Event | Window alarm / eligible | Coverage | Alarm pertama | Delay (menit) |", "|---|---:|---:|---|---:|"]
    parts += [f"| {r['event_id']} | {r['alarm_windows']} / {r['event_windows_eligible']} | {number(r,'event_coverage_eligible'):.2%} | {r['first_alarm']} | {r['detection_delay_minutes']} |" for r in e.events]
    parts += ["", "## Evidence sources", "", "| Path | Verified Git blob |", "|---|---|"]
    parts += [f"| `{path}` | `{sha}` |" for path, sha in SOURCES.values()]
    if figure_names:
        parts += ["", "## Generated figures", ""] + [f"- `{name}`" for name in figure_names]
    parts += ["", "## Keterbatasan"] + [f"- {v}" for v in LIMITATIONS]
    return "\n".join(parts) + "\n"


def print_report(e: Evidence, plain: bool = False) -> None:
    if not plain:
        try:
            from rich.console import Console
            from rich.panel import Panel
            from rich.table import Table
        except ImportError:
            plain = True
    if plain:
        print(summary_markdown(e))
        return
    console = Console()
    console.print(Panel("[bold]METROGUARD AI[/bold]\nResearch Output Studio | frozen evidence only", border_style="cyan"))
    t = Table(title="Selected demonstration candidate — retrospective, global, native", header_style="bold cyan")
    t.add_column("Metrik")
    t.add_column("Nilai", justify="right")
    for row in metric_rows(e): t.add_row(*row)
    console.print(t)
    for title, rows in (("RM2 | Frozen Phase 1.4", e.baselines), ("RM3 | Retrospective Phase 1.6", e.retrospective)):
        t = Table(title=title, header_style="bold cyan")
        for i, label in enumerate(("Model","Event","Coverage","Delay (m)","Episode","Ep/hari")):
            t.add_column(label, justify="left" if i == 0 else "right")
        for row in model_rows(rows): t.add_row(*row)
        console.print(t)
    events = Table(title="Event evidence | candidate M01_R2_residual_k3", header_style="bold cyan")
    for label in ("Event", "Alarm windows", "Coverage", "First alarm", "Delay (min)"):
        events.add_column(label, justify="left" if label in ("Event", "First alarm") else "right")
    for row in e.events:
        events.add_row(
            row["event_id"].replace("event_", "Event "),
            f"{row['alarm_windows']} / {row['event_windows_eligible']}",
            f"{number(row, 'event_coverage_eligible'):.2%}",
            row["first_alarm"],
            f"{number(row, 'detection_delay_minutes'):g}",
        )
    console.print(events)
    source_table = Table(title="Verified evidence sources", header_style="bold cyan")
    source_table.add_column("Path")
    source_table.add_column("Git blob")
    for path, sha in SOURCES.values():
        source_table.add_row(path, sha)
    console.print(source_table)
    console.print(Panel("\n".join("• " + line for line in LIMITATIONS), title="Scientific limitations", border_style="yellow"))
