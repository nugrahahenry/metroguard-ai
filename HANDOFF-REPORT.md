# METROGUARD AI — HANDOFF REPORT (Phase 1.6 – Phase 2.3)

**Tanggal**: 2 Desember 2026  
**Working Directory**: `C:\HenryDev\1HenryDev\KecerdasanBuatan\UAS_MetroPT3`  
**Dataset Aktual**: `C:\HenryDev\1HenryDev\KecerdasanBuatan\UAS_MetroPT3\data\raw\MetroPT3(AirCompressor).csv`  
**Backup ZIPs**: `archives/MetroGuard_AI_Phase1_5_Handoff.zip`, `archives/metropt+3+dataset.zip`  
**Legacy Phase 1.1**: `legacy/phase1_1/` (terpisah dari pipeline Phase 1.5–2.3)  
**SHA-256 Dataset**: `db30ccb4ea402e3c8bf2c99db06e288d4f2a772f6928f9dbe26a920d69793e24`  

---

## 1. Pekerjaan yang Benar-Benar Selesai
1. **Audit Environment & Perbaikan Kompatibilitas Pandas 3.1**:
   - Memperbaiki error Copy-on-Write (`ValueError: assignment destination is read-only`) pada `src/phase1_5.py` baris 30 (`to_numpy(copy=True)`).
   - Memverifikasi 26/26 unit test Phase 1.2–1.5 dan `src.validate_run` pada frozen `outputs/phase1_4/run_001` (tetap utuh byte-for-byte).
2. **Phase 1.6 — Model Refinement & Validation**:
   - Mengimplementasikan `src/phase1_6.py` dengan kandidat `M00–M07`, kontrol persistensi `k=3` pada baseline & residual (`M00_k3..M05_k3`), isolasi konteks recovery (`R_global` vs `R0_state` vs `R1_pressure` vs `R2_phase`), serta komparasi threshold `global` vs `state_conditioned` (P99.5, min `1.000` calibration window per state, fallback ke global).
   - Menjalankan **Development-Only Validation** (`outputs/phase1_6/dev_run_001/`) pada Fold A (40/20/20) dan Fold B (60/20/20) dengan eksklusi raw timestamp `>= 2020-04-18 00:00:00` sebelum feature engineering.
   - Menjalankan **Retrospective Exploratory Benchmark** satu kali tanpa tuning (`outputs/phase1_6/retrospective_exploratory_001/`) sesuai protokol pra-deklarasi (`configs/phase1_6_retrospective.yaml`).
   - Merender figur 2D Porto Rail Intelligence V1.0 (`src/visualize_phase1_6.py`, PNG 300 DPI + SVG).
3. **Phase 1.7 — Scientific Consolidation**:
   - Membuat 13 dokumen akademik di `docs/paper_support/` termasuk `RESEARCH_QUESTION_TRACEABILITY.md`, `LIMITATIONS.md`, `MATHEMATICAL_FORMULATION.md`, `PSEUDOCODE.md`, dan `RESULTS_AND_DISCUSSION_NOTES.md`.
   - Membangun `outputs/presentation_ready/` (`src/build_presentation_pack.py`) berisi figur terverifikasi, tabel ringkasan, grafik siklus kompresor & gap aktual (`figures_rm1_actual/`), diagram formulasi ilustratif terpisah (`diagrams/`), dan `MANIFEST.md`.
4. **Phase 2.0 — Historical Replay Engine & Data API**:
   - Membangun cache SQLite precomputed `outputs/phase2_cache/metroguard_replay.sqlite` (`158.852` review windows, `1.111.964` baris skor model beku) via `src/build_replay_cache.py`.
   - Mengimplementasikan FastAPI server (`src/api_server.py`) yang melayani endpoint overview, replay kausal (tidak pernah membocorkan status alarm di atas `cursor_idx`), sensor explorer, recovery analysis, model comparison, dan event investigation.
5. **Phase 2.1–2.2 — Enterprise Workstation UI & Interactive 3D Asset Inspection**:
   - Membangun aplikasi React + TypeScript + Vite + Plotly + Three.js (`frontend/`) berdesain **Porto Rail Intelligence V1.0** (`#102537` Railway Navy, `#F5C400` Metro Yellow, `#00A9D6` Telemetry Cyan).
   - Menyediakan 7 halaman navigasi lengkap, shared playback clock, model selector, event quick-jump, model 3D kereta silver-kuning dengan 6 modul APU interaktif + smooth camera transition + 2D schematic fallback.
6. **Phase 2.3 — Integration & System Testing**:
   - 35/35 Python unit tests lulus (`tests/test_phase1_2.py`, `test_phase1_3.py`, `test_phase1_5.py`, `test_phase1_6.py`, `test_api_server.py`).
   - Uji latensi API (`8.98 ms` – `145.21 ms`), build produksi TypeScript+Vite (`tsc -b && vite build`), serta uji E2E Playwright (`frontend/tests/e2e_workstation.mjs`) dengan **0 console/page errors** dan 7 screenshot aktual di `outputs/presentation_ready/screenshots/`.

---

## 2. File yang Dibuat atau Diubah
- **Diperbaiki**: `src/phase1_5.py` (kompatibilitas pandas 3.1 `copy=True`).
- **Config baru**: `configs/phase1_6_dev.yaml`, `configs/phase1_6_retrospective.yaml`.
- **Pipeline & Visualisasi baru**: `src/phase1_6.py`, `src/visualize_phase1_6.py`, `src/build_presentation_pack.py`, `src/build_replay_cache.py`, `src/api_server.py`.
- **Unit Test & E2E baru**: `tests/test_phase1_6.py`, `tests/test_api_server.py`, `frontend/tests/e2e_workstation.mjs`.
- **Dokumentasi**: `docs/PHASE1_6-RESEARCH-LOG.md`, 13 file di `docs/paper_support/*.md`, `outputs/presentation_ready/MANIFEST.md`, `.gitignore`, `HANDOFF-REPORT.md`.
- **Frontend (`frontend/`)**: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/tokens.ts`, `src/types.ts`, `src/api.ts`, `src/index.css`, `src/plotly.d.ts`, `src/components/*`, `src/views/*`, `src/App.tsx`, `src/main.tsx`.

---

## 3. Perintah yang Dijalankan
```powershell
$py = "C:\HenryDev\1HenryDev\KecerdasanBuatan\App\TIF16_PythonEnv\Scripts\python.exe"
$csv = "C:\HenryDev\1HenryDev\KecerdasanBuatan\UAS_MetroPT3\data\raw\MetroPT3(AirCompressor).csv"

& $py -m unittest discover -s tests -v
& $py -m src.validate_run outputs/phase1_4/run_001
& $py -m src.phase1_6 --mode dev --raw $csv --dev-out outputs/phase1_6/dev_run_001
& $py -m src.phase1_6 --mode retrospective --raw $csv --retro-out outputs/phase1_6/retrospective_exploratory_001
& $py -m src.visualize_phase1_6 --dev outputs/phase1_6/dev_run_001 --retro outputs/phase1_6/retrospective_exploratory_001
& $py -m src.build_presentation_pack
& $py -m src.build_replay_cache
& $py -m uvicorn src.api_server:app --host 127.0.0.1 --port 8000
cd frontend; npm install; npm run build; node tests/e2e_workstation.mjs
```

---

## 4. Hasil Eksperimen Aktual & Jawaban Sementara RM1–RM3

### RM1 — Karakteristik Sensor & Pola Operasional APU
- `1.516.948` baris raw (`0` duplikat, `0` sel sensor hilang), median interval `10.0 s`, `363` gap `> 15 s`, `251.847` window 60 s layak (`54.240` menit kosong).
- Distribusi state training (`450.279` baris): `off` (`282.733` / `62.79%`), `offloaded` (`120.732` / `26.81%`), `loaded` (`46.808` / `10.40%`), `starting` (`6` baris).
- Laju pemulihan tekanan bersyarat state (`R0`): `loaded` `+0.984 bar/min`, `offloaded` `-0.084 bar/min`, `off` `-0.060 bar/min`.

### RM2 — Kemampuan Baseline (`E00_rule`, `E01_IF`, `E02_LOF`)
- Pada `158.852` review windows beku Phase 1.4:
  - `E00_rule`: `2/4` event (`event_3`, `event_4`), macro coverage `8.40%`, median delay `1097.5 m`, `0.936` ep/hari.
  - `E01_IF`: `2/4` event, macro coverage `4.35%`, median delay `144.0 m`, `9.450` ep/hari.
  - `E02_LOF`: `1/4` event (`event_3`), macro coverage `0.02%`, median delay `1752.0 m`, `6.709` ep/hari.

### RM3 — Pengaruh Konteks Operasional, Residual Recovery (`R0` vs `R2`), & Persistensi (`k=3`)
- **Isolasi Konteks Recovery (`dev_run_001`)**: Pada Fold B (60/20/20, `89.232` pairs), `R0_state` (`MAE 0.0862`) memangkas MAE `17.8%` dibanding `R_global` (`0.1049`), dan `R1`/`R2` (`0.0750`/`0.0766`) menekan MAE lebih lanjut `11.2%–12.9%`. Pada Fold A (40/20/20, `88.571` pairs), pergeseran distribusi `loaded` (`median bias -1.176 bar/min`) membuat `R_global` (`0.1053`) tampak lebih rendah dari `R0`/`R2` (`0.1341`/`0.1415`).
- **Residual `R2_phase` pada Retrospective Exploratory (Global P99.5, zero tuning)**:
  - `M01_R2_residual` (`k=1`): `4/4` event, macro coverage `56.63%` (vs `M00_R0_residual` `6.03%`), median delay `6.0 m` (vs `12.5 m`), `2.966` ep/hari.
  - `M01_R2_residual_k3`: `4/4` event, macro coverage `34.95%`, median delay `22.5 m`, `0.477` ep/hari (`51` episode).
  - `M04_IF_R2_k3`: `4/4` event, macro coverage `34.97%`, median delay `22.5 m`, `0.477` ep/hari.
  - `M07_M06_k3` (`IF+LOF+R2`, `k=3`): `4/4` event (termasuk `event_4` dengan 31 hit / `11.57%` coverage), macro coverage `36.32%`, median delay `13.5 m`, `0.683` ep/hari (`73` episode).
- **Kontrol Persistensi pada Baseline**: `k=3` menekan alarm non-event di seluruh detektor, namun membuat `M02_IF_k3` turun ke `1/4` event dan `M03_LOF_k3` kolaps ke `0/4` event. Hanya detektor dengan komponen `R2_phase` yang bertahan di `4/4` event saat `k=3`.
- **Threshold Global vs State-Conditioned**: State-conditioned P99.5 tanpa persistensi memicu lonjakan alarm di state tenang (`M01_R2_residual`: `30.925` ep/hari vs `2.966` global). Dengan `k=3`, `M07_M06_k3` state-conditioned turun ke `0.533` ep/hari (`4/4` event, `21.70%` coverage).
- **Dominasi Varians Fusi `M06`**: `z_LOF` menyumbang `83.59%–93.25%` varians `M06` di development (`retro_review`: `88.97%`), sedangkan `z_IF` hanya `1.20%–2.71%`.

---

## 5. Bukti File, Pengujian, Keputusan, & Keterbatasan
- **Bukti utama**: `outputs/phase1_4/run_001/*`, `outputs/phase1_5/run_001/*`, `outputs/phase1_6/dev_run_001/*`, `outputs/phase1_6/retrospective_exploratory_001/*`, `docs/paper_support/*`, `outputs/presentation_ready/*`.
- **Hasil Pengujian**:
  - Python `unittest`: `35/35 OK` (`8.67s`).
  - `tsc -b && vite build`: `OK` (`0` errors).
  - Playwright E2E (`e2e_workstation.mjs`): `PASS` seluruh 7 halaman, kontrol replay, 3D & 2D fallback, timestamp invariance saat memilih komponen APU, dan `0` console/page errors.
- **Keputusan Engineering**:
  - Replay dashboard menggunakan frozen Phase 1.4 (`outputs/phase1_4/run_001/`) agar tidak mengubah hasil penelitian yang dibekukan; hasil Phase 1.6 disajikan dengan pemisahan scope eksplisit (`development_only` vs `retrospective_exploratory`).
  - Penetapan metode final (`M01_R2_k3` vs `M04_IF_R2_k3` vs `M07_M06_k3` / perbaikan bobot fusi) ditahan untuk review Research Lead.
- **Keterbatasan & Blocker**:
  - Lihat `docs/paper_support/LIMITATIONS.md`.
  - **Catatan Subagent Browser**: `browser` subagent sempat terkena `RESOURCE_EXHAUSTED (429)`, sehingga verifikasi visual & screenshot aktual dijalankan langsung via Playwright headless Chromium lokal (`frontend/tests/e2e_workstation.mjs`).
  - **Checkpoint Git**: Direktori kerja saat ini belum memiliki `.git` repository maupun remote; `.gitignore` sudah disiapkan agar file raw dan trace `> 20 MB` tidak ikut ter-commit saat push.

---

## 6. Materi Siap Presentasi & Bagian Paper yang Perlu Diperbarui
- **Siap Presentasi**: Seluruh grafik 300 DPI + SVG + tabel + 7 screenshot aplikasi ada di `outputs/presentation_ready/` dengan indeks `outputs/presentation_ready/MANIFEST.md`.
- **Sinkronisasi Paper (Pasca-Presentasi)**: Bab III–IV dapat langsung merujuk ke 13 dokumen di `docs/paper_support/`, khususnya `RESEARCH_QUESTION_TRACEABILITY.md`, `RESULTS_AND_DISCUSSION_NOTES.md`, dan `LIMITATIONS.md`.
