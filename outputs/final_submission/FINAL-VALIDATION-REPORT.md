# MetroGuard AI — Final Validation Report

**Tanggal Verifikasi:** 2026-12-09 (UTC+7)
**Commit Basis Teruji:** `7e0718fa82ce8f5d3b18aa43f954d4cf2335946f` (`fix(release): align APU visualization and frozen research evidence`) + perbaikan lokal UI non-ilmiah pada `frontend/src/components/PlotlyChart.tsx` dan `frontend/src/views/OperatingStateView.tsx` (rebuilt ke `frontend/dist`)
**Commit Scientific Freeze (Tidak Diubah):** `d721d17c486b94ea9ce791da7ceb5fa9c204a836` (`release-scientific-freeze`)
**Kandidat Demonstrasi Utama:** `M01_R2_residual_k3` (*Contextual Pressure Recovery + Temporal Persistence*)
**Kandidat Pembanding Legacy:** `E06_STRL` (`phase1_4/run_001`)

---

## Ringkasan Eksekutif & Putusan Kelayakan Pengumpulan

**STATUS REKOMENDASI: SIAP DIKUMPULKAN DENGAN CATATAN KEBERSIHAN GIT (CONDITIONAL PASS — READY AFTER COMMITTING LOCAL PLOTLY FIX + `outputs/final_submission/`)**

1. **Integritas Scientific Freeze (`d721d17c`):** **`PASS`** — `git diff --exit-code` pada `configs/`, `notebooks/`, `outputs/scientific_freeze/`, `outputs/phase1_4/`, `outputs/phase1_5/`, `outputs/phase1_6/`, `src/scientific_freeze.py`, dan `src/model_registry.py` mengembalikan `0` (tidak ada mutasi artefak ilmiah).
2. **Paritas Hasil & Rekomputasi dari Dataset Mentah:** **`PASS`** — Dataset `data/raw/MetroPT3(AirCompressor).csv` terverifikasi SHA-256 `db30ccb4ea402e3c8bf2c99db06e288d4f2a772f6928f9dbe26a920d69793e24` (`1,516,948` baris data; `1,516,949` total baris termasuk header). Rekomputasi read-only (`verify_scientific_integrity()`) maupun rerun pipeline penuh ke direktori terisolasi (`src.phase1_6` -> `outputs/final_submission/logs/pipeline_rerun_summary/`) menghasilkan kesesuaian hingga presisi mesin untuk seluruh metrik utama `M01_R2_residual_k3` (`4/4` event, macro `34.9511075631%`, micro `31.1995153473%`, median delay `22.5` mnt, max delay `32.0` mnt, `51` episode, `275.0` mnt, `158,852` / `158,808` / `44`, threshold `0.961340000000002`).
3. **Suite Unit & Integritas:** **`PASS`** — `50 / 50` unit test Python (`unittest`), `2 / 2` unit test scheduler frontend (`frame_scheduler.test.mjs`, `replay_scheduler.test.mjs`), dan `research_studio --check --plain` lulus tanpa kegagalan setelah suntingan terakhir.
4. **Clean Execution Notebook & Portabilitas:** **`PASS`** — `MetroGuard_Phase1_6_Consolidation.ipynb` (`6` code cell) dan `MetroGuard_Phase2_4_Presentation.ipynb` (`4` code cell) dieksekusi bersih melalui `nbconvert --execute` tanpa error dan bebas hardcoded developer path (`0` kecocokan path absolut/username).
5. **Functional Acceptance Test (Browser & API):** **`PASS`** — Seluruh `20 / 20` pemeriksaan UAT (`uat_functional_acceptance.mjs`), uji regresi 3 viewport (`e2e_workstation.mjs`: `1440x900`, `1920x1080`, `1280x720`), dan `qa_2_7b_5.mjs` (`8/8` checks, `0` external requests, `0` console/page errors) lulus setelah perbaikan guard lifecycle `PlotlyChart.tsx`.

---

## Matriks Pemeriksaan Keseluruhan

| Kategori | Pemeriksaan | Status | Bukti Aktual |
|---|---|---|---|
| Reproduksibilitas (A.1) | Versi Python & Node & dependensi | **PASS (dengan temuan minor)** | Python `3.12.5`, Node `v24.15.0`, npm `11.12.1`; semua paket runtime terpasang sesuai `requirements.txt` kecuali `python-docx` (`MISSING` di `TIF16_PythonEnv`, namun `0` import `docx` di `src/`, `research_studio/`, `tests/`). |
| Reproduksibilitas (A.2) | Verifikasi SHA-256 dataset mentah | **PASS** | `Get-FileHash`: `DB30CCB4EA402E3C8BF2C99DB06E288D4F2A772F6928F9DBE26A920D69793E24` (`1,516,948` baris data). |
| Reproduksibilitas (A.3) | Unit test backend Python | **PASS** | `logs/unittest.log`: `Ran 50 tests in 17.072s — OK`. |
| Reproduksibilitas (A.4) | Validasi frozen benchmark & Research Studio | **PASS** | `logs/research-studio-check.log`: `[OK] Five pinned evidence blobs and candidate aggregates agree.` + `verify_scientific_integrity()` lulus (`FROZEN_EXIT=0`). |
| Reproduksibilitas (A.5–A.6) | Clean execution notebook + simpan output | **PASS** | `logs/notebook-execution.log` & `logs/notebook-execution-check.log`: kedua notebook dieksekusi penuh (`[1..6]` dan `[1..4]`, `errors: []`) ke `outputs/final_submission/notebooks/`. |
| Reproduksibilitas (A.7) | Audit portabilitas path notebook | **PASS** | `logs/notebook-portability-audit.log`: `0` path absolut atau nama user pengembang. Hanya memakai `Path.cwd()` relatif ke root repositori. |
| Reproduksibilitas (A.8) | Pipeline rerun terisolasi tanpa timpa Freeze | **PASS** | `logs/pipeline-rerun.log` & `logs/scientific-parity-verification.log`: `python -m src.phase1_6 --mode both` menghasilkan metrik identik ke `1e-12`/`1e-14`. |
| Clean-Clone VM Test | Instalasi ulang venv kosong di mesin terpisah | **NOT TESTED** | Tidak tersedia VM/komputer kedua terpisah pada sesi ini; diverifikasi melalui audit path statis + portabilitas `resolve_python.*` dan `requirements.txt`. |
| Scientific Parity (B) | Verifikasi seluruh target angka beku M01 & E06 | **PASS** | `SCIENTIFIC-PARITY-REPORT.md` & `logs/scientific-parity-verification.log`: 15/15 asersi `PASS`. |
| Functional UAT (C) | API, 3D roof APU, 2D schematic, semua modul UI, Event 4 M01/E06, unknown, gap, dark/EN | **PASS** | `logs/functional-acceptance.log` (`20/20 PASS`), `logs/playwright-e2e.log`, `logs/qa-gate.log`, dan 15 screenshot di `screenshots/`. |

---

## Temuan Masalah, Perbaikan Selama Gate, & Blocker

1. **Bug Lifecycle Plotly Saat Perpindahan Halaman Cepat (Ditemukan & Diperbaiki Selama Gate):**
   - **Gejala:** Pada eksekusi awal `e2e_workstation.mjs`, `ResizeObserver` dan `automargin: true` pada chart Plotly melempar `TypeError: Cannot read properties of undefined (reading '_redrawFromAutoMarginCount')` sebanyak 4 kali saat komponen di-unmount cepat.
   - **Perbaikan:** Menambahkan guard `(el as { _fullLayout?: unknown })._fullLayout` dan pembatalan `requestAnimationFrame` pada unmount di `frontend/src/components/PlotlyChart.tsx`, menghapus `automargin: true` yang tidak diperlukan di `frontend/src/views/OperatingStateView.tsx` (margin & rentang sumbu y `[0, 88]` tetap aman), serta membangun ulang `frontend/dist`.
   - **Verifikasi Ulang:** `e2e_workstation.mjs`, `qa_2_7b_5.mjs`, dan `uat_functional_acceptance.mjs` selanjutnya lulus dengan **`0` page errors** dan **`0` console errors**.

2. **Kesenjangan `requirements.txt` (`python-docx`):**
   - `python-docx>=1.1,<2` tercatat di `requirements.txt`, namun tidak terpasang di interpreter `TIF16_PythonEnv`. Karena kode aplikasi aktif, unit test, dan Research Studio tidak mengimpor `docx`, hal ini **bukan blocker runtime aplikasi**, tetapi wajib dicatat apabila seseorang menjalankan skrip pembuatan dokumen `.docx` terpisah.

3. **Blocker Pengumpulan Saat Ini:**
   - **Tidak ada blocker ilmiah atau fungsional aplikasi.** Satu-satunya tindakan administratif sebelum zip/commit final adalah melakukan `git add` & `git commit` atas dua perbaikan file frontend (`PlotlyChart.tsx`, `OperatingStateView.tsx`) serta folder laporan `outputs/final_submission/` (jika ingin disertakan dalam riwayat repo; pastikan `data/raw/*.csv` dan file per-window besar tetap di-ignore sesuai `.gitignore`).
