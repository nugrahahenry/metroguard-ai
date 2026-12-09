# MetroGuard AI — Scientific Parity Report

**Referensi Sumber Kebenaran:**
- Commit Scientific Freeze: `d721d17c486b94ea9ce791da7ceb5fa9c204a836`
- File Beku: `outputs/scientific_freeze/MASTER-METRICS.csv`, `outputs/scientific_freeze/EVENT-RESULTS.csv`, `outputs/scientific_freeze/MODEL-CONFIGURATION.json`, `outputs/scientific_freeze/EVIDENCE-MANIFEST.json`
- Dataset Mentah: `data/raw/MetroPT3(AirCompressor).csv` (SHA-256: `db30ccb4ea402e3c8bf2c99db06e288d4f2a772f6928f9dbe26a920d69793e24`, `1,516,948` baris data)
- Log Aktual: `outputs/final_submission/logs/scientific-parity-verification.log` dan `outputs/final_submission/logs/research-studio-check.log`

---

## 1. Paritas Metrik Target `M01_R2_residual_k3` (Global P99.5 · Native Support)

Seluruh angka diuji secara terprogram terhadap artefak beku (`MASTER-METRICS.csv`, `MODEL-CONFIGURATION.json`, `EVENT-RESULTS.csv`), rekomputasi penuh dari dataset mentah (`verify_scientific_integrity()`), dan rerun pipeline terisolasi (`src.phase1_6`). **Tidak ada ketidaksesuaian (`0` mismatches).**

| Parameter Uji | Target Referensi | Hasil Aktual Teramati (Frozen + Rerun) | SQLite / UI Konsisten? | Status |
|---|---|---|---|---|
| Detected events | `4/4` | `4/4` (`detected_events=4`, `observable_events=4`) | Ya | **PASS** |
| Macro event coverage | `34,9511075631%` | `34.951107563149364%` (`0.34951107563149364`) | Ya (`34.95%` di UI) | **PASS** |
| Micro event coverage | `31,1995153473%` | `31.199515347334412%` (`0.3119951534733441`) | Ya (`31.20%`) | **PASS** |
| Median detection delay | `22,5 menit` | `22.5` menit | Ya (`22.5`) | **PASS** |
| Maximum detection delay | `32 menit` | `32.0` menit (pada `event_4`) | Ya (`32.0`) | **PASS** |
| Non-event alarm episodes | `51` | `51` (`0.4772022846` ep/hari) | Ya (`51`) | **PASS** |
| Non-event alarm duration | `275 menit` | `275.0` menit | Ya | **PASS** |
| Eligible windows | `158.852` | `158,852` | Ya | **PASS** |
| Supported windows | `158.808` | `158,808` | Ya | **PASS** |
| Unknown windows | `44` | `44` (tidak diisi nol / `NaN`) | Ya | **PASS** |
| Global threshold | `0,961340000000002` | `0.961340000000002` | Ya (`0.9613` / `0.96`) | **PASS** |

---

## 2. Paritas Pembanding Utama & Evaluasi Per Kejadian

### 2.1 Ringkasan Pembanding Terdokumentasi (`MASTER-METRICS.csv`)

| Model | Cakupan Evaluasi | Dukungan | k | Detected | Macro Coverage | Median Delay | Non-Event Ep (Ep/Hari) | Status |
|---|---|---|---:|---:|---:|---:|---:|---|
| **`M01_R2_residual_k3`** | `retrospective_exploratory` | `native` | 3 | `4/4` | `34.9511075631%` | `22.5 m` | `51` (`0.4772`) | **PASS** |
| **`E06_STRL`** | `reviewed_benchmark_frozen` | `legacy_0fill_r0` | 3 | `3/4` | `3.8274787316%` | `28.0 m` | `43` (`0.4023`) | **PASS** |
| **`E00_rule`** | `reviewed_benchmark_frozen` | `all_eligible` | 1 | `2/4` | `8.4042340762%` | `1097.5 m` | `100` (`0.9357`) | **PASS** |
| **`E01_IF`** | `reviewed_benchmark_frozen` | `all_eligible` | 1 | `2/4` | `4.3517655688%` | `144.0 m` | `1010` (`9.4505`) | **PASS** |
| **`E02_LOF`** | `reviewed_benchmark_frozen` | `all_eligible` | 1 | `1/4` | `0.0174886324%` | `1752.0 m` | `717` (`6.7089`) | **PASS** |

### 2.2 Jejak Event 4 & Penanganan Ketidakpastian pada SQLite Cache (`metroguard_replay.sqlite`)

1. **Event 4 — `M01_R2_residual_k3` (`2020-07-15 14:30:00` – `19:00:00`):**
   - Window `idx=101671` (`15:00:00`): `score=1.066133`, `raw_alarm=1`, `streak=1`, `alarm=0`
   - Window `idx=101672` (`15:01:00`): `score=1.092000`, `raw_alarm=1`, `streak=2`, `alarm=0`
   - Window `idx=101673` (`15:02:00`): `score=1.082667` (`> 0.96134`), `raw_alarm=1`, `streak=3`, `alarm=1` -> **Alarm pertama terpicu (+32.0 menit dari onset `14:30:00`)**
   - Total pada Event 4: `45` alarm window dari `268` eligible (`267` native supported, cakupan `16.7910%`), skor puncak `1.632`.
2. **Event 4 — `E06_STRL`:** `detected=False` (`0` alarm window terkonfirmasi pada Event 4; `E05` hanya menghasilkan 7 hit mentah dengan streak maksimal 2 sehingga `E06` k=3 melewatkannya).
3. **Penanganan `Unknown` & Continuity Gap (`metroguard_replay.sqlite`):**
   - Contoh window `unknown`: `idx=26587` (`2020-05-12 17:49:00`), `known=0`, `raw_alarm=0`, `streak=0`, `alarm=0`.
   - Contoh batas *continuity gap*: `idx=19` (`2020-04-18 00:25:00`, transisi `continuity_id 158 -> 159`), meskipun `raw_alarm=1`, `streak` diset ulang menjadi `1` (`alarm=0`) dan tidak mewarisi streak dari segmen sebelum gap.
