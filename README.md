# MetroGuard AI — Railway APU Anomaly Detection & Historical Replay Workstation

> **Intelijen Aset Perkeretaapian & Pemantauan Prediktif Berbasis Kondisi Operasional**
> **Versi Aplikasi:** `2.0.0` · **Design System:** `Porto Rail Intelligence V2.0` · **Dataset:** UCI MetroPT-3 (`1,516,948` baris)

**Judul Penelitian:** Pengembangan Metode Deteksi Anomali Temporal Berbasis Kondisi Operasional pada Kompresor Kereta Metro (*Studi Kasus: Dataset UCI MetroPT-3*).

---

## Pratinjau & Video Demo Playback (*Play Mode*)

Tangkapan langsung antarmuka saat memutar lini masa historis (**Play / Putar**), memfokuskan sistem **Air Production Unit (APU)** di atas atap kereta secara 3D (selaras tata letak referensi MetroPT DOI `10.1038/s41597-022-01877-3`), serta memantau **Inspektur Keputusan AI (Mode Ringkas)** dan **Replay Historis**:

![MetroGuard AI Live Playback Demo](docs/media/metroguard-playback-preview.gif)

- **Video HD (.mp4):** [docs/media/metroguard-playback-demo.mp4](docs/media/metroguard-playback-demo.mp4) *(1280×720 H.264)*
- **Screenshot Utama:** [docs/media/metroguard-overview.png](docs/media/metroguard-overview.png)
- **Screenshot Perakitan APU Atap:** [docs/media/metroguard-apu-roof.png](docs/media/metroguard-apu-roof.png)

---

## Sorotan Fitur Utama

- **Studio Aset 3D Interaktif + Skema 2D Fallback:** Visualisasi rangkaian kereta *Porto Silver-Yellow Consist* dengan kompartemen **APU terpasang di atas atap kereta** (*Three-Phase Motor, Screw Compressor, Cyclonic Separator, Twin-Tower Dryer, Air Reservoirs, Pneumatic Panel* — geometri bersifat ilustratif, selaras dengan tata letak MetroPT DOI `10.1038/s41597-022-01877-3`), lengkap dengan kontrol *Fullscreen*, isolasi komponen, dan skema 2D fallback otomatis bila WebGL tidak aktif.
- **Fokus Investigasi Eksploratif (Terpisah dari Metode Deteksi Beku):** Ketika sinyal sensor pendukung mencukupi saat jendela anomali/peringatan aktif, antarmuka menyorot tahap pemeriksaan kandidat secara heuristik UI eksploratif; bila tidak ada bukti komponen spesifik yang memadai, panel hanya menampilkan status anomali tingkat sistem tanpa mengklaim lokasi kerusakan fisik.
- **Lini Masa Historis Anti-Kedip & Backpressure:** Kontrol `Putar / Jeda`, langkah manual `-15 / +15 obs`, scrubber progresif, serta kecepatan `1x–60x` yang sinkron di seluruh halaman tanpa penumpukan request saat respons API melambat.
- **Mode Ringkas vs Mode Engineering:**
  - **Mode Ringkas (Bawaan):** Menyajikan status kondisi kompresor, level risiko, batas aman, dan ringkasan keputusan dengan bahasa lugas tanpa rumus maupun istilah teknis padat.
  - **Mode Engineering:** Membuka rumus defisit pemulihan tekanan, metrik 4 desimal, kurva kalibrasi per fold, dan metadata kontinuitas observasi.
- **7 Halaman Analisis + Pengaturan & Bantuan Terintegrasi:**
  1. `Ringkasan / Intelijen Aset` — Studio 3D APU, Inspektur Keputusan AI, dan tabel ringkasan kejadian.
  2. `Replay Historis` — Penelusuran grafik tekanan, laju pemulihan aktual vs referensi, dan pelacakan streak alarm.
  3. `Eksplorasi Sensor` — Perbandingan historis 15 sensor, heatmap korelasi, dan statistik referensi.
  4. `Kondisi Operasi` — Klasifikasi kondisi mesin (`OFF`, `OFFLOADED`, `LOADED`, `STARTING`) terpisah dari label kerusakan.
  5. `Analisis Recovery` — Bukti pemulihan kontekstual pada observasi terpilih serta diagnostik pra-kejadian.
  6. `Perbandingan Model` — Pemisahan ketat antara Evaluasi Eksploratif, Benchmark Terdahulu, dan Diagnostik Pengembangan (`Fold A & B`).
  7. `Investigasi Kejadian` — Studi kasus 4 interval kebocoran terdokumentasi beserta tombol lompat langsung ke alarm pertama.
  8. `Pengaturan` & `Bantuan` — Halaman penuh di sidebar kiri dengan *switcher* peran (`Supervisor`, `Engineer`, `Peneliti`), bahasa (`ID` / `EN`), tema (`Terang`, `Gelap`, `Sistem`), kualitas grafis 3D, alur kerja visual beranimasi, dan tur interaktif Kejadian 4.
- **Responsif Desktop, Tablet, hingga Ponsel:** Sidebar otomatis berubah menjadi drawer navigasi pada layar `<= 1080px` tanpa *horizontal overflow*.

---

## Ringkasan Evaluasi Kandidat Utama (`MASTER-METRICS.csv`)

| Kandidat / Pembanding | Cakupan Evaluasi & Dukungan | Kejadian Terdeteksi | Cakupan Makro (`eligible`) | Median Jeda Deteksi | Episode Non-Kejadian / Hari |
|---|---|---|---|---|---|
| **`M01_R2_residual_k3`** *(Kandidat Demo Utama)* | Evaluasi historis eksploratif (`Global P99.5`, dukungan `native`: `158,808` terdukung / `44` `unknown`, `k=3`) | **4 / 4** | **34.95%** *(34.9511%)* | **22.5 mnt** | **0.4772** (`51` ep) |
| **`E06_STRL`** *(Pembanding Hybrid Terdahulu)* | Benchmark terdahulu (`shared_p99_5`, dukungan `legacy_0fill_r0`, `k=3`) | `3 / 4` *(Kejadian 4 terlewat)* | `3.83%` *(3.8275%)* | `28.0 mnt` | `0.4023` (`43` ep) |
| **`E00_rule`** *(Aturan Tetap `<7 bar / LPS`)* | Benchmark terdahulu (`fixed_physical_rule`, dukungan `all_eligible`, `k=1`) | `2 / 4` | `8.40%` *(8.4042%)* | `1097.5 mnt` | `0.9357` (`100` ep) |

> **Definisi Cakupan & Dukungan:** Evaluasi historis eksploratif (`M01_R2_residual_k3`) dan benchmark terdahulu (`E06_STRL`, `E00_rule`) menggunakan cakupan evaluasi yang berbeda sehingga tidak boleh disamakan secara mentah tanpa memperhatikan definisi dukungannya. Dukungan `native` menahan observasi berreferensi tidak memadai sebagai `unknown` (tidak diisi nol), `legacy_0fill_r0` berasal dari definisi benchmark terdahulu dengan penyamarataan nol historis pada r0, dan `all_eligible` mengevaluasi seluruh jendela yang memenuhi syarat aturan fisik tetap. Seluruh angka di atas diambil langsung dari artefak beku `outputs/scientific_freeze/MASTER-METRICS.csv`.

---

## Struktur Direktori

- `src/` — Pipeline eksperimen kausal (`phase1_2.py`, `phase1_3.py`, `phase1_5.py`, `phase1_6.py`, `phase2_4.py`), `scientific_freeze.py`, builder cache SQLite (`build_replay_cache.py`), dan backend FastAPI (`api_server.py`).
- `frontend/` — Aplikasi Workstation (React + TypeScript + Vite + Three.js + Plotly.js).
- `research_studio/` — Research Output Studio (CLI `python -m research_studio` + `MetroGuard_Research_Demo.ipynb`) untuk validasi hash artefak beku dan ekspor figur publikasi 300 DPI + SVG + `SUMMARY.md` + `figure-data.json` + `PROVENANCE.json`.
- `configs/` — Spesifikasi eksperimen pra-deklarasi, interval kejadian (`failure-events.yaml`), dan *design tokens*.
- `docs/media/` — Aset media demo showcase (`metroguard-playback-preview.gif`, `metroguard-playback-demo.mp4`, `metroguard-overview.png`).
- `docs/paper_support/` — Dokumen pendukung sinkronisasi naskah penelitian.
- `outputs/scientific_freeze/` & `outputs/presentation_ready/` — Artefak beku terverifikasi (`release-scientific-freeze`, `d721d17c`) dan paket presentasi riset.
- `tests/` — Suite unit test Python (pipeline kausal, `unknown` backoff, kontrak API replay, Research Studio).
- `notebooks/` — Notebook verifikasi (`MetroGuard_Phase1_5.ipynb`, `MetroGuard_Phase1_6_Consolidation.ipynb`, `MetroGuard_Phase2_4_Presentation.ipynb`).
- `scripts/` — Launcher portabel Windows CMD & PowerShell (`resolve_python.bat`, `start_workstation.*`, `validate_phase2_4.*`).

---

## Persyaratan & Instalasi

1. **Prasyarat Perangkat Lunak**
   - **Python** `3.12+` (`numpy`, `pandas`, `scikit-learn`, `PyYAML`, `matplotlib`, `jupyter`, `python-docx`, `fastapi`, `uvicorn`, `psutil`; `rich` opsional dengan fallback terminal polos).
   - **Node.js** `20+` / `24+` dan `npm` (untuk build UI workstation serta pengujian Playwright).
   - **Browser modern** (Chrome / Edge / Chromium) dengan dukungan **WebGL2** (otomatis fallback ke skema 2D bila WebGL tidak aktif).
   - *Mode Offline:* Setelah dependensi Python/Node, cache SQLite, dan `frontend/dist` tersedia, **Workstation maupun Research Studio berjalan 100% offline tanpa permintaan jaringan eksternal**.

2. **Instalasi Dependensi**
   ```powershell
   python -m venv .venv
   .venv\Scripts\Activate.ps1
   pip install -r requirements.txt

   cd frontend
   npm install
   npm run build
   cd ..
   ```

3. **Penempatan & Verifikasi Checksum Dataset UCI MetroPT-3**
   - Letakkan CSV mentah pada: `data/raw/MetroPT3(AirCompressor).csv` *(file data besar tidak disimpan di Git)*.
   - Verifikasi SHA-256 wajib cocok sebelum membangun ulang cache:
     ```powershell
     Get-FileHash "data\raw\MetroPT3(AirCompressor).csv" -Algorithm SHA256
     ```
     Expected SHA-256: `db30ccb4ea402e3c8bf2c99db06e288d4f2a772f6928f9dbe26a920d69793e24` (`1,516,948` baris).

4. **Persiapan Cache & Artefak Sebelum Peluncuran**
   ```powershell
   python -m src.phase2_4
   ```
   *(Atau jalankan `python -m src.build_replay_cache` bila SQLite cache `outputs/phase2_cache/metroguard_replay.sqlite` belum dibuat).*

---

## Cara Menjalankan Aplikasi

### 1. Workstation UI + API Server
Launcher otomatis mendeteksi Python melalui environment variable `METROGUARD_PYTHON` (opsional), `.venv/`, `venv/`, atau `python` pada `PATH`:
- **Command Prompt (CMD):**
  ```cmd
  scripts\start_workstation.bat
  ```
- **PowerShell:**
  ```powershell
  powershell -ExecutionPolicy Bypass -File scripts\start_workstation.ps1
  ```
- **Manual / Port Kustom (misalnya port `8010`):**
  ```powershell
  python -m uvicorn src.api_server:app --host 127.0.0.1 --port 8010
  ```
  Buka **`http://127.0.0.1:8000`** (atau port kustom Anda) di browser. Untuk mengecek proses di port `8000` pada Windows: `netstat -ano | findstr :8000`.

### 2. Research Output Studio (CLI & Notebook)
```powershell
python -m research_studio --check --plain
python -m research_studio
```
Ekspor dijalankan ke direktori terpisah `outputs/research_studio/run_<UTC>/` tanpa mengubah artefak beku.

### 3. Eksekusi Notebook
```powershell
jupyter nbconvert --to notebook --execute notebooks/MetroGuard_Phase1_5.ipynb --output-dir _local/notebooks
jupyter nbconvert --to notebook --execute notebooks/MetroGuard_Phase1_6_Consolidation.ipynb --output-dir _local/notebooks
jupyter nbconvert --to notebook --execute notebooks/MetroGuard_Phase2_4_Presentation.ipynb --output-dir _local/notebooks
jupyter nbconvert --to notebook --execute research_studio/MetroGuard_Research_Demo.ipynb --output-dir _local/notebooks
```

---

## Pengujian & Validasi

```powershell
# 1. Unit tests Python (pipeline kausal, kontrak API, Research Studio)
python -m unittest discover -s tests -v

# 2. Validasi menyeluruh Phase 2.4 (CMD atau PowerShell)
scripts\validate_phase2_4.bat
powershell -ExecutionPolicy Bypass -File scripts\validate_phase2_4.ps1

# 3. Unit tests scheduler frontend & build produksi
node frontend/tests/frame_scheduler.test.mjs
node frontend/tests/replay_scheduler.test.mjs
cd frontend && npm run build && cd ..

# 4. Verifikasi E2E browser (pastikan server berjalan pada port target)
set METROGUARD_URL=http://127.0.0.1:8000
node frontend/tests/e2e_workstation.mjs
```

---

## Batasan Ilmiah & Operasional
- Seluruh evaluasi menggunakan data historis UCI MetroPT-3 dengan 4 interval kebocoran terdokumentasi yang telah ditinjau sebelumnya, bukan set uji prospektif independen maupun aliran telemetri kereta langsung.
- Alarm di luar 4 interval tidak otomatis berarti *false positive* terverifikasi, dan status `Tidak Ada Alarm Aktif` tidak menjamin komponen bebas gangguan.
- Geometri 3D kereta serta rakitan APU di atas atap bersifat ilustratif (mengikuti tata letak umum kereta metro pada referensi MetroPT DOI `10.1038/s41597-022-01877-3`, bukan gambar instalasi teknis resmi Metro do Porto). Sorotan fokus investigasi UI bersifat heuristik eksploratif yang terpisah dari metode deteksi beku dan tidak memastikan kerusakan maupun lokalisasi gangguan fisik komponen.
- Pengukuran performa Workstation dan Research Studio dilakukan pada perangkat pengembangan (`AMD Ryzen 5 5600H`, `AMD Radeon Graphics`, serta fallback `SwiftShader`); pengujian pada spesifikasi perangkat target lain atau instalasi *clean-clone VM* terpisah disarankan sebelum klaim performa produksi.
