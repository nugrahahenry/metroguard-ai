# Operating State Analysis

## Status

Analisis ini adalah artefak Phase 1.1. Angka berasal dari CSV MetroPT-3 lokal dan tidak memakai failure event untuk memilih parameter model.

Sumber resmi menjelaskan anchor Motor_current yang mendekati 0 A ketika compressor off, 4 A ketika offloaded, 7 A ketika under load, dan 9 A ketika starting. Sumber yang sama menjelaskan bahwa COMP dan MPG merupakan sinyal digital yang berkaitan dengan intake valve, sedangkan TP3 dan Reservoirs mengukur tekanan yang seharusnya berdekatan.

Sumber

- [UCI MetroPT-3 Dataset](https://archive.ics.uci.edu/dataset/791/metropt+3+dataset)
- [Dataset DOI](https://doi.org/10.24432/C5VW3R)

## Aturan state untuk audit

Analisis eksplorasi memakai aturan transparan berikut.

| State | Rentang Motor_current |
| --- | ---: |
| `off` | kurang dari 1,0 A |
| `offloaded` | 1,0 sampai kurang dari 5,5 A |
| `loaded` | 5,5 sampai kurang dari 8,5 A |
| `starting` | minimal 8,5 A |

Rentang ini adalah operational heuristic yang dibuat dari anchor dokumentasi. Rentang tersebut belum dibuktikan sebagai state machine resmi dari sistem kompresor.

## Temuan aktual

| State | Baris | Share baris | Durasi total jam | Median durasi run menit | P10 sampai P90 menit |
| --- | ---: | ---: | ---: | ---: | ---: |
| `off` | 829.000 | 54,65% | 2.296,42 | 11,73 | 4,30 sampai 23,47 |
| `offloaded` | 486.325 | 32,06% | 1.343,92 | 0,17 | 0,17 sampai 6,93 |
| `loaded` | 201.600 | 13,29% | 566,07 | 0,83 | 0,17 sampai 2,15 |
| `starting` | 23 | 0,002% | 0,06 | 0,17 | 0,15 sampai 0,17 |

Transisi yang paling sering adalah `loaded` ke `offloaded` sebanyak 25.212 kali dan `offloaded` ke `loaded` sebanyak 24.577 kali. Pola ini mendukung pemodelan berbasis state karena data memiliki siklus kerja berulang.

Ringkasan sensor berdasarkan state menunjukkan pemisahan yang kuat.

- `loaded` memiliki rata-rata Motor_current 5,887 A, TP2 9,232 bar, TP3 9,030 bar, dan Reservoirs 9,029 bar.
- `off` memiliki rata-rata Motor_current 0,041 A, COMP 0,992, MPG 0,992, dan tekanan TP3 serta Reservoirs sekitar 8,68 bar.
- `offloaded` memiliki rata-rata Motor_current 3,884 A, COMP 0,919, MPG 0,906, dan TP3 serta Reservoirs sekitar 9,48 bar.
- `starting` hanya memiliki 23 baris sehingga belum cukup untuk analisis statistik terpisah.

## Hubungan sensor

Korelasi Pearson dihitung pada setiap baris kelima untuk mengurangi beban visualisasi. Korelasi bukan bukti hubungan sebab akibat.

- TP3 dan Reservoirs memiliki korelasi 0,999993. Keduanya dapat membawa informasi yang sangat berulang.
- COMP dan MPG memiliki korelasi 0,984788. Keduanya berpotensi redundant sebagai input bersamaan.
- Motor_current berkorelasi 0,697390 dengan TP2.
- Motor_current berkorelasi -0,680357 dengan COMP dan -0,682572 dengan MPG.
- Motor_current berkorelasi 0,412421 dengan Reservoirs.

## Pressure recovery

Pressure recovery dihitung sebagai perubahan Reservoirs per menit pada gap timestamp yang valid. Gap lebih dari 60 detik tidak dipakai untuk menghitung rate. Operating-state run juga diputus ketika gap melebihi 60 detik.

| State | Median rate bar/menit | P10 | P90 | Share rate positif |
| --- | ---: | ---: | ---: | ---: |
| `loaded` | 0,756 | -0,013 | 1,356 | 79,89% |
| `off` | -0,072 | -0,120 | -0,036 | 0,15% |
| `offloaded` | -0,108 | -0,228 | -0,048 | 4,57% |
| `starting` | -0,108 | -0,665 | -0,060 | 0,00% |

Perbedaan ini mendukung hipotesis bahwa expected pressure recovery perlu dikondisikan pada operating state. Hipotesis tersebut belum membuktikan bahwa residual recovery akan meningkatkan deteksi failure.

## Artefak visual

- [Durasi operating state](../outputs/figures/operating-state/operating-state-duration.png)
- [Frekuensi transisi state](../outputs/figures/operating-state/state-transition-frequency.png)
- [Korelasi sensor](../outputs/figures/sensor-relationships/sensor-correlation-heatmap.png)
- Replay tekanan dan motor current tersedia untuk `event_1` sampai `event_4` di `outputs/figures/pressure-recovery/`.

## Batas interpretasi

Halaman UCI mencantumkan 1 Hz pada bagian informasi logging dan 0,1 Hz pada bagian tambahan. Audit lokal menemukan median gap 10 detik, sehingga analisis ini memakai timestamp aktual dan tidak memaksakan frekuensi sampling dari satu kalimat dokumentasi.

Data tidak memiliki label normal lengkap. Baris di luar empat interval laporan tidak boleh disebut true negative atau false positive tanpa asumsi tambahan.
