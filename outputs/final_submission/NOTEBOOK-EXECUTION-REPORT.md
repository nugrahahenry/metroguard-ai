# MetroGuard AI — Notebook Execution & Portability Report

**Tanggal Uji:** 2026-12-09
**Executor:** `jupyter nbconvert --to notebook --execute` (Jupyter `1.1.1`, nbconvert `7.17.2`, Python `3.12.5`)
**Kebijakan Imutabilitas:** Notebook asli di `notebooks/` **tidak ditimpa**. Hasil eksekusi bersih disimpan di `outputs/final_submission/notebooks/`.

---

## 1. Hasil Clean Execution

| Notebook | Lokasi Hasil Eksekusi | Jumlah Code Cell | Urutan Eksekusi | Cell Error | Ukuran Keluaran | Status |
|---|---|---:|---|---:|---:|---|
| `notebooks/MetroGuard_Phase1_6_Consolidation.ipynb` | `outputs/final_submission/notebooks/MetroGuard_Phase1_6_Consolidation.ipynb` | `6` | `[1, 2, 3, 4, 5, 6]` | `0` | `1,424,028` bytes | **PASS** |
| `notebooks/MetroGuard_Phase2_4_Presentation.ipynb` | `outputs/final_submission/notebooks/MetroGuard_Phase2_4_Presentation.ipynb` | `4` | `[1, 2, 3, 4]` | `0` | `1,134,661` bytes | **PASS** |

*Catatan:* Kedua file log eksekusi dan pemeriksaan programatis tersedia di `outputs/final_submission/logs/notebook-execution.log` dan `outputs/final_submission/logs/notebook-execution-check.log`. `MetroGuard_Phase1_5.ipynb` tetap tersimpan di `notebooks/` namun berada di luar cakupan clean-execution wajib gerbang ini (`NOT TESTED` pada gate ini).

---

## 2. Pemeriksaan Portabilitas Path (`logs/notebook-portability-audit.log`)

Pemeriksaan regex atas seluruh cell code, markdown, dan output kedua notebook mendapati:

- **Hardcoded absolute paths (`C:\...`, `/Users/...`, `/home/...`) atau username pengembang:** **`0` temuan (`PASS`)**.
- **Pola resolusi path:** Kedua notebook memakai resolusi dinamis berbasis `Path.cwd()`:
  ```python
  root = Path.cwd()
  if not (root / 'src').exists():
      root = root.parent
  ```
- **Ketergantungan direktori relatif (Asumsi Eksekusi di Komputer Lain):**
  Agar eksekusi berjalan lancar di komputer lain tanpa suntingan path:
  1. Jalankan Jupyter / `nbconvert` dengan working directory di root repositori (atau subdirektori `notebooks/` langsung di bawah root repositori).
  2. Pastikan folder artefak eksperimen berikut telah tersedia di bawah `root`:
     - `outputs/phase1_4/run_001`
     - `outputs/phase1_6/dev_run_001`
     - `outputs/phase1_6/retrospective_exploratory_001`
     - `outputs/phase2_4`
     - `outputs/presentation_ready/figures_phase1_4/`, `figures_phase1_6/`, dan `figures_rm1_actual/`
  3. Untuk verifikasi bersih pada mesin kosong sepenuhnya tanpa menyalin artefak `outputs/phase1_6/` dan `outputs/phase2_4/`, pengguna harus menyiapkan dataset mentah dan menjalankan pipeline bertahap (`src.phase1_4`, `src.phase1_5`, `src.phase1_6`, `src.phase2_4`, dan pembuatan figur presentasi) terlebih dahulu.
