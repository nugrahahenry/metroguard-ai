# Research Limitations

1. **No Verified Normal Labels Outside the 4 Events**: Non-event alarms in development or review periods are *not* verified false positives; unrecorded degradation or transient operating shifts may exist.
2. **Small Benchmark Event Count**: Only `4` reported air-leak failure events exist in MetroPT-3 (`event_1`–`event_4`), and all 4 were inspected during Phase 1.1–1.4 exploratory work. Consequently, Phase 1.6 retrospective evaluation is exploratory rather than an untouched out-of-sample test.
3. **Heuristic State Labeling**: Operating states (`off`, `offloaded`, `loaded`, `starting`) rely solely on `Motor_current` cutoffs (`1.0, 5.5, 8.5 A`) rather than ground-truth PLC state logs.
4. **Distribution Shift in Loaded Recovery**: Early training prefixes (e.g., Fold A 40%) show `-1.176 bar/min` median bias in `loaded` state on validation blocks, demonstrating that added context (`R2`) does not eliminate non-stationarity.
5. **Equal-Weight Fusion Imbalance**: Robust median/IQR normalization leaves `z_LOF` with `83.6%–93.3%` variance share in `M06`, overshadowing `z_IF` (`1.2%–2.7%`) and `z_R2` (`5.5%–13.7%`).
6. **Sparse Starting State**: `starting` has only `6` training readings and `0` supported calibration windows, forcing fallback to global thresholds and `NaN` (unknown) state recovery expectations during transitions.
7. **Anomaly Detection != Failure Prediction**: Detection delay is measured from documented `event_start` (`window_end >= event_start`); zero delay at `event_start` reflects the preceding 60 s window and is not claimed as predictive lead time.
8. **Dataset Clock & Metadata Ambiguities**: Timezone is unstated in UCI; E2 maintenance note (`30 Apr`) conflicts with the May 29–30 event date and is not used in modeling.
