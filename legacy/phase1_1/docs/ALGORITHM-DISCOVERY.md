# Algorithm Discovery

## Tujuan

Phase 1.1 mencari kontribusi algoritmik yang dapat dijelaskan mahasiswa dan diuji secara adil. Tahap ini belum mengesahkan novelty atau efektivitas metode STRL.

## Temuan yang sudah didukung data

1. Operating state dapat dipisahkan secara transparan memakai Motor_current dan dikonfirmasi dengan pola COMP, MPG, TP2, TP3, serta Reservoirs.
2. TP3 dan Reservoirs bergerak sangat berdekatan sehingga keduanya dapat dipakai sebagai pasangan tekanan, tetapi juga berpotensi redundant.
3. Loaded state memiliki median pressure recovery 0,756 bar/menit dan share rate positif 79,89%.
4. Off dan offloaded memiliki median recovery negatif. Pola ini menunjukkan bahwa satu expected pressure recovery global berisiko menghasilkan alarm palsu pada transisi state.
5. Isolation Forest lebih sensitif daripada LOF pada protokol development ini, tetapi coverage keduanya belum cukup untuk menyimpulkan metode terbaik.

## Hipotesis yang didukung sementara

- Expected pressure recovery sebaiknya dikondisikan pada operating state.
- Temporal persistence berpotensi mengurangi alarm sesaat akibat switching sensor.
- Residual tekanan dapat menjadi sinyal tambahan karena baseline global tidak membedakan recovery saat loaded dan penurunan tekanan saat offloaded.

## Hipotesis yang belum didukung

- State conditioning pasti meningkatkan event coverage.
- Fusion IF dan LOF pasti mengalahkan detektor tunggal.
- STRL memiliki novelty akademik.
- Alarm residual dapat disebut early warning.

Keempat pernyataan tersebut membutuhkan eksperimen dan pemeriksaan related work.

## Kemiripan metode yang wajib diperiksa

Kandidat STRL berpotensi beririsan dengan:

- Residual-based anomaly detection
- State-aware atau regime-aware anomaly detection
- CUSUM dan statistical process control
- Sequential change detection
- Persistence atau run-length alarm filtering
- Forecasting-based predictive maintenance

Karena itu nama STRL hanya label kerja. Paper tidak boleh menyebutnya metode baru sebelum pencarian literatur primer menunjukkan pembeda yang jelas.

## Rencana eksplorasi berikutnya

1. Bangun expected recovery sederhana berbasis median per state sebagai pembanding yang mudah dijelaskan.
2. Uji model causal berikutnya seperti robust linear regression atau gradient boosting pada trailing features.
3. Hitung residual pressure recovery dan bandingkan residual-only dengan IF serta LOF.
4. Tambahkan persistence filter dengan parameter yang dikunci dari calibration normal.
5. Jalankan ablation tanpa menggunakan empat event untuk memilih bobot atau threshold.
6. Lakukan leave-one-event-out sensitivity analysis hanya sebagai analisis ketidakpastian, bukan sebagai alasan untuk memilih konfigurasi terbaik setelah melihat test.

## Keputusan Phase 1.1

MetroPT-3 tetap layak sebagai jalur utama dengan status **Conditional GO**. Data mendukung investigasi state-conditioned recovery, tetapi jumlah event berlabel dan remainder yang tidak berlabel membatasi klaim generalisasi.
