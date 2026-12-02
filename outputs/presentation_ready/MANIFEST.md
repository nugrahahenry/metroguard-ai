# Presentation Evidence Pack Manifest — MetroGuard AI

Seluruh artefak terverifikasi dari dataset aktual MetroPT-3 (`SHA256: db30ccb4...e24`). Diagram ilustrasi dipisahkan secara eksplisit di `diagrams/`.

## Pemetaan Kebutuhan Presentasi -> File Terverifikasi
| Topik Slide / Bukti | File Visual / Tabel | Experiment ID & Scope | Interpretasi & Batasan |
|---|---|---|---|
| Dataset audit & gap | `figures_phase1_4/audit-window.png`, `figures_rm1_actual/gap-availability-timeline.png` | Phase 1.4 (`run_001`) · Actual audit | `251.847` window layak, `363` gap `>15s`, `54.240` menit kosong. Tidak ada interpolasi melewati gap. |
| Statistik & korelasi sensor | `figures_phase1_4/train-correlation.png`, `tables/phase1_4_train-sensor-describe.csv` | Phase 1.4 (`run_001`) · Training only | Korelasi Pearson training-only; korelasi bukan kausalitas. |
| Siklus & distribusi state APU | `figures_rm1_actual/compressor-operating-cycle.png`, `figures_phase1_4/train-state.png` | Phase 1.4 (`run_001`) · Training only | State berasal dari heuristik `Motor_current`, bukan label mesin PLC. |
| Recovery bersyarat state & R0-R2 | `figures_phase1_4/train-recovery.png`, `figures_phase1_5/recovery-fold-errors.png`, `figures_phase1_6/dev-recovery-isolation.png` | Phase 1.4, 1.5, 1.6 (`dev_run_001`) · Dev only | `R2` menurunkan MAE vs `R0` pada Fold B & F1-F3/CAL; Fold A menunjukkan bias `-1.176 bar/min` di `loaded`. |
| Diagram formulasi metode | `diagrams/method-formulation-diagram.png` | **Illustrative Diagram** | Diagram alur konseptual; bukan plot data empiris. |
| Perbandingan baseline (RM2) | `figures_phase1_4/ablation-summary.png`, `figures_phase1_4/event-coverage.png`, `figures_phase1_4/event-delay.png` | Phase 1.4 (`run_001`) · Reviewed benchmark | `E00` 2/4, `E01_IF` 2/4, `E02_LOF` 1/4 pada `158.852` window review. |
| Trade-off & kontrol persistensi (RM3) | `figures_phase1_4/persistence-effect.png`, `figures_phase1_6/retro-tradeoff-global-vs-state.png`, `figures_phase1_6/retro-persistence-controls.png` | Phase 1.4 & 1.6 (`retrospective_exploratory_001`) | `R2` membawa recall ke 4/4; `k=3` memangkas episode di semua model namun menjatuhkan `IF_k3` (1/4) & `LOF_k3` (0/4). |
| Kontribusi komponen fusi & threshold | `figures_phase1_6/dev-effective-contribution.png`, `figures_phase1_6/dev-threshold-comparison.png` | Phase 1.6 (`dev_run_001`) · Dev only | `z_LOF` mendominasi `83.6%–93.3%` varians `M06`. |
| Replay Event 1–4 & analisis Event 4 | `figures_phase1_4/event_1-replay.png` .. `event_4-replay.png`, `tables/phase1_4_actual-run-validation.json` | Phase 1.4 (`run_001`) · Reviewed benchmark | `E06_STRL` gagal di `event_4` (7 hit, streak maks 2); `M07_M06_k3` & `M01_R2_k3` mendeteksi 4/4 di retrospektif. |
| Kesimpulan per RM & Keterbatasan | `docs/paper_support/RESEARCH_QUESTION_TRACEABILITY.md`, `docs/paper_support/LIMITATIONS.md` | Konsolidasi Phase 1.7 | Kesimpulan sementara berbasis bukti; menunggu review Research Lead sebelum penetapan metode final. |
| Screenshot Aplikasi Workstation (Aktual) | `screenshots/01_overview_3d_asset.png` .. `screenshots/07_event_investigation.png` | Phase 2.0–2.3 · Live Replay (`phase1_4/run_001`) | Tangkapan layar aktual workstation (3D APU, 2D fallback, Historical Replay, Sensor Explorer, Recovery Analysis, Model Comparison, Event Investigation). |
