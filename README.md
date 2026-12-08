# MetroGuard AI — Railway APU Anomaly Detection & Historical Replay Workstation

**Judul Penelitian**: Pengembangan Metode Deteksi Anomali Temporal Berbasis Kondisi Operasional pada Kompresor Kereta Metro (Studi Kasus: Dataset UCI MetroPT-3).
**Versi Aplikasi**: `2.0.0` · **Design System**: `Porto Rail Intelligence V2.0` · **Scientific Freeze**: `release-scientific-freeze` (`d721d17c`)

---

## Struktur Direktori
- `src/` — Pipeline eksperimen kausal (`phase1_2.py`, `phase1_3.py`, `phase1_5.py`, `phase1_6.py`, `phase2_4.py`), `scientific_freeze.py`, builder cache replay (`build_replay_cache.py`), dan FastAPI backend (`api_server.py`).
- `research_studio/` — Research Output Studio (CLI `python -m research_studio` + `MetroGuard_Research_Demo.ipynb`) untuk validasi artefak beku dan ekspor figur publikasi 300 DPI + SVG + `SUMMARY.md` + `figure-data.json` + `PROVENANCE.json`.
- `configs/` — Spesifikasi protokol pra-deklarasi (`phase1_2.yaml`..`phase1_6_*.yaml`), interval kejadian (`failure-events.yaml`), dan design tokens (`design-tokens.json`).
- `docs/paper_support/` — 13 dokumen pendukung sinkronisasi paper Bab III–IV (audit, formulasi matematis, pseudocode, metrik, matriks ketelusuran RM1–RM3, limitasi, reproduksibilitas).
- `outputs/scientific_freeze/` & `outputs/presentation_ready/` — Artefak beku terverifikasi dan paket presentasi riset.
- `frontend/` — Enterprise Workstation UI (React + TypeScript + Vite + Plotly.js + Three.js 3D APU studio dengan fallback skema 2D).
- `tests/` — Suite unit test Python (termasuk validasi pipeline kausal, backoff/`unknown`, API replay, dan Research Studio).
- `notebooks/` — Notebook verifikasi hasil (`MetroGuard_Phase1_5.ipynb`, `MetroGuard_Phase1_6_Consolidation.ipynb`, `MetroGuard_Phase2_4_Presentation.ipynb`).
- `scripts/` — Launcher portabel CMD (`start_workstation.bat`, `validate_phase2_4.bat`) dan PowerShell (`start_workstation.ps1`, `validate_phase2_4.ps1`).

---

## Persyaratan & Instalasi (Clean Setup & Portability)

1. **Prasyarat Perangkat Lunak**:
   - **Python** `3.12+` (`numpy`, `pandas`, `scikit-learn`, `PyYAML`, `matplotlib`, `jupyter`, `python-docx`, `fastapi`, `uvicorn`, `psutil`; `rich` bersifat opsional dengan fallback terminal polos otomatis).
   - **Node.js** `20+` / `24+` dan `npm` (untuk build UI workstation atau menjalankan uji Playwright).
   - **Browser**: Chrome, Microsoft Edge, atau Chromium dengan dukungan **WebGL2** (jika WebGL2 tidak aktif, studio otomatis menggunakan fallback skema 2D).
   - *Catatan offline*: Setelah dependensi Python/Node, cache SQLite, dan `frontend/dist` terpasang, **eksekusi runtime Workstation maupun Research Studio berjalan 100% offline tanpa permintaan jaringan eksternal**. Instalasi paket awal (`pip install` / `npm install`) tetap membutuhkan internet kecuali cache wheel/npm lokal disediakan.

2. **Instalasi Dependensi**:
   ```powershell
   python -m venv .venv
   .venv\Scripts\Activate.ps1
   pip install -r requirements.txt

   cd frontend
   npm install
   npm run build
   cd ..
   ```

3. **Penempatan & Verifikasi Checksum Dataset Mentah UCI MetroPT-3**:
   - Letakkan dataset mentah CSV di: `data/raw/MetroPT3(AirCompressor).csv` (dari arsip UCI MetroPT-3 *Air Production Unit*, atau ekstrak `archives/metropt+3+dataset.zip` jika tersedia lokal — kedua file besar tersebut sengaja di-`.gitignore`).
   - Verifikasi integritas dataset (SHA-256 wajib cocok sebelum membangun ulang cache):
     ```powershell
     Get-FileHash "data\raw\MetroPT3(AirCompressor).csv" -Algorithm SHA256
     ```
     Expected SHA-256: `db30ccb4ea402e3c8bf2c99db06e288d4f2a772f6928f9dbe26a920d69793e24` (`1,516,948` baris).

4. **Persiapan Cache & Artefak Sebelum Peluncuran**:
   ```powershell
   python -m src.phase2_4
   ```
   *(Atau jalankan `python -m src.build_replay_cache` bila SQLite cache `outputs/phase2_cache/metroguard_replay.sqlite` belum tersedia).*

---

## Menjalankan Aplikasi

### Workstation UI + API Server
Launcher otomatis mendeteksi Python melalui environment variable `METROGUARD_PYTHON` (opsional), `.venv/`, `venv/`, atau `python` pada `PATH`:
- **Command Prompt (CMD)**:
  ```cmd
  scripts\start_workstation.bat
  ```
- **PowerShell**:
  ```powershell
  powershell -ExecutionPolicy Bypass -File scripts\start_workstation.ps1
  ```
- **Manual / Port Kustom (jika port `8000` sedang dipakai)**:
  ```powershell
  python -m uvicorn src.api_server:app --host 127.0.0.1 --port 8010
  ```
  Untuk memeriksa proses yang menggunakan port `8000` di Windows: `netstat -ano | findstr :8000`.
  Buka `http://127.0.0.1:8000` (atau port kustom Anda) di browser. Tidak memerlukan koneksi internet saat berjalan.

### Research Output Studio (CLI & Notebook)
```powershell
python -m research_studio --check --plain
python -m research_studio
```
Ekspor dijalankan ke direktori unik baru `outputs/research_studio/run_<UTC>/` tanpa mengubah artefak beku.

### Eksekusi Notebook
```powershell
jupyter nbconvert --to notebook --execute notebooks/MetroGuard_Phase1_5.ipynb --output-dir _local/notebooks
jupyter nbconvert --to notebook --execute notebooks/MetroGuard_Phase1_6_Consolidation.ipynb --output-dir _local/notebooks
jupyter nbconvert --to notebook --execute notebooks/MetroGuard_Phase2_4_Presentation.ipynb --output-dir _local/notebooks
jupyter nbconvert --to notebook --execute research_studio/MetroGuard_Research_Demo.ipynb --output-dir _local/notebooks
```

---

## Pengujian & Validasi
```powershell
# 1. Unit tests Python (causal pipeline, API contracts, Research Studio)
python -m unittest discover -s tests -v

# 2. Validasi menyeluruh Phase 2.4 (CMD atau PowerShell)
scripts\validate_phase2_4.bat
powershell -ExecutionPolicy Bypass -File scripts\validate_phase2_4.ps1

# 3. Unit tests scheduler frontend & build produksi
node frontend/tests/frame_scheduler.test.mjs
node frontend/tests/replay_scheduler.test.mjs
cd frontend && npm run build && cd ..

# 4. Verifikasi E2E browser (pastikan server berjalan di port target)
set METROGUARD_URL=http://127.0.0.1:8000
node frontend/tests/e2e_workstation.mjs
```

---

## Batasan Ilmiah & Operasional
- Frozen Phase 1.4 (`outputs/phase1_4/run_001`) dan Phase 1.6 retrospective (`outputs/phase1_6/retrospective_exploratory_001`) dievaluasi pada 4 interval kebocoran yang telah diinspeksi sebelumnya; bukan set uji prospektif independen.
- Alarm di luar 4 interval bukan false positive terverifikasi, dan status `No Active Alarm` bukan jaminan mesin bebas gangguan.
- **`M01_R2_residual_k3`** (*Contextual Pressure Recovery + Temporal Persistence*) dikunci sebagai **selected demonstration candidate** dari evaluasi retrospektif eksploratif (bukan model produksi tervalidasi independen), sedangkan **`E06_STRL`** adalah **legacy hybrid candidate** serta **`E00_rule`**, **`E01_IF`**, dan **`E02_LOF`** sebagai pembanding penelitian.
- Geometri 3D kereta dan kompartemen APU di bawah lantai bersifat ilustratif (bukan gambar teknik resmi Metro do Porto) dan tidak menunjukkan lokasi fisik kerusakan komponen.
- Pengukuran performa 3D/workstation dilakukan pada host pengembangan (`AMD Ryzen 5 5600H` + `AMD Radeon Graphics` + `SwiftShader` fallback); performa langsung pada perangkat target `Intel Core i3-7100 / HD 630` dan instalasi clean-clone VM terpisah perlu diverifikasi terpisah sebelum klaim hardware target.
