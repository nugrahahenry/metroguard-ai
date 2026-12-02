# Baseline Limitations

## Protokol pengembangan

Baseline memakai window selesai satu menit dengan 57 fitur. Fitur analog diringkas dengan mean, standard deviation, minimum, maksimum, nilai pertama, nilai terakhir, dan delta. Fitur digital diringkas dengan mean.

Training dan calibration hanya memakai data sebelum failure event pertama. Training mengambil maksimal 50.000 window untuk Isolation Forest dan 15.000 window untuk Local Outlier Factor. Threshold ditetapkan sebagai percentile 99,5 dari skor pada chronological calibration set.

Tidak ada failure event yang dipakai untuk memilih threshold. Detail protokol disimpan di [baseline-protocol.json](../outputs/metrics/baseline-protocol.json).

## Hasil aktual

| Model | Event terdeteksi | Coverage rata-rata | Median detection delay | Alarm episode non-event per hari | Runtime detik |
| --- | ---: | ---: | ---: | ---: | ---: |
| Isolation Forest | 4 dari 4 | 16,83% | 122,5 menit | 8,28 | 2,40 |
| Local Outlier Factor | 1 dari 4 | 0,017% | 2.022 menit | 5,55 | 7,63 |

Rincian event tersedia di [baseline-event-results.csv](../outputs/metrics/baseline-event-results.csv). Alarm episode non-event dihitung mulai setelah calibration selesai pada 17 April 2020 pukul 23:59. Perhitungan ini tetap bukan false positive terverifikasi karena remainder dataset tidak berlabel.

Isolation Forest mendeteksi seluruh event, tetapi coverage event 1 hanya 0,97%, event 2 13,30%, event 3 50,82%, dan event 4 2,22%. Detection delay terendahnya 28 menit pada event 3.

Local Outlier Factor hanya mendeteksi event 3, dengan dua alarm window dari 2.863 window event dan detection delay 2.022 menit. Ini menunjukkan bahwa neighborhood lokal yang dipelajari dari periode normal belum stabil ketika pola siklus dan tekanan berubah.

## Kelemahan yang teramati

1. Isolation Forest memberi alarm pada sebagian kecil window event. Deteksi event tidak sama dengan coverage failure.
2. Local Outlier Factor sangat sensitif terhadap skala, ukuran sample training, jumlah tetangga, dan distribusi operating state.
3. Kedua baseline bekerja pada snapshot window dan belum memiliki temporal persistence.
4. Threshold 99,5% adalah aturan development untuk audit, bukan threshold final.
5. Alarm di luar event tidak dapat disebut false positive secara pasti karena remainder dataset tidak berlabel.
6. Korelasi TP3 dan Reservoirs hampir sempurna, sehingga fitur redundant dapat memengaruhi geometry LOF dan interpretasi importance.
7. Pressure recovery berubah tanda dan besarannya antar-state. Model global dapat mengira transisi normal sebagai anomali.

## Implikasi untuk metode usulan

Kandidat metode harus diuji terhadap kelemahan tersebut melalui ablation.

- State-conditioned residual tanpa IF dan LOF
- IF dan LOF tanpa residual
- Fusion IF, LOF, dan residual
- Fusion dengan temporal persistence

Peningkatan tidak boleh dinilai hanya dari jumlah event yang terdeteksi. False alarm episode, detection delay, alarm duration, coverage, dan keterbatasan label harus dilaporkan bersama-sama.
