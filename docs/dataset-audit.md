# Dataset Audit – MetroPT-3 (Samuel, diperiksa 2 Des 2026)

Sumber utama: UCI MetroPT-3, https://doi.org/10.24432/C5VW3R (CC BY 4.0). Audit ini dari halaman UCI dan makalah terbuka; CSV belum diperiksa langsung (belum bisa diunduh dari sini).

## Tabel 1 – 15 sensor (untuk Marcelleon, Bab III 3.2)
| No | Sinyal | Tipe | Satuan | Fungsi (menurut UCI) |
|---|---|---|---|---|
| 1 | TP2 | Analog | bar | Tekanan pada kompresor |
| 2 | TP3 | Analog | bar | Tekanan di panel pneumatik |
| 3 | H1 | Analog | bar | Penurunan tekanan saat filter separator siklonik membuang |
| 4 | DV_pressure | Analog | bar | Penurunan tekanan saat menara pengering membuang; 0 = kompresor berbeban |
| 5 | Reservoirs | Analog | bar | Tekanan reservoir hilir, mendekati TP3 |
| 6 | Motor_current | Analog | A | Arus satu fasa motor 3 fasa (~0 A mati, ~4 A offloaded, ~7 A berbeban, ~9 A start) |
| 7 | Oil_temperature | Analog | °C | Suhu oli kompresor |
| 8 | COMP | Digital | – | Sinyal katup intake; aktif saat tidak ada intake (mati/offloaded) |
| 9 | DV_electric | Digital | – | Kontrol katup outlet; aktif saat berbeban |
| 10 | TOWERS | Digital | – | Menara pengering aktif (tidak aktif = menara 1, aktif = menara 2) |
| 11 | MPG | Digital | – | Start kompresor berbeban saat tekanan APU < 8,2 bar |
| 12 | LPS | Digital | – | Aktif saat tekanan < 7 bar |
| 13 | Pressure_switch | Digital | – | Mendeteksi pembuangan menara pengering |
| 14 | Oil_level | Digital | – | Aktif saat oli di bawah level normal |
| 15 | Caudal_impulse | Digital | – | Hitungan pulsa aliran udara APU ke reservoir |

## Tabel 2 – 4 event (untuk Marcelleon dan Henry)
| Event | Awal | Akhir | Jenis / tingkat | Catatan di UCI |
|---|---|---|---|---|
| E1 | 18/4/2020 00:00 | 18/4/2020 23:59 | Air leak / High stress | Report #1 |
| E2 | 29/5/2020 23:30 | 30/5/2020 06:00 | Air leak / High stress | Berlabel "#1" lagi; catatan perawatan "30 Apr 12:00" |
| E3 | 5/6/2020 10:00 | 7/6/2020 14:30 | Air leak / High stress | Report #3; perawatan 8 Jun 16:00 |
| E4 | 15/7/2020 14:30 | 15/7/2020 19:00 | Air leak / High stress | Report #4; perawatan 16 Jul 00:00 |

Keempat interval ini cocok dengan daftar di preprint independen Nair dkk. (2024). Zona waktu belum dinyatakan.

## Temuan audit (perlu dicek di CSV dan `Data Description_Metro.pdf`)
1. Frekuensi tidak konsisten di UCI: satu bagian menulis 1 Hz, bagian lain 0,1 Hz. 1.516.948 baris untuk Feb–Agu 2020 (±7 bulan) lebih cocok dengan jarak rata-rata ±10 detik daripada 1 Hz. Hitung dari timestamp.
2. Catatan E2 menyebut perawatan "30 Apr", sebelum event (29–30 Mei). Kemungkinan salah ketik (30 Mei?). Jangan dipakai sebelum dikonfirmasi PDF.
3. Penomoran laporan tidak konsisten (dua "#1", tidak ada "#2").
4. Pashami dkk. (2023) menyebut pengumpulan data dua unit APU dimulai 12 Maret 2020, sedangkan UCI menyebut rentang Februari–Agustus 2020. Belum jelas hubungan keduanya.
5. Deskripsi H1 berbeda: UCI "penurunan tekanan saat filter membuang" (bar); Veloso dkk. (2022, preprint) "katup aktif di atas tekanan operasi 10,2 bar".
6. UCI menulis "missing values: none", tetapi gap waktu belum diaudit. Periksa gap, duplikasi, dan reset.
7. Sitasi UCI resmi memakai tahun 2021 dan tidak memuat P. M. Pereira, padahal donasi tercatat 21/3/2023.
8. MetroPT-2 (2022) tidak sama dengan MetroPT-3. Dokumentasi 2022 sendiri berbeda antar rilis (arXiv v3: Jan–Jun 2022, 3 kegagalan; Zenodo V2: 28 Apr–28 Jul 2022, 2 kegagalan). Tidak dipakai.

## Daftar sumber (akses terbuka, ≥2020)
- Davari dkk. (2021a) Sensors 21(17):5739 – CC BY – https://doi.org/10.3390/s21175739
- Davari dkk. (2021b) MetroPT-3 – CC BY 4.0 – https://doi.org/10.24432/C5VW3R
- Gama dkk. (2024) arXiv:2404.14455 – https://arxiv.org/abs/2404.14455
- Mary dkk. (2025) IJACSA 16(8) – https://thesai.org/Downloads/Volume16No8/Paper_54-Predictive_Modeling_for_Metro_Performance.pdf
- Nair dkk. (2024) Research Square preprint (belum peer review, CC BY 4.0) – https://doi.org/10.21203/rs.3.rs-4319916/v1
- Pang dkk. (2021) ACM CSUR 54(2) – https://arxiv.org/abs/2007.02500
- Pashami dkk. (2023) arXiv:2306.05120 – https://arxiv.org/abs/2306.05120
- Schmidl dkk. (2022) PVLDB 15(9):1779–1797 – https://www.vldb.org/pvldb/vol15/p1779-wenig.pdf
- Veloso dkk. (2022) arXiv:2207.05466 – https://arxiv.org/abs/2207.05466 (versi jurnal: Scientific Data, doi 10.1038/s41597-022-01877-3; belum saya buka, jadi sitasi memakai preprint)
- Belum dipakai: Davari dkk. (2021) IEEE DSAA, doi 10.1109/DSAA53316.2021.9564181, makalah asli MetroPT; status akses terbuka belum terverifikasi.
