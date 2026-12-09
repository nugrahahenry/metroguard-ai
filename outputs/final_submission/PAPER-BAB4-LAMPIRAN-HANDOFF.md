# Handoff Pembaruan Naskah Paper (Bab IV & Lampiran)

Dokumen ringkasan terverifikasi untuk memperbarui **Bab IV (Hasil dan Pembahasan)** serta **Lampiran** pada naskah UAS MetroGuard AI agar 100% sinkron dengan Scientific Freeze (`d721d17c486b94ea9ce791da7ceb5fa9c204a836`) dan hasil gerbang validasi final.

---

## 1. Angka Eksak Terkunci untuk Bab IV

### A. Ringkasan Data & Konteks Operasional (RM1)
- **Dataset:** UCI MetroPT-3 (`1,516,948` baris observasi mentah, ~`10 detik` median interval, `0` sel sensor hilang, SHA-256 `db30ccb4ea402e3c8bf2c99db06e288d4f2a772f6928f9dbe26a920d69793e24`).
- **Windowing Kausal 60 detik:** `252,720` window non-kosong -> **`251,847` window layak** (`873` window ditolak karena <5 sampel atau gap internal >15 detik, `54,240` window kosong kalender).
- **Pembagian Kronologis Ketat:**
  - *Train:* `74,396` window (`2020-02-01 00:00:00` – `2020-04-02 11:27:00`)
  - *Calibration:* `18,599` window (`2020-04-02 11:27:00` – `2020-04-17 23:59:00`)
  - *Review:* `158,852` window (`2020-04-17 23:59:00` – `2020-09-01 04:00:00`, sebelum onset Event 1 `2020-04-18 00:00:00`)
- **Distribusi Kondisi Operasional (Training `450,277` bacaan / proporsi R0):**
  - `OFF` (`<1.0 A`): `282,733` baris (`62,79%`, median laju `-0,0600 bar/mnt`)
  - `OFFLOADED` (`1.0–<5.5 A`): `120,732` baris (`26,81%`, median laju `-0,0840 bar/mnt`)
  - `LOADED` (`5.5–<8.5 A`): `46,808` baris (`10,40%`, median laju `+0,9840 bar/mnt`)
  - `STARTING` (`>=8.5 A`): `6` baris (`0,00%`, tidak didukung untuk median R0 karena `<30` pasangan)

### B. Baseline & Pembanding Benchmark Terdahulu (RM2 — Scope `reviewed_benchmark_frozen`, Exposure Seragam `158,852` Window)
| Model | Dukungan | k | Kejadian Terdeteksi | Macro Coverage | Median Jeda (mnt) | Episode Non-Event | Episode / Hari |
|---|---|---:|---:|---:|---:|---:|---:|
| **`E00_rule`** (`<7 bar / LPS`) | `all_eligible` | 1 | `2 / 4` (`E3, E4`) | `8,40%` (`8,4042%`) | `1097,5` | `100` | `0,9357` |
| **`E01_IF`** (Isolation Forest) | `all_eligible` | 1 | `2 / 4` (`E3, E4`) | `4,35%` (`4,3518%`) | `144,0` | `1010` | `9,4505` |
| **`E02_LOF`** (Local Outlier Factor) | `all_eligible` | 1 | `1 / 4` (`E3`) | `0,02%` (`0,0175%`) | `1752,0` | `717` | `6,7089` |
| **`E06_STRL`** *(Legacy Hybrid Frozen)* | `legacy_0fill_r0` | 3 | `3 / 4` *(E4 terlewat)* | `3,83%` (`3,8275%`) | `28,0` | `43` | `0,4023` |

> **Peringatan Konsistensi Naskah:** Hindari angka lama yang sempat muncul sebelum sinkronisasi (`E06` 37,04% atau `E00` 4/4 / 30,40%). Angka sah yang terverifikasi pada `MASTER-METRICS.csv` adalah tabel di atas.

### C. Kandidat Demonstrasi Utama & Ablasi Eksploratif (RM3 — Scope `retrospective_exploratory`, `global` P99.5, `native` Support)
- **Kandidat Utama Terpilih (`M01_R2_residual_k3`):**
  - Recall kejadian: **`4 / 4`** (`event_1`–`event_4`)
  - Macro / Micro event coverage (eligible `158,852`, supported `158,808`, `unknown` `44`): **`34,95%`** (`34,9511075631%`) / **`31,20%`** (`31,1995153473%`)
  - Median / Max detection delay: **`22,5` menit** / **`32,0` menit**
  - Detail per kejadian:
    - `event_1`: `880 / 1434` (`61,37%`), alarm pertama `2020-04-18 00:27:00` (delay **`27,0` mnt**)
    - `event_2`: `181 / 391` (`46,29%`), alarm pertama `2020-05-29 23:30:00` (delay **`0,0` mnt**)
    - `event_3`: `439 / 2859` (`15,36%`), alarm pertama `2020-06-05 10:18:00` (delay **`18,0` mnt**)
    - `event_4`: `45 / 268` (`16,79%`, `267` supported), alarm pertama `2020-07-15 15:02:00` (delay **`32,0` mnt**)
  - Non-event alarm burden: **`51` episode** (`0,4772` episode/hari atas `106,8729` hari eligible non-event), total durasi **`275,0` menit** (turun `83,91%` dari `317` episode pada `M01 k=1`).
  - Global P99.5 threshold: **`0,961340000000002`** (`> threshold` secara ketat + persistensi `k=3`, reset pada gap dan `unknown`).

### D. Temuan Diagnostik Pengembangan Pra-Event (`recovery-isolation-metrics.csv`, Common Support)
- **Fold B (`89,232` pasangan):** `R2_phase` menurunkan MAE dari `0,1049 bar/mnt` (`R_global`) menjadi `0,0766 bar/mnt`.
- **Fold A (`88,571` pasangan):** `R2_phase` menghasilkan MAE `0,1415 bar/mnt` vs `R_global` `0,1053 bar/mnt` (tidak membaik secara seragam akibat pergeseran distribusi beban pada kondisi `loaded`), sehingga perbaikan MAE kontekstual tidak boleh digeneralisasi secara mutlak ke semua sub-periode.
- **Kontribusi Varians Fusi (`M06`/`M07`):** Pada set review, komponen `z_LOF` menyumbang **`88,97%`** varians skor gabungan akibat distribusi berekor berat (*heavy-tail*). Pernyataan dalam Bab IV harus menyebut hal ini sebagai observasi korelasional, bukan bukti kausal langsung atas kegagalan Event 4 pada `E06_STRL`.

---

## 2. Klarifikasi Desain Implementasi Sistem (Jika Dibahas di Bab III / IV)
- **Tata Letak APU:** Visualisasi 3D kereta *Porto Silver-Yellow Consist* pada MetroGuard AI menempatkan rakitan ilustratif APU **di atas atap kereta** selaras dengan referensi arsitektur sistem MetroPT (`DOI 10.1038/s41597-022-01877-3`), bukan gambar teknik resmi Metro do Porto.
- **Fokus Investigasi UI:** Penyorotan tahap komponen APU di sisi antarmuka merupakan **heuristik UI eksploratif terpisah** dari metode deteksi anomali beku dan hanya aktif apabila sinyal sensor spesifik mendukung; bila bukti spesifik tahap tidak memadai, antarmuka hanya menampilkan status anomali tingkat sistem (tanpa klaim lokasi kerusakan fisik).

---

## 3. Bahan Lampiran yang Siap Dilampirkan
1. **Tabel Lengkap Perbandingan & Per-Event:** Ambil langsung dari `outputs/scientific_freeze/MASTER-METRICS.csv` dan `EVENT-RESULTS.csv`.
2. **Figur Publikasi 300 DPI & SVG:** Tersedia pada `outputs/presentation_ready/` dan hasil ekspor `python -m research_studio`.
3. **Bukti Verifikasi & Reproduksibilitas:** Cantumkan SHA-256 dataset mentah (`db30ccb4ea402e3c8bf2c99db06e288d4f2a772f6928f9dbe26a920d69793e24`), commit Scientific Freeze (`d721d17c`), serta ringkasan hasil `outputs/final_submission/` (`50/50` unit test, clean-execution notebook, paritas rerun terisolasi, dan `20/20` UAT browser).
4. **Batasan Ilmiah Wajib (Tidak Boleh Dihilangkan):**
   - Evaluasi bersifat retrospektif pada 4 event terdokumentasi (bukan validasi prospektif independen maupun kesiapan produksi).
   - Tidak terdapat label *normal terverifikasi* di luar 4 event sehingga alarm non-event tidak dapat diklaim sebagai *false positive reduction*.
   - Deteksi anomali bukan prediksi sisa umur atau waktu kegagalan (*failure prediction*).
