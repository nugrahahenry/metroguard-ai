# MetroGuard AI — Submission Manifest

**Repositori:** `UAS_MetroPT3`
**Scientific Freeze Commit (Immutable):** `d721d17c486b94ea9ce791da7ceb5fa9c204a836` (`release-scientific-freeze`)
**Aplikasi & Koreksi Terverifikasi Sebelum Gate:** `7e0718fa82ce8f5d3b18aa43f954d4cf2335946f` (`fix(release): align APU visualization and frozen research evidence`)
**Perubahan Lokal Hasil Gate (siap di-commit):** `frontend/src/components/PlotlyChart.tsx`, `frontend/src/views/OperatingStateView.tsx`, beserta folder `outputs/final_submission/`

---

## 1. Inventaris Kelengkapan Repositori

| Komponen | Lokasi | Status Kelengkapan | Keterangan |
|---|---|---|---|
| **Source Kode Backend & Pipeline** | `src/` (`phase1_2.py`, `phase1_3.py`, `phase1_4.py`, `phase1_5.py`, `phase1_6.py`, `phase2_4.py`, `api_server.py`, `scientific_freeze.py`, `model_registry.py`) | Lengkap | Pipeline kausal terisolasi & API FastAPI. |
| **Aplikasi Frontend Workstation** | `frontend/` (`src/`, `dist/`, `tests/`) | Lengkap & Terbangun | Bundle produksi dibangun ulang (`vite build`, `23.73s`). |
| **Research Output Studio** | `research_studio/` | Lengkap | Verifikasi integritas beku + ekspor gambar 300 DPI/SVG. |
| **Konfigurasi** | `configs/` (`failure-events.yaml`, token desain) | Lengkap & Beku | Tidak dimodifikasi selama gerbang final. |
| **Dataset Mentah (Non-Git)** | `data/raw/MetroPT3(AirCompressor).csv` | Ada & Terverifikasi | `1,516,948` baris data; SHA-256 `db30ccb4ea402e3c8bf2c99db06e288d4f2a772f6928f9dbe26a920d69793e24`. |
| **Cache Replay SQLite** | `outputs/phase2_cache/metroguard_replay.sqlite` | Ada & Terverifikasi | `158,852` window review untuk 10 model. |
| **Artefak Scientific Freeze** | `outputs/scientific_freeze/`, `outputs/phase1_4..1_6/`, `outputs/presentation_ready/` | Utuh & Terverifikasi | 0 selisih pada `git diff --exit-code`. |
| **Notebook Penelitian** | `notebooks/` (`Phase1_5`, `Phase1_6_Consolidation`, `Phase2_4_Presentation`) | Lengkap & Portabel | Salinan hasil clean execution tersimpan di `outputs/final_submission/notebooks/`. |
| **Dokumentasi & Media** | `README.md`, `requirements.txt`, `scripts/`, `docs/media/` | Lengkap | Metrik `MASTER-METRICS.csv` & foto/video APU atap selaras. |

---

## 2. Daftar Berkas di `outputs/final_submission/`

- **Laporan Utama:**
  - `outputs/final_submission/FINAL-VALIDATION-REPORT.md`
  - `outputs/final_submission/SCIENTIFIC-PARITY-REPORT.md`
  - `outputs/final_submission/NOTEBOOK-EXECUTION-REPORT.md`
  - `outputs/final_submission/FUNCTIONAL-ACCEPTANCE-REPORT.md`
  - `outputs/final_submission/SUBMISSION-MANIFEST.md`
  - `outputs/final_submission/RUN-INSTRUCTIONS.md`
  - `outputs/final_submission/PAPER-BAB4-LAMPIRAN-HANDOFF.md`
- **Notebook Hasil Clean Execution (`outputs/final_submission/notebooks/`):**
  - `MetroGuard_Phase1_6_Consolidation.ipynb`
  - `MetroGuard_Phase2_4_Presentation.ipynb`
- **Log Pengujian Aktual (`outputs/final_submission/logs/`):**
  - `unittest.log`, `research-studio-check.log`, `frontend-schedulers.log`
  - `scientific-parity-verification.log`, `verify-submission-run.log`
  - `notebook-execution.log`, `notebook-execution-check.log`, `notebook-portability-audit.log`
  - `pipeline-rerun.log` & `pipeline_rerun_summary/` *(ringkasan CSV/JSON hasil rerun penuh `src.phase1_6`; file trace per-window mentah >350 MB dibersihkan setelah paritas terverifikasi agar arsip ringkas)*
  - `functional-acceptance.log`, `playwright-e2e.log`, `qa-gate.log`
- **Screenshot Bukti Fungsional (`outputs/final_submission/screenshots/`):**
  - `01-overview-3d-roof-apu.png` hingga `14-dark-mode-en-engineering.png` (15 berkas PNG).
