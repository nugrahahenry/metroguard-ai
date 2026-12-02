"""Render report from CSV, never from hard-coded metrics."""
from pathlib import Path
import pandas as pd

def render_report(out):
    out=Path(out)
    c=pd.read_csv(out/'baseline-comparison.csv'); e=pd.read_csv(out/'baseline-event-results.csv')
    def fmt(x): return 'N/A' if pd.isna(x) else f'{x:.4f}'
    lines=['# Phase 1.2 — hasil rerun','', 'Benchmark empat event telah diperiksa pada Phase 1.1; bukan test yang belum pernah dilihat. Alarm non-event bukan false positive terverifikasi. Delay dihitung dari onset, bukan lead time.','', '| Model | Event terdeteksi/terobservasi | Mean coverage (%) | Median delay (menit) | Episode non-event/observed day | Runtime (s) |','|---|---:|---:|---:|---:|---:|']
    for r in c.itertuples():
        lines.append(f'| {r.model} | {r.detected_events}/{r.observable_events} | {fmt(r.mean_event_coverage*100)} | {fmt(r.median_detection_delay_minutes)} | {fmt(r.non_event_alarm_episodes_per_observed_day)} | {fmt(r.runtime_seconds)} |')
    lines+=['','## Per event','','| Model | Event | Window | Alarm | Coverage (%) | Delay (menit) |','|---|---|---:|---:|---:|---:|']
    for r in e.itertuples(): lines.append(f'| {r.model} | {r.event_id} | {r.event_windows} | {r.alarm_windows} | {fmt(r.event_coverage*100)} | {fmt(r.detection_delay_minutes)} |')
    lines+=['','Lihat protocol.json untuk konfigurasi, fingerprint data, split dan audit exposure. Hasil bukan bukti novelty STRL.']
    (out/'REPORT.md').write_text('\n'.join(lines)+'\n',encoding='utf-8')
