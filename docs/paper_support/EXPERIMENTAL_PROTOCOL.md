# Experimental Protocol

## 1. Chronological Splits (Zero Random Splitting)
- **Cutoff**: First reported event starts at `2020-04-18 00:00:00`. All development data satisfy `window_end < 2020-04-18 00:00:00` (`92,995` eligible windows).
- **Phase 1.4 / 1.6 Retrospective Split**:
  - `train`: `74,396` windows (`2020-02-01 00:00:00` to `2020-04-02 11:27:00`, 80% of dev)
  - `shared_training`: `15,000` evenly spaced windows from `train` (for IF & LOF)
  - `calibration`: `18,599` windows (`2020-04-02 11:27:00` to `2020-04-17 23:59:00`, 20% of dev)
  - `review`: `158,852` windows (`2020-04-17 23:59:00` to `2020-09-01 04:00:00`)
- **Phase 1.5 Development Recovery Folds**: F1 (40%/20%), F2 (60%/20%), F3 (80%/20%), CAL (80%/20%).
- **Phase 1.6 Development-Only Folds**: Raw timestamps `>= 2020-04-18 00:00:00` excluded BEFORE feature engineering.
  - **Fold A**: 40% fit (`37,198`), 20% cal (`18,599`), 20% val (`18,599`).
  - **Fold B**: 60% fit (`55,797`), 20% cal (`18,599`), 20% val (`18,599`).

## 2. Leakage Prevention and Support Rules
1. Imputation (`SimpleImputer(median)`), scaling (`RobustScaler`), `IsolationForest`, `LocalOutlierFactor`, and recovery reference tables (`R_global`, `R0`, `R1`, `R2`) are fit **exclusively** on `train`/`fit` (or `shared`).
2. Score normalization (`median`, `IQR`) and P99.5 thresholds (global and state-conditioned with `min_state_calibration_windows = 1000` + global fallback) are fit **exclusively** on `calibration`.
3. **Unknown Policy (Phase 1.6)**: Windows with zero supported recovery pairs keep score `NaN` (`unknown`), NOT zero.
4. **Persistence Reset**: Consecutive alarm streaks reset on any `continuity_id` break AND any `unknown` window.
5. **No Benchmark Tuning**: No parameters were adjusted against the 4 reviewed failure events.
6. **Support Parity**: Phase 1.6 reports both `native` and `common` support denominators explicitly.
