# METROGUARD AI — HANDOFF REPORT (SCIENTIFIC & FUNCTIONAL FREEZE GATE)

**Tanggal**: 3 Desember 2026  
**Baseline `main`**: `860667a2bd4c28c3d50e014f621dd84f3602e682`  
**Branch Koreksi**: `feat/scientific-freeze-gate`  
**Approved Freeze Implementation Commit SHA**: `7d4751df103e91296b74a35010b721c9a47fabf5` (di atas `83672d94e93c30093b75bde52e7cd6cf77c445e2`)  
**Target Presentasi**: 4 Desember 2026

---

## 1. Scientific Verdict
**APPROVED FOR SCIENTIFIC FREEZE (Conditional Position Preserved):**
- **`M01_R2_residual_k3`** (*Contextual Pressure Recovery + Temporal Persistence*) dikunci sebagai **selected demonstration candidate** dari evaluasi retrospektif eksploratif Phase 1.6 (`global` `P99.5` threshold = `0.961340000000002`, `k=3`).
- Status ilmiah tetap eksplisit: **selected demonstration candidate pada retrospective exploratory benchmark** (4 event yang telah diinspeksi), **bukan** *independently validated final production model*.
- Model pembanding (`M00`, `M04_IF_R2_k3`, `M05`, `M07_M06_k3`, `Rule-Based Detection` / `E00_rule`, `Isolation Forest` / `E01_IF`, `Local Outlier Factor` / `E02_LOF`, `E03_residual`–`E05_IF_LOF_residual`, dan *legacy hybrid candidate* `E06_STRL`) dipertahankan utuh tanpa tuning ulang atau perubahan benchmark historis.
- Seluruh artefak ilmiah, formulasi matematis (`MATHEMATICAL_FORMULATION.md` koreksi recurrence $h_w = 1$ saat segmen baru melampaui threshold), pseudocode, diagram arsitektur (`method-formulation-diagram.png/svg` menempatkan `M01_R2_residual_k3` sebagai alur utama dan `IF`/`LOF` sebagai comparator non-wajib), notebook presentasi, dan UI copy kini konsisten 100%.

---

## 2. Verified Metrics (`M01_R2_residual_k3` — Recomputed Live from Evidence)
Diverifikasi oleh [src/scientific_freeze.py](src/scientific_freeze.py) terhadap `data/raw/MetroPT3(AirCompressor).csv` (`SHA256 = db30ccb4ea402e3c8bf2c99db06e288d4f2a772f6928f9dbe26a920d69793e24`), `window-scores.csv`, `retrospective-model-comparison.csv`, `retrospective-event-results.csv`, dan SQLite cache:

| Metrik | Nilai Eksak Terverifikasi | Pembulatan Presentasi |
|---|---:|---:|
| Detected Events | `4 / 4` | **4 / 4** |
| Macro Event Coverage (Eligible) | `34.9511075631%` | **34.95%** |
| Micro Event Coverage (Eligible) | `31.1995153473%` | **31.20%** |
| Median Detection Delay | `22.5 minutes` | **22.5 menit** |
| Maximum Detection Delay | `32.0 minutes` | **32 menit** |
| Event Delays (`E1 / E2 / E3 / E4`) | `27 / 0 / 18 / 32 minutes` | **27m / 0m / 18m / 32m** |
| First Alarms (`E1`–`E4`) | `2020-04-18 00:27:00`, `2020-05-29 23:30:00`, `2020-06-05 10:18:00`, `2020-07-15 15:02:00` | Terverifikasi di SQLite & API |
| Non-Event Alarm Episodes | `51` | **51 episode** |
| Episodes / Eligible Observed Day | `0.4772022846` | **0.48 / hari** |
| Non-Event Alarm Duration | `275.0 minutes` | **275 menit** |
| Eligible / Supported / Unknown Windows | `158,852 / 158,808 / 44` | **158,852 / 158,808 / 44** |
| Global Threshold (`Q_0.995` calibration) | `0.961340000000002` | **0.9613** |

---

## 3. Functional Verdict
**ALL 7 WORKSTATION MODULES VERIFIED — `Observe → Detect → Understand → Investigate → Decide`:**
1. Seluruh 7 halaman (`Overview`, `Historical Replay`, `Sensor Explorer`, `Operating State`, `Recovery Analysis`, `Model Comparison`, `Event Investigation`) memuat bersih tanpa console/page errors di `1440x900` & `1920x1080`.
2. Seluruh 10 model terdaftar bekerja dengan `M01_R2_residual_k3` sebagai default; strict confirmed snapshot (`confirmedReplay`) mencegah stale display selama delayed response & rapid switching.
3. **Jump to First Alarm + Missed Event Handling**: Tersedia aksi fungsional `First Alarm (+XXm)` pada `OverviewView` dan `EventInvestigationView` memakai `first_alarm_idx` terverifikasi SQLite, serta penanganan eksplisit `Missed — No Alarm` / badge `Missed (E06_STRL) — No First Alarm` untuk event yang terlewat.
4. **Recovery Analysis Audit (`RecoveryAnalysisView.tsx`)**: Kini dipisahkan tegas menjadi **Section A (Confirmed Replay Cursor Recovery Evidence)** untuk model `R2`/`R0`/`none` dan **Section B (Static Pre-Event Research Benchmarks · NOT Live Cursor Telemetry)**.
5. **Window Operating State Descriptions**: `OperatingStateView.tsx` & `tokens.ts` diselaraskan dengan `src/phase1_6.py` (`window_state` adalah modus state sampel mentah dalam window 60 s dengan tie-break sampel terakhir, bukan threshold `Motor_current_mean`).

---

## 4. Changed & Added Files (Commit `83672d94e93c30093b75bde52e7cd6cf77c445e2` + Handoff)
- **Pipeline, API & Presentation Pack**:
  - `src/scientific_freeze.py` *(baru)* — Rekalkulasi & verifikasi ilmiah independen + generator freeze.
  - `src/api_server.py` — Penambahan `first_alarm_idx` berbasis SQLite pada `/api/events` & `/api/events/{event_id}`.
  - `src/build_presentation_pack.py` — Pembaruan `_render_illustrative_diagram()` untuk menempatkan `M01_R2_residual_k3` sebagai alur utama (IF/LOF sebagai comparator opsional).
- **Frontend Functional Gate**:
  - `frontend/src/App.tsx`, `frontend/src/tokens.ts`, `frontend/src/views/OverviewView.tsx`, `frontend/src/views/EventInvestigationView.tsx`, `frontend/src/views/RecoveryAnalysisView.tsx`, `frontend/src/views/OperatingStateView.tsx`, `frontend/tests/e2e_workstation.mjs`, `frontend/tsconfig.tsbuildinfo`.
- **Scientific Documentation & Notebook**:
  - `docs/paper_support/MATHEMATICAL_FORMULATION.md`, `PSEUDOCODE.md`, `PROPOSED_METHOD.md`, `PREPROCESSING_AND_FEATURES.md`, `BASELINE_MODELS.md`, `RESEARCH_QUESTION_TRACEABILITY.md`, `RESULTS_AND_DISCUSSION_NOTES.md`, `docs/PHASE1_6-RESEARCH-LOG.md`, `README.md`, `outputs/presentation_ready/RESEARCH_CONCLUSIONS_RM1_RM3.md`, `outputs/presentation_ready/diagrams/method-formulation-diagram.{png,svg}`, `notebooks/MetroGuard_Phase2_4_Presentation.ipynb` *(re-executed)*.
- **Evidence Freeze Artifacts & Isolated Verification Outputs (`outputs/scientific_freeze/`)**:
  - `MASTER-METRICS.csv`, `EVENT-RESULTS.csv`, `MODEL-CONFIGURATION.json`, `EVIDENCE-MANIFEST.json`, `SCIENTIFIC-FREEZE.md`, `PRESENTATION-HANDOFF.md`, `method-formulation-diagram.{png,svg}`, `unit-test-log.txt`, `phase2_4-validation-log.txt`, `e2e-test-log.txt`, `screenshots/01`–`08`.
- **Tests**:
  - `tests/test_phase2_4.py`, `tests/test_api_server.py`.

---

## 5. Test Results
| Gate Check | Perintah | Hasil Aktual | Log / Bukti |
|---|---|---|---|
| Independent Scientific Recomputation | `python -m src.scientific_freeze` | **PASS** (0 mismatch) | `outputs/scientific_freeze/SCIENTIFIC-FREEZE.md` |
| Python Unit & Consistency Suite | `python -m unittest discover -s tests -v` | **42/42 OK** (`29.776s`, commit `7d4751d`) | `outputs/scientific_freeze/unit-test-log.txt` |
| Phase 2.4 Scientific Validation | `python -m src.phase2_4 --plain` | **PASS** (`46.27s`) | `outputs/scientific_freeze/phase2_4-validation-log.txt` |
| Executed Presentation Notebook | `jupyter nbconvert --execute --inplace` | **PASS** (exit `0`) | `notebooks/MetroGuard_Phase2_4_Presentation.ipynb` |
| TypeScript + Vite Build | `npm run build` | **PASS** (`0` TS errors, `16.63s`) | Build exit `0` |
| Playwright E2E (`1440x900` & `1920x1080`) | `METROGUARD_URL=http://127.0.0.1:8001 node tests/e2e_workstation.mjs` | **PASS** (`0` errors, commit `7d4751d`) | `outputs/scientific_freeze/e2e-test-log.txt` & `outputs/scientific_freeze/screenshots/` |

---

## 6. Remaining Limitations & Presentation Readiness
- **Limitations (Mandatory Disclaimer)**: Tidak ada label normal terverifikasi di luar 4 event; evaluasi 4 event bersifat retrospektif eksploratif; label state memakai heuristik `Motor_current` (`window_state` = modus sampel mentah); `starting` hanya punya 6 baris training; efek event-level individual `R_global` dan `R1` belum diisolasi terpisah; `R2` tidak selalu unggul MAE di semua fold dev (Fold A shift); `z_LOF` variance dominance tidak diklaim sebagai bukti kausal mekanistik tunggal delay Event 4; deteksi anomali bukan prediksi kegagalan.
- **Presentation Readiness**: **READY** untuk presentasi **4 Desember 2026** menggunakan bukti terkurasi pada `outputs/scientific_freeze/PRESENTATION-HANDOFF.md`, `outputs/presentation_ready/`, dan aplikasi workstation.
- **Next Gate**: Branch `feat/scientific-freeze-gate` & tag `checkpoint-scientific-freeze` siap di-review dan disetujui Research Lead sebelum merge ke `main` atau memulai Phase 2.6.
