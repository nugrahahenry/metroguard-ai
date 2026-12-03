# Phase 1.6 — Model Refinement, Recovery Isolation, and Threshold Validation

## 1. Scope and Scientific Separation
- **Dataset**: `MetroPT3(AirCompressor).csv` (`SHA256 = db30ccb4ea402e3c8bf2c99db06e288d4f2a772f6928f9dbe26a920d69793e24`, 1,516,948 raw rows, 0 duplicate rows, 0 missing sensor cells).
- **Development-Only Validation (`outputs/phase1_6/dev_run_001/`)**: Raw timestamps `>= 2020-04-18 00:00:00` excluded BEFORE feature engineering (`92,995` development windows). Two chronological folds:
  - **Fold A**: 40% fit (`37,198`), 20% calibration (`18,599`), 20% validation (`18,599`).
  - **Fold B**: 60% fit (`55,797`), 20% calibration (`18,599`), 20% validation (`18,599`).
- **Retrospective Exploratory Benchmark (`outputs/phase1_6/retrospective_exploratory_001/`)**: Single-shot predeclared evaluation (`configs/phase1_6_retrospective.yaml`) on the previously inspected 4-event benchmark (`74,396` train, `15,000` shared cap, `18,599` calibration, `158,852` review windows). **Not** an untouched test set and **not** post-hoc parameter tuning. Frozen Phase 1.4 (`outputs/phase1_4/run_001/`) and Phase 1.5 (`outputs/phase1_5/run_001/`) outputs remain unmodified.

## 2. Recovery Context Isolation (RM3)
Evaluated on common supported pairs (`min_pairs = 30`):

| Split | Pairs | R_global MAE | R0_state MAE | R1_pressure MAE | R2_phase MAE | R2 vs R0 |
|---|---:|---:|---:|---:|---:|---:|
| Fold A (dev) | 88,571 | 0.1053 | 0.1341 | 0.1402 | 0.1415 | +5.5% worse (loaded shift) |
| Fold B (dev) | 89,232 | 0.1049 | 0.0862 | 0.0750 | 0.0766 | -11.2% lower |
| Retrospective | 752,030 | 0.1595 | 0.1154 | 0.1199 | 0.0956 | -17.2% lower |

- On Fold A, `loaded` state exhibits `-1.176 bar/min` median bias when trained on the first 40% (`2020-02-01` to `2020-03-02`), making `R_global` temporarily lower in MAE than `R0/R1/R2`.
- Once 60%+ training prefix is available (Fold B and Retrospective), state conditioning (`R0` vs `R_global`) reduces MAE by 17.8%–27.6%, and adding initial pressure bin + state age (`R2_phase`) reduces MAE further to `0.0766` (Fold B) and `0.0956` bar/min (Retrospective).

## 3. Thresholding, Unknown Handling, and Effective Contribution
- **Unknown policy**: Windows with zero supported recovery pairs remain `NaN` (`unknown`): `3/18,599` (0.016%) in Fold A, `2/18,599` (0.011%) in Fold B, and `44/158,852` (0.028%) in Retrospective review. Persistence resets on both `continuity_id` gaps and `unknown` windows.
- **State-conditioned P99.5 (`>= 1,000` cal windows/state)**: `off`, `offloaded`, and `loaded` meet the 1,000-window minimum in all splits; `starting` has `0` calibration windows and triggers explicit fallback to `global_threshold`.
- **Effective variance contribution to `M06`**: Equal numerical weights `[1, 1, 1]` after median/IQR normalization do **not** give equal influence because `z_LOF` is heavy-tailed (`std = 17.78–43.91`):
  - Fold A val: `z_LOF` `93.25%`, `z_R2` `5.55%`, `z_IF` `1.20%`.
  - Fold B val: `z_LOF` `83.59%`, `z_R2` `13.70%`, `z_IF` `2.71%`.
  - Retrospective review: `z_LOF` `88.97%`, `z_R2` `9.76%`, `z_IF` `1.27%`.

## 4. Retrospective Exploratory Summary (Native Support, Eligible Denominator)
| Model | Mode | Detected | Macro Cov (%) | Median Delay (m) | Non-event Ep/Day | Max Daily Share |
|---|---|---:|---:|---:|---:|---:|
| M00_R0_residual | global | 4/4 | 6.03 | 12.5 | 0.964 | 0.055 |
| M01_R2_residual | global | 4/4 | 56.63 | 6.0 | 2.966 | 0.282 |
| M02_IF | global | 2/4 | 4.35 | 144.0 | 9.450 | 0.132 |
| M03_LOF | global | 1/4 | 0.02 | 1752.0 | 6.709 | 0.521 |
| M04_IF_R2 | global | 4/4 | 56.64 | 6.0 | 2.929 | 0.284 |
| M05_LOF_R2 | global | 4/4 | 56.60 | 6.0 | 7.813 | 0.521 |
| M06_IF_LOF_R2 | global | 4/4 | 57.22 | 6.0 | 7.850 | 0.521 |
| M07_M06_k3 | global | 4/4 | 36.32 | 13.5 | 0.683 | 0.493 |
| M01_R2_residual_k3 | global | 4/4 | 34.95 | 22.5 | 0.477 | 0.083 |
| M04_IF_R2_k3 | global | 4/4 | 34.97 | 22.5 | 0.477 | 0.084 |
| M02_IF_k3 | global | 1/4 | 2.12 | 31.0 | 0.477 | 0.094 |
| M03_LOF_k3 | global | 0/4 | 0.00 | N/A | 0.168 | 0.493 |
| M01_R2_residual | state_conditioned | 4/4 | 61.53 | 6.0 | 30.925 | 0.513 |
| M07_M06_k3 | state_conditioned | 4/4 | 21.70 | 24.0 | 0.533 | 0.493 |

**Key scientific takeaway**: Replacing `R0` with `R2_phase` drives event recall to 4/4 (including `event_4`) and raises macro coverage roughly 6–9x over `R0` in retrospective comparison, though `R2` does not consistently lower MAE across every development fold (Fold A shift) and individual event-level effects of `R_global` and `R1` remain un-isolated. Persistence `k=3` reduces non-event alarm episodes across all detectors, but collapses `IF_k3` (1/4) and `LOF_k3` (0/4) while `R2`-backed `k=3` models retain 4/4 recall (`M01_R2_residual_k3` / `M04_IF_R2_k3` at 0.477 ep/day, `M07_M06_k3` at 0.683 ep/day). **`M01_R2_residual_k3` (*Contextual Pressure Recovery + Temporal Persistence*) is locked as the selected demonstration candidate** (retrospective exploratory, not an independently validated production model), while **`E06_STRL`** is preserved as the legacy hybrid candidate. State-conditioned P99.5 without persistence amplifies non-event noise in quiet `off`/`offloaded` states (`30.92 ep/day` for `M01`).
