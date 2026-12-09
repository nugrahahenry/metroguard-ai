# MetroGuard AI — Reproducible Run Instructions

Panduan langkah demi langkah menjalankan, memvalidasi, dan mereproduksi MetroGuard AI pada komputer lokal (Windows PowerShell / CMD maupun lingkungan Linux/macOS dengan penyesuaian path aktivasi venv).

---

## 1. Prasyarat Lingkungan

- **Python:** `3.12+` (teruji aktual pada `3.12.5`)
- **Node.js & npm:** `Node 20+/24+` (teruji aktual pada Node `v24.15.0`, npm `11.12.1`)
- **Browser modern** dengan WebGL2 (Chromium/Chrome/Edge; tersedia fallback skema 2D otomatis)

Instalasi dependensi dari root repositori:

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt

cd frontend
npm install
npm run build
cd ..
```

> **Catatan `python-docx`:** Paket `python-docx>=1.1,<2` tercantum pada `requirements.txt` untuk kebutuhan pembangkitan naskah `.docx` opsional. Runtime backend, Workstation UI, dan Research Studio dapat berjalan tanpa paket ini, namun `pip install -r requirements.txt` pada environment baru akan menginstalnya otomatis.

---

## 2. Dataset & Verifikasi Checksum Wajib

Letakkan dataset mentah UCI MetroPT-3 pada:
`data/raw/MetroPT3(AirCompressor).csv` (`1,516,948` baris data / `1,516,949` baris termasuk header).

Verifikasi integritas SHA-256:

```powershell
Get-FileHash "data\raw\MetroPT3(AirCompressor).csv" -Algorithm SHA256
# Expected: DB30CCB4EA402E3C8BF2C99DB06E288D4F2A772F6928F9DBE26A920D69793E24
```

---

## 3. Menjalankan Workstation UI & API Server

Gunakan launcher otomatis (mendeteksi `.venv`, `venv`, `METROGUARD_PYTHON`, atau `python` sistem):

- **PowerShell:**
  ```powershell
  powershell -ExecutionPolicy Bypass -File scripts\start_workstation.ps1
  ```
- **Command Prompt (CMD):**
  ```cmd
  scripts\start_workstation.bat
  ```
- **Manual:**
  ```powershell
  python -m uvicorn src.api_server:app --host 127.0.0.1 --port 8000
  ```

Buka **`http://127.0.0.1:8000`** di browser. Setelah build selesai dan cache SQLite (`outputs/phase2_cache/metroguard_replay.sqlite`) tersedia, aplikasi berjalan **100% offline**.

---

## 4. Menjalankan Pengujian & Validasi Ulang

```powershell
# 1. Unit tests backend (50 tests)
python -m unittest discover -s tests -v

# 2. Validasi integritas Scientific Freeze (Research Studio CLI)
python -m research_studio --check --plain

# 3. Unit tests scheduler frontend
node frontend/tests/frame_scheduler.test.mjs
node frontend/tests/replay_scheduler.test.mjs

# 4. E2E Playwright multi-viewport (pastikan server berjalan di port target)
$env:METROGUARD_URL="http://127.0.0.1:8000"
node frontend/tests/e2e_workstation.mjs
```

---

## 5. Eksekusi Ulang Eksperimen & Notebook Secara Aman (Tanpa Menimpa Freeze)

1. **Rerun pipeline Phase 1.6 ke direktori output baru:**
   ```powershell
   python -m src.phase1_6 --mode both --dev-out outputs/rerun_check/dev_run --retro-out outputs/rerun_check/retro_run
   ```
2. **Clean execution notebook ke direktori terpisah:**
   ```powershell
   python -m jupyter nbconvert --to notebook --execute notebooks/MetroGuard_Phase1_6_Consolidation.ipynb --output-dir outputs/rerun_notebooks
   python -m jupyter nbconvert --to notebook --execute notebooks/MetroGuard_Phase2_4_Presentation.ipynb --output-dir outputs/rerun_notebooks
   ```
   *(Jalankan perintah `nbconvert` dari root repositori atau folder `notebooks/` agar resolusi `Path.cwd()` menemukan `src/` dan `outputs/` secara otomatis tanpa path absolut).*
