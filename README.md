# MetroGuard AI — Railway APU Anomaly Detection & Historical Replay Workstation

**Judul Penelitian**: Pengembangan Metode Deteksi Anomali Temporal Berbasis Kondisi Operasional pada Kompresor Kereta Metro (Studi Kasus: Dataset UCI MetroPT-3).

## Struktur Direktori
- `src/` — Pipeline eksperimen kausal (`phase1_2.py`, `phase1_3.py`, `phase1_5.py`, `phase1_6.py`), visualisasi Porto Rail Intelligence V1.0, builder cache replay (`build_replay_cache.py`), dan FastAPI backend (`api_server.py`).
- `configs/` — Spesifikasi protokol pra-deklarasi (`phase1_2.yaml`, `phase1_3.yaml`, `phase1_5.yaml`, `phase1_6_dev.yaml`, `phase1_6_retrospective.yaml`), interval event (`failure-events.yaml`), dan design tokens (`design-tokens.json`).
- `docs/paper_support/` — 13 dokumen pendukung sinkronisasi paper Bab III–IV (audit, formulasi matematis, pseudocode, metrik, matriks ketelusuran RM1–RM3, limitasi, reproduksibilitas).
- `outputs/presentation_ready/` — Paket artefak terverifikasi (figur 300 DPI + SVG, tabel ringkasan, screenshot workstation, diagram ilustratif terpisah, kesimpulan RM1–RM3, dan `MANIFEST.md`).
- `frontend/` — Enterprise workstation UI (React + TypeScript + Vite + Plotly + Three.js 3D APU inspection + 2D schematic fallback).
- `tests/` — Suite unit test Python (35 test untuk integritas kausal, backoff/unknown, threshold state-conditioned, dan Replay API).
- `notebooks/` — Notebook verifikasi hasil (`MetroGuard_Phase1_5.ipynb`, `MetroGuard_Phase1_6_Consolidation.ipynb`).
- `archives/` — Backup ZIP asli (`MetroGuard_AI_Phase1_5_Handoff.zip`, `metropt+3+dataset.zip`).
- `legacy/phase1_1/` — Artefak eksplorasi awal Phase 1.1 yang diisolasi dari pipeline Phase 1.5+.

## Quickstart

### 1. Verifikasi Unit Test & Validasi Benchmark Beku
```powershell
pip install -r requirements.txt
python -m unittest discover -s tests -v
python -m src.validate_run outputs/phase1_4/run_001
```

### 2. Menjalankan Workstation (Backend API + Frontend UI)
```powershell
# Bangun SQLite cache sekali dari frozen Phase 1.4 + raw CSV
python -m src.build_replay_cache

# Build frontend (jika belum dibuild)
cd frontend && npm install && npm run build && cd ..

# Jalankan FastAPI + Workstation UI di http://127.0.0.1:8000
python -m uvicorn src.api_server:app --host 127.0.0.1 --port 8000
```

### 3. Menjalankan Ulang Eksperimen Phase 1.6 (Opsional ke Direktori Baru)
```powershell
python -m src.phase1_6 --mode dev --dev-out outputs/phase1_6/dev_run_002
python -m src.phase1_6 --mode retrospective --retro-out outputs/phase1_6/retrospective_exploratory_002
```

## Batasan Ilmiah
- Frozen Phase 1.4 (`outputs/phase1_4/run_001`) dan Phase 1.6 retrospective (`outputs/phase1_6/retrospective_exploratory_001`) menggunakan 4 event yang telah diinspeksi sebelumnya; bukan untouched test set.
- Alarm di luar 4 interval bukan false positive terverifikasi, dan status `No Alarm` bukan jaminan mesin sehat.
- **`M01_R2_residual_k3`** (*Contextual Pressure Recovery + Temporal Persistence*) dikunci sebagai **selected demonstration candidate** dari evaluasi retrospektif eksploratif (bukan model produksi tervalidasi independen), sedangkan **`E06_STRL`** dipertahankan sebagai **legacy hybrid candidate** dan **`Rule-Based Detection`** (`E00_rule`), `Isolation Forest` (`E01_IF`), serta `Local Outlier Factor` (`E02_LOF`) tetap sebagai pembanding penelitian.
