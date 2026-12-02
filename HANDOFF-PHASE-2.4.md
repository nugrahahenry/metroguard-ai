# METROGUARD AI — HANDOFF REPORT (PHASE 2.4)

**Tanggal**: 3 Desember 2026  
**Git Branch**: `feat/phase-2-4` (bercabang dari `main` commit `b42c5d4`)  
**Working Directory Aktual**: `C:\HenryDev\1HenryDev\KecerdasanBuatan\UAS_MetroPT3`  
**Interpreter Python**: `C:\HenryDev\1HenryDev\KecerdasanBuatan\App\TIF16_PythonEnv\Scripts\python.exe` (Python `3.12.5`)  

---

## 1. Penyelesaian Kendala Environment Lokal
- **Temuan**: Menjalankan `python -m src.phase2_4` langsung dari CMD memicu Microsoft Store Python 3.13 (tanpa dependencies project), dan `src/phase2_4.py` sebelumnya berupa file kosong (0 byte).
- **Solusi**:
  - Mengidentifikasi interpreter aktif project di `C:\HenryDev\1HenryDev\KecerdasanBuatan\App\TIF16_PythonEnv\Scripts\python.exe` (`pandas 3.1.0`, `numpy 2.5.4`, `scikit-learn 1.9.1`, `fastapi 0.165.0`, `uvicorn 0.55.0`, dan menginstal `rich 15.0.0`).
  - Menyediakan script Windows otomatis (`scripts\resolve_python.bat`, `scripts\validate_phase2_4.bat/.ps1`, `scripts\start_workstation.bat/.ps1`) agar pengguna dapat menjalankan validasi dan workstation dari CMD maupun PowerShell tanpa mengingat path interpreter.

---

## 2. File yang Dibuat dan Diubah
- **Backend & Pipeline Phase 2.4**:
  - `src/model_registry.py` *(baru)* — Authoritative registry untuk `M01_R2_residual_k3` (selected demonstration candidate), `M04_IF_R2_k3` (ablation control), `M07_M06_k3` (hybrid comparison), serta `E00_rule`–`E06_STRL` (frozen Phase 1.4).
  - `src/phase2_4.py` *(diimplementasikan)* — Pipeline 5 tahap dengan output Rich + plain-text fallback, rekonstruksi `M01_R2_residual_k3` dari trace Phase 1.6 via `persistence_with_unknown()`, verifikasi paritas `R2_phase`, validasi konsistensi CSV Phase 1.6, dan migrasi atomik SQLite (`metroguard_replay.sqlite`).
  - `src/api_server.py` *(diperbarui ke v2.4.0)* — Dukungan penuh 10 model, pemisahan ketat `R2` vs `R0` vs `none`, exposure `streak` & `known`, `calendar_span_minutes`, dan `decision_context` untuk AI Decision Inspector.
- **Frontend & HCD Layer (`frontend/`)**:
  - `frontend/index.html` — Penambahan favicon SVG MetroGuard (menghilangkan 404 `/favicon.ico`).
  - `frontend/package.json` — Penambahan `playwright` sebagai devDependency portabel.
  - `frontend/src/utils.ts` *(baru)* — `formatNum()` & `formatPct()` null-safe.
  - `frontend/src/components/AIDecisionInspector.tsx` *(baru)* — Panel 6-langkah berbasis data aktual cursor replay (kondisi kompresor, laju tekanan vs referensi, skor vs threshold bar, sekuens persistensi `W1/W2/W3`, dan alasan keputusan `Simple View` vs `Engineering View`).
  - `frontend/src/components/StatusBadges.tsx`, `AssetInspector3D.tsx`, `tokens.ts`, `types.ts`, `api.ts`, `App.tsx`, dan seluruh 7 views (`OverviewView.tsx`, `ReplayView.tsx`, `SensorExplorerView.tsx`, `OperatingStateView.tsx`, `ModelComparisonView.tsx`, `EventInvestigationView.tsx`).
  - `frontend/tests/e2e_workstation.mjs` — Uji E2E portabel untuk resolusi `1440x900` dan `1920x1080`.
- **Scripts, Notebook, & Dokumentasi**:
  - `scripts/resolve_python.bat`, `scripts/validate_phase2_4.bat`, `scripts/validate_phase2_4.ps1`, `scripts/start_workstation.bat`, `scripts/start_workstation.ps1`.
  - `notebooks/MetroGuard_Phase2_4_Presentation.ipynb` *(ter-eksekusi penuh)*.
  - `docs/API-DOCUMENTATION.md`, `docs/HUMAN-CENTERED-DESIGN.md`, `CHANGELOG.md`, `HANDOFF-PHASE-2.4.md`.
- **Artefak Validasi & Screenshot (`outputs/phase2_4/`)**:
  - `outputs/phase2_4/replay-provenance-manifest.json`
  - `outputs/phase2_4/validation-report.json` & `VALIDATION-REPORT.md`
  - `outputs/phase2_4/unit-test-log.txt` & `e2e-test-log.txt`
  - `outputs/phase2_4/screenshots/` (`01`–`08`, disalin juga ke `outputs/presentation_ready/screenshots/`).

---

## 3. Hasil Validasi `M01_R2_residual_k3` (Actual Parity vs Phase 1.6 CSV)
Rekonstruksi dari `outputs/phase1_6/retrospective_exploratory_001/window-scores.csv` (`model = M01_R2_residual`, `threshold_mode = global`, `P99.5 = 0.961340000000002`, `persistence_k = 3`) tanpa training/tuning ulang:

| Metrik | Nilai Terverifikasi |
|---|---:|
| Detected events | **4 / 4** |
| Macro event coverage (eligible) | **34,9511%** |
| Micro event coverage (eligible) | **31,1995%** |
| Median detection delay | **22,5 menit** |
| Non-event alarm episodes | **51** (`0,4772` / observed day) |
| Non-event alarm duration | **275,0 menit** |
| Eligible / Supported / Unknown windows | **158.852 / 158.808 / 44** |
| Delay Event 1 / Event 2 / Event 3 / Event 4 | **27m / 0m / 18m / 32m** |
| Paritas skor `R2_phase` vs CSV `M01_R2_residual` | **Cocok dalam toleransi `< 1e-12`** |

---

## 4. Perintah & Hasil Pengujian Aktual
```powershell
& "C:\HenryDev\1HenryDev\KecerdasanBuatan\App\TIF16_PythonEnv\Scripts\python.exe" -m src.phase2_4
& "C:\HenryDev\1HenryDev\KecerdasanBuatan\App\TIF16_PythonEnv\Scripts\python.exe" -m jupyter nbconvert --to notebook --execute --inplace notebooks/MetroGuard_Phase2_4_Presentation.ipynb
cmd /c "scripts\resolve_python.bat && echo RESOLVED_OK"
& "C:\HenryDev\1HenryDev\KecerdasanBuatan\App\TIF16_PythonEnv\Scripts\python.exe" -m unittest discover -s tests -v
cd frontend; npm run build; node tests/e2e_workstation.mjs
```
- **Unit Test Python**: **41/41 OK** (`16.673s` via `scripts\validate_phase2_4.bat` — log `outputs/phase2_4/unit-test-log.txt`), meliputi `test_phase1_2`, `test_phase1_3`, `test_phase1_5`, `test_phase1_6`, `test_phase2_4`, dan `test_api_server` (termasuk audit R0 unsupported E-series vs `historical_decision`, validasi alignment DB pre-migrasi, verifikasi SHA-256 raw CSV, dan distingsi `Rule-Based Detection` vs `P99.5`).
- **Frontend Build**: `tsc -b && vite build` lulus (`0` TypeScript errors, `29.58s`).
- **Playwright E2E (`outputs/phase2_4/e2e-test-log.txt`)**: **PASS** pada resolusi **`1440x900`** dan **`1920x1080`** dengan **0 console/page errors** (termasuk regression test delayed API response + rapid switching, unknown R2/R0 gauge, negative score gauge, dan label Fixed Rule Threshold untuk `E00_rule`).
- **Launcher CMD & PowerShell**: Terverifikasi lulus via `cmd /c scripts\validate_phase2_4.bat`, `cmd /c scripts\start_workstation.bat` (`HTTP 200 OK`), dan `powershell -File scripts\start_workstation.ps1` (`HTTP 200 OK`) menggunakan `METROGUARD_NO_BROWSER=1` selama test otomatis.

---

## 5. Ringkasan Perubahan UI & Keputusan Engineering
- **Perbaikan Code Review**: Menghapus seluruh angka benchmark hardcoded di `OverviewView`; mencegah stale API response lewat `AbortController` + monotonic request ID; melabeli tombol langkah sebagai `-15 obs` / `+15 obs` dengan info `calendar_span_minutes`; memisahkan chart kontribusi varians keluar dari tab Phase 1.4; membungkus angka dengan `formatNum()`/`formatPct()` yang null-safe; memetakan state tak dikenal ke `-1 (UNKNOWN)` bukan `OFF`.
- **Keputusan Engineering**:
  - `M01_R2_residual_k3` dijadikan default demonstration candidate dengan provenance eksplisit `phase1_6/retrospective_exploratory_001`, sedangkan `E06_STRL` tetap utuh sebagai frozen legacy benchmark (`phase1_4/run_001`).
  - Ekspektasi pemulihan tekanan `R2_phase` disimpan di tabel `recovery_r2` dan **tidak pernah** dicampur dengan `R0_state`.
  - Nilai `Unknown` (`44` window) disimpan sebagai `NULL`/`known=0`, tidak pernah diisi nol.
  - Untuk model `R0` legacy Phase 1.4 (`E03_residual`, `E05_IF_LOF_residual`, `E06_STRL`), 44 window `supported_pairs == 0` mempertahankan `score`/`raw_alarm`/`alarm` frozen, tetapi ditandai `known = 0` (`data_status = "unsupported_r0"`) agar replay live menampilkan status `unknown` (bukan regresi ke `no_alarm`), terpisah eksplisit dari `historical_decision`.
  - `E00_rule` menggunakan penamaan konsisten `Rule-Based Detection` dengan `threshold_type = "fixed_rule"` (bukan `P99.5 Threshold`).
  - `App.tsx` menerapkan strict confirmed snapshot (`confirmedReplay`) dan `AIDecisionInspector.tsx` menampilkan gauge diverging bertanda untuk skor negatif serta track neutral `unknown` saat data tidak tersedia.
- **Catatan / Masalah Tersisa**:
  - `M01_R2_residual_k3` tetap berstatus *selected demonstration candidate* dari evaluasi retrospektif eksploratif, bukan model final yang tervalidasi pada data out-of-sample independen.
  - Pada scatter Overview skala kecil (`Phase 1.6 Retrospective`), label titik `M01_R2_residual_k3` dan `M04_IF_R2_k3` berdekatan karena nilai coverage/burden keduanya hampir identik (`34.95%` vs `34.97%` di `0.477/day`); hal ini akurat secara data dan dapat diinspeksi lebih jelas di `Model Comparison`.
  - Pembaruan besar model 3D kereta disiapkan untuk Phase 2.6 sesuai arahan.

---

## 6. Cara Menjalankan Aplikasi (CMD & PowerShell)

**Dari Windows CMD:**
```cmd
cd /d C:\HenryDev\1HenryDev\KecerdasanBuatan\UAS_MetroPT3
scripts\validate_phase2_4.bat
scripts\start_workstation.bat
```

**Dari PowerShell:**
```powershell
cd "C:\HenryDev\1HenryDev\KecerdasanBuatan\UAS_MetroPT3"
.\scripts\validate_phase2_4.ps1
.\scripts\start_workstation.ps1
```
Lalu buka `http://127.0.0.1:8000`.

---

## 7. Lokasi Screenshot Aktual
- `outputs/phase2_4/screenshots/01_overview_3d_asset.png` (1440×900, default `M01+k3`, AI Decision Inspector, 3D APU)
- `outputs/phase2_4/screenshots/02_2d_schematic_fallback.png` (2D Schematic Fallback)
- `outputs/phase2_4/screenshots/03_historical_replay.png` (Historical Replay `event_4`, `R2` recovery, persistence)
- `outputs/phase2_4/screenshots/04_sensor_explorer.png`
- `outputs/phase2_4/screenshots/05_recovery_analysis.png`
- `outputs/phase2_4/screenshots/06_model_comparison.png`
- `outputs/phase2_4/screenshots/07_event_investigation.png`
- `outputs/phase2_4/screenshots/08_overview_1920x1080.png` (1920×1080 responsive QA)
*(Salinan presentasi juga tersedia di `outputs/presentation_ready/screenshots/`).*
