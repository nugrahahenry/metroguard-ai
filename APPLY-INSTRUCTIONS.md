# Applying MetroGuard AI Phase 2.5

Baseline yang digunakan adalah `main` commit `f26ca80`, hasil merge Phase 2.4. Patch ini hanya mengubah frontend dan tidak mengubah backend, API, dataset, model, threshold, persistence, atau hasil penelitian.

## Patch method

```powershell
git checkout main
git pull --ff-only origin main
git apply phase2_5_ui.patch
cd frontend
npm ci
npm run build
```

## ZIP method

Extract isi `phase2_5_ui.zip` ke root repository. Struktur direktori di dalam ZIP sudah mengikuti struktur repository.

## Local validation

Jalankan backend dengan dataset dan cache Phase 2.4 yang sudah tersedia, lalu buka workstation melalui `http://127.0.0.1:8000`.

```powershell
python -m uvicorn src.api_server:app --host 127.0.0.1 --port 8000
```

Validasi frontend:

```powershell
cd frontend
npm run build
node tests/e2e_workstation.mjs
```

E2E membutuhkan Chromium atau Chrome yang bisa dijalankan oleh Playwright.
