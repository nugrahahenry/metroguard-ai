# Proposed Algorithm V0

## Nama kerja

**State-Conditioned Temporal Recovery Learning (STRL)**

Nama ini hanya label eksplorasi. Belum ada klaim novelty dan belum ada implementasi final.

## Intuisi

Alarm tidak hanya menanyakan apakah satu titik terlihat aneh. Alarm juga menanyakan apakah tekanan pulih sesuai kondisi kompresor saat itu dan apakah penyimpangan tersebut bertahan cukup lama.

## Formulasi awal

Untuk window waktu `t`:

1. `s_IF(t)` adalah anomaly score Isolation Forest.
2. `s_LOF(t)` adalah anomaly score Local Outlier Factor.
3. `r(t)` adalah perubahan Reservoirs per menit pada gap timestamp yang valid.
4. `g_state` mempelajari expected recovery dari operating state dan fitur trailing.
5. `e(t) = r(t) - g_state(x_t)` adalah residual recovery.
6. `q(t) = max(0, -e(t))` memberi bobot pada recovery yang lebih buruk dari expected.
7. Semua score dinormalisasi menggunakan calibration set sebelum failure event pertama.
8. Candidate fusion score adalah:

```text
score(t) = w_if * z(s_IF(t))
         + w_lof * z(s_LOF(t))
         + w_recovery * z(q(t))
```

9. Alarm aktif jika score melewati threshold selama `k` window berturut-turut.

## Batas kausal

Model hanya boleh memakai data sampai akhir window saat alarm dihitung. Jika `g_state` dilatih untuk memprediksi recovery window berikutnya, residual baru dapat dihitung setelah recovery tersebut terobservasi. Karena itu hasilnya harus disebut **recovery degradation detection**, bukan early warning, kecuali lead time sebelum onset dapat dibuktikan secara eksplisit.

Tidak boleh memakai centered rolling window, backward fill, random split, atau threshold yang dipilih dari empat failure event.

## Ablation wajib

| Eksperimen | Komponen |
| --- | --- |
| A | Isolation Forest |
| B | Local Outlier Factor |
| C | State-conditioned recovery residual |
| D | IF + LOF |
| E | IF + LOF + residual |
| F | IF + LOF + residual + persistence |

Semua eksperimen harus memakai window, split waktu, dan aturan evaluasi yang sama.

## Parameter yang harus dikunci sebelum held-out evaluation

- Ukuran window
- Lag dan trailing horizon
- Definisi operating state
- Jenis model expected recovery
- Bobot fusion
- Threshold
- Nilai persistence `k`
- Aturan episode alarm

Parameter dapat dipilih dari training dan calibration normal. Failure event hanya dipakai untuk evaluasi akhir dan analisis error.

## Kriteria keberhasilan

STRL belum dianggap berhasil hanya karena mendeteksi lebih banyak event. Kandidat harus menunjukkan trade-off yang lebih baik pada sekurang-kurangnya dua dimensi berikut tanpa menaikkan dimensi lain secara tidak wajar:

- Event coverage
- Detection delay
- False alarm episodes per observed day
- Alarm duration
- Konsistensi lintas event

## Risiko utama

- Empat failure event tidak cukup untuk klaim generalisasi luas.
- Residual recovery dapat mendeteksi kerusakan setelah tekanan mulai turun, bukan sebelum onset.
- Operating state hasil threshold Motor_current adalah heuristic.
- Fusion score bisa hanya menambah kompleksitas tanpa informasi baru.
- Kemiripan dengan residual detection, state-aware detection, CUSUM, dan sequential change detection harus ditinjau melalui literatur primer.
