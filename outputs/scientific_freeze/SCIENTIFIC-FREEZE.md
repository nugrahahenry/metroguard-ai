# METROGUARD AI — SCIENTIFIC FREEZE RECORD

**Freeze Date**: 2026-12-03  
**Dataset SHA-256 (Verified Live)**: `db30ccb4ea402e3c8bf2c99db06e288d4f2a772f6928f9dbe26a920d69793e24`  
**Selected Demonstration Candidate**: `M01_R2_residual_k3` (*Contextual Pressure Recovery + Temporal Persistence*)  
**Scientific Status**: Selected demonstration candidate from single-shot retrospective exploratory Phase 1.6 evaluation; **NOT** an independently validated production model.
**Legacy Hybrid Candidate (Preserved)**: `E06_STRL` (`phase1_4/run_001`).

## Independent Recomputation Verification Checklist
- [x] Chronological train (`74,396`), calibration (`18,599`), and review (`158,852`) split verified strictly `< 2020-04-18 00:00:00` vs `>= 2020-04-18 00:00:00`.
- [x] Causal 60 s windowing (`251,847` usable, `873` rejected, `54,240` empty) with modal sample state (`last_sample` tie-break).
- [x] Training-only `R2_phase` fitting (`pairs_tr`) and calibration-only `Q_0.995` threshold recomputed (`0.961340000000002`, exact match).
- [x] Strict `score > threshold` decision parity verified (`0` discrepancies).
- [x] Temporal persistence (`k=3`) with continuity gap reset (`streak=1` when segment start exceeds threshold; `0` otherwise) and `unknown` reset (`known=False`, `NaN` preserved).
- [x] Separation of `R0` (`windows`) vs `R2` (`recovery_r2`) verified in SQLite cache (`158,852` rows).
- [x] Recomputed `M01_R2_residual_k3` metrics match `retrospective-model-comparison.csv` & `retrospective-event-results.csv` to machine precision.

## Verified `M01_R2_residual_k3` Quantitative Freeze
- Detected Events: **4/4**
- Macro Event Coverage (Eligible): **34.9511075631%** (`0.349511075631`)
- Micro Event Coverage (Eligible): **31.1995153473%** (`0.311995153473`)
- Median Detection Delay: **22.5 min** (Max: **32.0 min**)
- Non-Event Alarm Episodes: **51** (`0.4772022846` / eligible observed day; `153,897` windows = `106.8729` days)
- Non-Event Alarm Duration: **275.0 min**
- Eligible / Supported / Unknown Windows: **158852 / 158808 / 44**
- Global Threshold (`Q_0.995` cal): **0.961340000000002**

### Per-Event First Alarm & Delays (`M01_R2_residual_k3`)
| Event ID | First Alarm Timestamp | Delay (min) | Alarm Windows | Eligible Windows | Native Supported Windows |
|---|---|---:|---:|---:|---:|
| `event_1` | `2020-04-18 00:27:00` | 27.0 | 880 | 1434 | 1434 |
| `event_2` | `2020-05-29 23:30:00` | 0.0 | 181 | 391 | 391 |
| `event_3` | `2020-06-05 10:18:00` | 18.0 | 439 | 2859 | 2839 |
| `event_4` | `2020-07-15 15:02:00` | 32.0 | 45 | 268 | 267 |
