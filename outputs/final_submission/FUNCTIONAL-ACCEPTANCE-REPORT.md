# MetroGuard AI — Functional Acceptance Report

**URL Aplikasi Teruji:** `http://127.0.0.1:8000` (FastAPI + Vite Production Bundle `frontend/dist`)
**Skrip Pengujian:**
- UAT Fungsional Penuh (API + Browser Chromium `1280x720`): `outputs/final_submission/logs/functional-acceptance.log`
- Regresi Multi-Viewport (`1440x900`, `1920x1080`, `1280x720`): `outputs/final_submission/logs/playwright-e2e.log`
- Gate Konsistensi Offline & Gerak Adaptif 3D: `outputs/final_submission/logs/qa-gate.log`
**Runtime Error:** **`0` console errors**, **`0` page errors**, **`0` failed HTTP/external requests**.

---

## Matriks Penerimaan Fungsional (Section C)

| Aspek Pengujian | Skenario & Observasi Aktual | Bukti Screenshot / Log | Status |
|---|---|---|---|
| **Backend API & Frontend Build** | `/api/health`, `/api/overview`, `/api/events`, `/api/replay/slice` merespons normal (`M01_R2_residual_k3`, `158,852` window review); `tsc -b && vite build` sukses dalam `23.73s`. | `logs/functional-acceptance.log` (`C1_*`) | **PASS** |
| **Historical Replay & Sinkronisasi** | Kontrol `+15 obs`, `Putar`, dan `Jeda` menggeser `obs 101671` -> `obs 101691` dan tetap sinkron tepat saat berpindah ke halaman `Replay Historis` beserta 2 grafik Plotly. | `screenshots/04-historical-replay.png` (`C2`) | **PASS** |
| **Visualisasi Kereta 3D (APU di Atas Atap)** | Model 3D *Porto Silver-Yellow Consist* menampilkan keenam modul APU di atas atap rel dengan rangka skid, pod HVAC ujung kabin, dan beacon status atap; provenance pill header tidak terpotong. | `screenshots/01-overview-3d-roof-apu.png` (`C3`) | **PASS** |
| **Inspeksi & Isolasi Komponen + Fokus Investigasi** | Klik `Sistem APU` -> `Kompresor Sekrup & Intake` -> `Isolasi komponen` mengisolasi mesh kompresor dengan label bahasa Indonesia (`Fokus investigasi (heuristik UI eksploratif)`). | `screenshots/02-apu-component-isolation.png` (`C4`) | **PASS** |
| **Skema 2D Fallback** | Toggle ke `Skema 2D` merender diagram SVG webgl-independent dengan seluruh 6 blok tahap APU terletak di atas bodi kereta. | `screenshots/03-schematic-2d-fallback.png` (`C5`) | **PASS** |
| **Sensor Explorer** | Halaman `Eksplorasi Sensor` terbuka dan merender grafik telemetri sinkron tanpa error. | `screenshots/05-sensor-explorer.png` (`C6`) | **PASS** |
| **Operating State** | Grafik distribusi training & tabel referensi R0 merender `OFF` (`62.79%`), `OFFLOADED` (`26.81%`), `LOADED` (`10.40%`), `STARTING` (`0.00%`) dengan label penuh tidak terpotong di atas bar `OFFLOADED` serta label berbahasa Indonesia. | `screenshots/06-operating-state.png` (`C7`) | **PASS** |
| **Recovery Analysis** | Halaman `Analisis Recovery` menampilkan kurva laju pemulihan aktual vs ekspektasi referensi `R2`. | `screenshots/07-recovery-analysis.png` (`C8`) | **PASS** |
| **Model Comparison & Konsistensi Freeze** | Tab `Evaluasi historis eksploratif` menampilkan `34.95%` & `22.5` mnt; tab terpisah `Benchmark yang telah ditinjau` menampilkan `E06_STRL` (`3.83%`). Kedua cakupan dipisahkan secara ketat. | `screenshots/08-model-comparison.png`, `08b-model-comparison-frozen14.png` (`C9`) | **PASS** |
| **Event Investigation & Jump to First Alarm (Event 4 M01)** | Memilih `Kejadian 4` (`M01+k3`), studi kasus menampilkan jeda `+32 menit` (`2020-07-15 15:02:00`); menekan tombol `Alarm Pertama` memindahkan lini masa ke `2020-07-15 15:02:00 (obs 101673)`, menampilkan status **`Alarm Anomali Aktif`** dengan persistensi **`3 / 3`** (`W1 W2 W3` menyala merah) dan skor `1.08 > 0.96`. | `screenshots/09-event4-investigation-m01.png`, `10-event4-m01-first-alarm-jump.png` (`C10`, `C11`) | **PASS** |
| **Penanganan Missed Event (`E06_STRL` Event 4)** | Mengubah pembanding Kejadian 4 ke `E05 vs E06` menampilkan badge merah `Tidak terdeteksi — Tanpa Alarm` dan penjelasan streak E05 mentok pada 2 menit. | `screenshots/11-event4-e06-missed.png` (`C12`) | **PASS** |
| **Penanganan `Unknown` & Continuity Gap** | Seek ke `obs 26587` (`2020-05-12 17:49:00`) menampilkan `Tidak Diketahui / Tidak Didukung`, gauge berpola arsir `DATA BELUM TERSEDIA`, dan `— / 3` (tanpa zero-fill). Seek ke batas gap `obs 19` (`2020-04-18 00:25:00`) mereset streak ke `1 / 3` (`Ambang Terlampaui (Menunggu)`). | `screenshots/12-unknown-window-ui.png`, `13-continuity-gap-ui.png` (`C13`) | **PASS** |
| **Light Mode, Dark Mode, & Pengaturan Bahasa** | Beralih antara mode Terang (`ID`, Ringkas) dan mode Gelap (`EN`, Engineering view) di halaman Pengaturan mengubah `data-theme="dark"`, melokalkan seluruh komponen termasuk rumus & detail teknis, lalu reset kembali bersih. | `screenshots/14-dark-mode-en-engineering.png` (`C14`) | **PASS** |
| **Regresi Multi-Viewport & Offline/Idle Gate** | `e2e_workstation.mjs` (`1440x900`, `1920x1080`, `1280x720`) lulus 100%; `qa_2_7b_5.mjs` lulus `8/8` checks (`externalRequests=0`, viewport 3D diam berhenti merender otomatis). | `logs/playwright-e2e.log`, `logs/qa-gate.log` | **PASS** |
