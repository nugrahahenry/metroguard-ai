# Kesimpulan Penelitian Sementara (RM1–RM3) & Keterbatasan — MetroGuard AI

**Judul**: Pengembangan Metode Deteksi Anomali Temporal Berbasis Kondisi Operasional pada Kompresor Kereta Metro (Studi Kasus: Dataset MetroPT-3)  
**SHA-256 Dataset**: `db30ccb4ea402e3c8bf2c99db06e288d4f2a772f6928f9dbe26a920d69793e24`  

---

## RM1 — Karakteristik Data Sensor & Pola Kondisi Operasional APU
- **Integritas & Cakupan Waktu**: `1.516.948` baris observasi (`2020-02-01` s.d. `2020-09-01`), `0` duplikat, `0` sel sensor kosong, jarak sampel median `10,0 s` (~0,1 Hz). Terdapat `363` gap `> 15 s` (`160` gap `> 1 jam`), menghasilkan `251.847` window 60 s layak dan `54.240` menit kalender kosong.
- **Distribusi Kondisi Operasional (Training-Only, `450.279` baris)**:
  - `off` (`< 1,0 A`): `62,79%` (`282.733` baris)
  - `offloaded` (`1,0–<5,5 A`): `26,81%` (`120.732` baris)
  - `loaded` (`5,5–<8,5 A`): `10,40%` (`46.808` baris)
  - `starting` (`>= 8,5 A`): `6` baris (tidak cukup untuk estimasi referensi recovery)
- **Dinamika Pemulihan Tekanan Bersyarat State (`R0`)**: Tekanan `Reservoirs` hanya naik sistematis saat `loaded` (median `+0,984 bar/min`), sedangkan pada `offloaded` (`-0,084 bar/min`) dan `off` (`-0,060 bar/min`) cenderung stasioner/menurun perlahan. Konteks tekanan awal (`R1`) dan usia state (`R2`) membedakan fase awal pengisian (`loaded/8–<9 bar <60s`: `+1,248 bar/min`) dari fase mapan (`>=60s`: `+0,060 bar/min`).

---

## RM2 — Kemampuan Baseline (`Isolation Forest`, `Local Outlier Factor`, `Rule-Based Detection`)
Pada `158.852` window review dengan exposure seragam (Phase 1.4 frozen benchmark):
- **`Rule-Based Detection` (`E00_rule`: `Reservoirs_min < 7 bar` atau `LPS_max > 0`, fixed rule threshold `0,5`)**: `2/4` event terdeteksi (`event_3`, `event_4`), macro coverage `8,40%`, median delay `1.097,5 menit`, beban `0,936` episode/hari. Aturan ambang rendah baru bereaksi terlambat setelah kebocoran parah.
- **`E01_IF`**: `2/4` event terdeteksi (`event_3`, `event_4`), macro coverage `4,35%`, median delay `144,0 menit`, beban `9,450` episode/hari (`1.010` episode).
- **`E02_LOF`**: `1/4` event terdeteksi (`event_3`), macro coverage `0,02%`, delay `1.752,0 menit`, beban `6,709` episode/hari (`717` episode).
- **Kesimpulan RM2**: Ketiga baseline tanpa konteks fisik-temporal gagal menangkap kebocoran udara awal (`event_1` dan `event_2` terlewat oleh ketiganya) serta menghasilkan alarm episode non-event yang tinggi untuk IF/LOF.

---

## RM3 — Pengaruh Konteks Operasional, Residual Pemulihan Tekanan, & Persistensi Temporal
1. **Konteks Recovery (`R_global` -> `R0` -> `R1` -> `R2`)**:
   - Pada Fold B dev (`60/20/20`), pengkondisian state (`R0`) menurunkan MAE `17,8%` vs `R_global` (`0,0862` vs `0,1049 bar/min`), dan konteks tekanan + usia state (`R2`) menurunkannya lagi menjadi `0,0766 bar/min` (`-11,2%` vs `R0`).
   - Namun `R2` **tidak** selalu memperbaiki estimasi recovery di setiap fold pengembangan: pada Fold A dev (`40/20/20`), pergeseran distribusi di state `loaded` (bias `-1,176 bar/min`) membuat `R0`/`R2` bernilai MAE lebih tinggi daripada `R_global`, menegaskan perlunya perhatian pada non-stasioneritas.
2. **Dampak Residual `R2_phase` dibanding `R0_state` (Phase 1.6 Retrospektif Global P99.5)**:
   - Mengganti `R0` (`M00`) menjadi `R2` (`M01`) meningkatkan performa deteksi retrospektif dibanding `R0` (`4/4` recall, delay median turun `12,5 -> 6,0 menit`, macro coverage naik `6,03% -> 56,63%` pada `2,966` episode/hari). Perlu dicatat bahwa efek tingkat event secara individual untuk `R_global` dan `R1` belum diisolasi secara penuh.
3. **Kontrol Persistensi Temporal (`k=3`) & Kandidat Demonstrasi Terpilih**:
   - Persistensi `k=3` menekan alarm non-event pada **semua** model, tetapi **menjatuhkan recall baseline tanpa konteks** (`M02_IF_k3`: `1/4` event; `M03_LOF_k3`: `0/4` event).
   - Sebaliknya, model yang ditopang `R2` tetap mendeteksi **`4/4` event** (termasuk `event_4` yang sebelumnya terlewat oleh *legacy hybrid candidate* `E06_STRL`):
     - **`M01_R2_residual_k3`** (*Selected Demonstration Candidate*, global P99.5 = `0,96134`): `4/4` event (`27m / 0m / 18m / 32m`), macro coverage `34,9511%` (micro `31,1995%`), median delay `22,5 m`, beban `0,4772` ep/hari (`51` episode, `275` menit).
     - `M04_IF_R2_k3` (ablation control, global): `4/4` event, `34,97%` coverage, `22,5 m` delay, `0,477` ep/hari.
     - `M07_M06_k3` (hybrid comparison, global): `4/4` event, `36,32%` coverage, `13,5 m` delay, `0,683` ep/hari (`73` episode).
4. **Threshold Global vs State-Conditioned & Ketimpangan Varians Fusi**:
   - Threshold state-conditioned P99.5 tanpa persistensi justru menaikkan beban alarm di state tenang (`M01`: `30,925` ep/hari vs `2,966` global); bersama `k=3`, `M07_M06_k3` menjadi `0,533` ep/hari (`4/4` event, `21,70%` coverage).
   - Pada fusi equal-weight `M06`/`M07`, `z_LOF` menyumbang `83,6%–93,3%` varians total (`z_IF` hanya `1,2%–2,7%`) akibat skala *heavy-tail* skor LOF; temuan ini menggambarkan ketimpangan kontribusi varians antar-komponen dan observasi bahwa delay Event 4 pada `M07_M06_k3` (`228 m`) lebih lama dibanding `M01_R2_residual_k3` (`32 m`), tanpa mengklaim kausalitas mekanistik tunggal.

---

## Keterbatasan Utama (Wajib Disampaikan)
1. **Tidak ada label normal terverifikasi di luar 4 interval event**: alarm non-event bukan false positive pasti, sehingga tidak boleh mengklaim pengurangan false positive terverifikasi.
2. **Evaluasi 4 event bersifat retrospektif eksploratif** (event sudah diinspeksi sejak Phase 1.1), bukan uji out-of-sample independen; `M01_R2_residual_k3` berstatus *selected demonstration candidate*, bukan model produksi tervalidasi.
3. **State berasal dari heuristik `Motor_current`** (dengan state window sebagai modus state sampel mentah) dan `starting` hanya memiliki 6 baris training (memaksa fallback threshold global dan `NaN` untuk recovery).
4. **Deteksi anomali != prediksi kegagalan**: delay dihitung dari `event_start`; `delay = 0` mencerminkan window 60 detik tepat sebelum onset, bukan bukti *lead time* prognostik.
5. **Efek individual `R_global` & `R1` di level event** belum diisolasi tersendiri terhadap benchmark 4 event.
