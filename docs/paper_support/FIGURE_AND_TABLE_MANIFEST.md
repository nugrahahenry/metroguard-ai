# Figure and Table Manifest

## Phase 1.4 Frozen Publication Figures (`outputs/phase1_4/run_001/publication_porto_v1/`)
- `audit-window.png/svg` — Window usability composition (`251,847` usable, `873` rejected, `54,240` empty).
- `audit-split.png/svg` — Chronological 80/20 development + review split (`74,396` train, `18,599` cal, `158,852` review).
- `train-state.png/svg` — Training-only operating state distribution (`train-state-counts.csv`).
- `train-recovery.png/svg` — Training-only R0 state recovery medians (`recovery-reference.csv`).
- `train-correlation.png/svg` — Training-only 15-sensor Pearson correlation (`train-sensor-correlation.csv`).
- `ablation-summary.png/svg` — Frozen E00–E06 macro coverage, episodes/day, and detected events (`ablation-comparison.csv`).
- `tradeoff-coverage.png/svg` — Coverage vs non-event episode burden trade-off (`ablation-comparison.csv`).
- `event-coverage.png/svg`, `event-delay.png/svg` — Per-event coverage and detection delay (`event-results.csv`).
- `event_1-replay.png/svg` .. `event_4-replay.png/svg` — Replay around E1–E4 (`recovery-trace.csv`, `window-scores.csv`).
- `persistence-effect.png/svg` — Controlled E05 (`k=1`) vs E06 (`k=3`) episode reduction (`94.45%`).

## Phase 1.5 Development Figures (`outputs/phase1_5/run_001/figures/`)
- `recovery-fold-errors.png/svg` — R0–R2 MAE & RMSE across F1–F3 & CAL (`fold-metrics.csv`).
- `recovery-state-errors.png/svg` — R0–R2 MAE by state (`state-metrics.csv`).
- `loaded-recovery-profile.png/svg` — R2 loaded rate vs pressure bin & age (`reference-tables.csv`).
- `calibration-drift.png/svg` — Daily exceedance concentration in CAL (`calibration-daily.csv`).

## Phase 1.6 Figures (`outputs/phase1_6/*/figures/`)
- `dev-recovery-isolation.png/svg` — R_global vs R0 vs R1 vs R2 MAE/RMSE in Fold A & B (`recovery-isolation-metrics.csv`).
- `dev-threshold-comparison.png/svg` — Global vs state-conditioned dev alarm episodes/day (`development-model-comparison.csv`).
- `dev-effective-contribution.png/svg` — Additive variance share of `z_IF`, `z_LOF`, `z_R2` in M06 (`effective-score-contribution.csv`).
- `retro-tradeoff-global-vs-state.png/svg` — M00–M07 coverage vs non-event episodes/day under global vs state-conditioned thresholds.
- `retro-persistence-controls.png/svg` — Controlled `k=1` vs `k=3` effect across `R0`, `R2`, `IF`, `LOF`, `IF+R2`, `LOF+R2`, `IF+LOF+R2`.
