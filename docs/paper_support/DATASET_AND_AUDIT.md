# Dataset and Audit — UCI MetroPT-3

## 1. Source Provenance
- **Dataset**: MetroPT-3 (`MetroPT3(AirCompressor).csv`), UCI Machine Learning Repository ID 791 (`https://doi.org/10.24432/C5VW3R`, CC BY 4.0).
- **Verified SHA-256**: `db30ccb4ea402e3c8bf2c99db06e288d4f2a772f6928f9dbe26a920d69793e24`.
- **Raw Volume**: `1,516,948` rows, spanning `2020-02-01 00:00:00` to `2020-09-01 03:59:50` (dataset local clock, timezone-naive).
- **Columns**: `15` process signals (7 analog, 8 digital) + `timestamp` (`Unnamed: 0` excluded prior to modeling).

## 2. Integrity and Timing Audit
- **Duplicate Full Rows / Duplicate Timestamps**: `0` duplicate full rows, `0` duplicate timestamps.
- **Missing Sensor Cells**: `0` missing cells across all 15 sensors.
- **Sampling Cadence**: Median inter-sample gap is `10.0 s` (~0.1 Hz), reconciling UCI metadata ambiguity between 1 Hz and 0.1 Hz.
- **Temporal Discontinuities**: `363` inter-sample gaps exceed `15 s` (`raw_gaps_over_limit`), including `160` gaps exceeding `1 hour`.
- **Calendar Window Audit (60 s windows)**:
  - `252,720` non-empty windows
  - `251,847` usable windows (`>= 5` samples, single segment, boundary gap `<= 15 s`, complete sensors)
  - `873` rejected non-empty windows
  - `54,240` empty calendar minutes

## 3. Sensor Inventory (15 Signals)
- **Analog (7)**: `TP2` (compressor pressure, bar), `TP3` (pneumatic panel pressure, bar), `H1` (cyclonic separator drop/pressure, bar), `DV_pressure` (dryer tower exhaust drop; ~0 bar loaded, bar), `Reservoirs` (downstream reservoir pressure, bar), `Oil_temperature` (compressor oil temp, °C), `Motor_current` (single-phase motor current, A).
- **Digital (8)**: `COMP` (intake valve), `DV_eletric` (outlet valve control), `Towers` (active dryer tower), `MPG` (loaded start < 8.2 bar), `LPS` (low-pressure switch < 7 bar), `Pressure_switch` (dryer discharge detection), `Oil_level` (below normal oil level), `Caudal_impulses` (air flow pulse count).

## 4. Reported Failure Events (Benchmark Intervals)
| Event ID | Start | End | Type | Eligible Windows |
|---|---|---|---|---:|
| `event_1` | `2020-04-18 00:00:00` | `2020-04-18 23:59:00` | Air leak | 1,434 |
| `event_2` | `2020-05-29 23:30:00` | `2020-05-30 06:00:00` | Air leak | 391 |
| `event_3` | `2020-06-05 10:00:00` | `2020-06-07 14:30:00` | Air leak | 2,859 |
| `event_4` | `2020-07-15 14:30:00` | `2020-07-15 19:00:00` | Air leak | 268 |

*Note*: Remainder of the dataset outside these four intervals is **not** verified normal; documented UCI metadata typos (e.g., E2 maintenance note "30 Apr" prior to May 29–30 event) are noted in `dataset-audit.md` and excluded from modeling assumptions.
