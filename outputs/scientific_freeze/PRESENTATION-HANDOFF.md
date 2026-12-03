# PRESENTATION HANDOFF — METROGUARD AI (4 Desember 2026)

**Judul Penelitian (Terkunci)**: *Pengembangan Metode Deteksi Anomali Temporal Berbasis Kondisi Operasional pada Kompresor Kereta Metro (Studi Kasus: Dataset UCI MetroPT-3)*

## 1. Kandidat Utama & Posisi Ilmiah
- **Selected Demonstration Candidate**: **`M01_R2_residual_k3`** — *Contextual Pressure Recovery + Temporal Persistence* (`R2_phase` recovery context + global `P99.5` + `k=3` persistence).
- **Legacy Hybrid Candidate**: **`E06_STRL`** (Phase 1.4 frozen benchmark: `IF + LOF + R0 + k=3`, `3/4` events, misses `event_4`).
- **Comparator Models Preserved**: `M00`, `M04_IF_R2_k3`, `M05`, `M07_M06_k3`, `Rule-Based Detection` (`E00_rule`), `Isolation Forest` (`E01_IF`), `Local Outlier Factor` (`E02_LOF`), `E03_residual`–`E05_IF_LOF_residual`.
- **Posisi Wajib di Slide**: `M01_R2_residual_k3` adalah **selected demonstration candidate** dari evaluasi retrospektif eksploratif pada 4 event yang telah diinspeksi — **bukan** model produksi tervalidasi independen.

## 2. Angka Eksak vs Pembulatan Aman untuk Slide (`M01_R2_residual_k3`)
| Metrik | Nilai Eksak Terverifikasi | Pembulatan Slide Disarankan |
|---|---:|---:|
| Detected Events | `4 / 4` | **4 / 4 events** |
| Macro Event Coverage (Eligible) | `34.9511075631%` | **34,95%** |
| Micro Event Coverage (Eligible) | `31.1995153473%` | **31,20%** |
| Median Detection Delay | `22.5 min` | **22,5 menit** |
| Maximum Detection Delay | `32.0 min` | **32 menit** |
| Event Delays (E1 / E2 / E3 / E4) | `27 / 0 / 18 / 32 min` | **27m / 0m / 18m / 32m** |
| Non-Event Alarm Episodes | `51` | **51 episode** |
| Episodes / Observed Day | `0.4772022846` | **0,48 / hari** (`0,477`) |
| Non-Event Alarm Duration | `275.0 min` | **275 menit** |
| Eligible / Supported / Unknown Windows | `158,852 / 158,808 / 44` | **158.852 / 158.808 / 44** |
| Global P99.5 Threshold | `0.961340000000002` | **0,9613** |

## 3. Kesimpulan RM1, RM2, dan RM3
- **RM1 (Karakteristik Data & Kondisi Operasional APU)**: Dari `1.516.948` observasi (~`10 s` median, `0` sel hilang), terbentuk `251.847` window 60 s layak dan `363` gap `>15 s` (`54.240` menit kosong). Kondisi operasional training didominasi `off` (`62,79%`), `offloaded` (`26,81%`), `loaded` (`10,40%`), dan `starting` (`6` baris). Laju perubahan tekanan sangat bergantung state (`loaded`: median `+0,984 bar/min`), tekanan awal, dan usia state.
- **RM2 (Baseline Penelitian)**: Dengan exposure seragam `158.852` window, `Rule-Based Detection` (`2/4` event, delay median `1.097,5 m`), `Isolation Forest` (`2/4` event, `9,45` ep/hari), dan `Local Outlier Factor` (`1/4` event, `6,71` ep/hari) semuanya melewatkan kebocoran udara awal (`event_1` & `event_2`).
- **RM3 (Konteks, Residual, & Persistensi)**: Mengganti `R0` menjadi `R2_phase` disertai `k=3` pada `M01_R2_residual_k3` mencapai `4/4` event recall (termasuk `event_4`) dengan beban non-event `0,477` episode/hari. **Nuansa wajib**: pada pengembangan pra-event, `R2` memangkas MAE di Fold B (`-11,2%` vs `R0`) namun tidak selalu lebih baik di setiap fold (Fold A mengalami shift `-1,176 bar/min` di `loaded`); efek tingkat event untuk `R_global` dan `R1` belum diisolasi secara penuh; dan dominasi varians `z_LOF` (`83,6%–93,3%`) pada `M06`/`M07` merupakan pengamatan korelasional dari skala heavy-tail, bukan bukti kausal langsung atas delay Event 4.

## 4. Trade-Off Model & Keterbatasan Wajib
- **Tanpa persistensi (`M01 k=1`)**: recall `4/4`, macro coverage `56,63%`, delay `6,0 m`, namun episode non-event naik ke `2,966`/hari.
- **Dengan `k=3` (`M01_R2_residual_k3`)**: episode non-event turun ke `0,477`/hari sambil mempertahankan `4/4` event (coverage `34,95%`, delay median `22,5 m`). Sebaliknya `k=3` tanpa konteks fisik menjatuhkan `IF_k3` (`1/4`) dan `LOF_k3` (`0/4`).
- **Keterbatasan**: (1) Tidak ada label normal terverifikasi di luar 4 event; (2) Evaluasi 4 event bersifat retrospektif eksploratif; (3) State berasal dari heuristik `Motor_current`, bukan log PLC; (4) `starting` hanya punya `6` baris training; (5) Deteksi anomali bukan prediksi waktu kegagalan (*failure prediction*).

## 5. Klaim yang DILARANG di Slide / Presentasi
- Akurasi 100% / error nol.
- Penurunan *false positive* yang terverifikasi (karena tidak ada label normal di luar 4 event).
- *Failure prediction* / prediksi kerusakan atau Sisa Masa Pakai (RUL).
- Keunggulan tervalidasi independen (*independently validated superiority*).
- Klaim kausal komponen fusi (`IF`/`LOF`) terhadap delay spesifik.
- Kesiapan produksi (*production readiness*).

## 6. Lokasi Figur & Tabel Sumber Presentasi
- Master Metrics & Event Results: `outputs/scientific_freeze/MASTER-METRICS.csv`, `outputs/scientific_freeze/EVENT-RESULTS.csv`
- Diagram Alur Kandidat Utama: `outputs/presentation_ready/diagrams/method-formulation-diagram.png` (dan `.svg`)
- Figur & Tabel Utama: `outputs/presentation_ready/figures_phase1_4/`, `outputs/presentation_ready/figures_phase1_5/`, `outputs/presentation_ready/figures_phase1_6/`, `outputs/presentation_ready/figures_rm1_actual/`, `outputs/presentation_ready/tables/`
- Screenshots Workstation Terverifikasi: `outputs/scientific_freeze/screenshots/`
