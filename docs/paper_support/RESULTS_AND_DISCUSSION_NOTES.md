# Results and Discussion Notes (Phase 1.4 – 1.6)

## 1. Frozen Benchmark Phase 1.4 (`E00–E06`)
- `E00_rule` (**Rule-Based Detection**): `2/4` events, `8.40%` macro coverage, `1097.5 min` median delay, `0.936` non-event episodes/day (fixed rule threshold `0.5`).
- `E01_IF`: `2/4` events, `4.35%` coverage, `144.0 min` median delay, `9.450` non-event episodes/day.
- `E02_LOF`: `1/4` events, `0.0175%` coverage, `1752.0 min` delay, `6.709` non-event episodes/day.
- `E03_residual` (`R0`): `4/4` events, `6.03%` coverage, `12.5 min` median delay, `0.964` non-event episodes/day.
- `E05_IF_LOF_residual` (`k=1`): `4/4` events, `16.62%` coverage, `14.0 min` delay, `7.252` episodes/day (`775` episodes).
- `E06_STRL` (`k=3`, **Legacy Hybrid Candidate**): `3/4` events (missed `event_4`: 7 raw hits, max streak 2), `3.83%` coverage, `28.0 min` delay, `0.402` episodes/day (`43` episodes).

## 2. Phase 1.5 & Phase 1.6 Development-Only Findings
- **Recovery Isolation (`R_global` -> `R0` -> `R1` -> `R2`)**:
  - In Fold A (40% fit, `88,571` pairs), `loaded` state suffers `-1.176 bar/min` shift, causing `R_global` (`MAE 0.1053`) to appear lower than `R0` (`0.1341`) and `R2` (`0.1415`). Thus `R2` does **not** consistently improve recovery estimation MAE in every development fold.
  - In Fold B (60% fit, `89,232` pairs), `R0` (`0.0862`) beats `R_global` (`0.1049`, `-17.8%`), and `R1`/`R2` (`0.0750`/`0.0766`) further reduce error by `11.2%–12.9%` over `R0`.
  - In Phase 1.5 pooled F1–F3+CAL (`304,238` pairs): `R0` `0.1091`, `R1` `0.1064`, `R2` `0.1028` (`-5.72%`).
- **Effective Fusion Variance Share**: `z_LOF` accounts for `93.25%` (Fold A val), `83.59%` (Fold B val), and `88.97%` (Retrospective review) of `M06` variance, while `z_IF` accounts for only `1.20%–2.71%`. This describes scale dominance rather than claiming a proven single-cause mechanism for individual event delays.

## 3. Phase 1.6 Retrospective Exploratory Findings (Zero Post-Hoc Tuning)
- **Selected Demonstration Candidate (`M01_R2_residual_k3`)**: Contextual Pressure Recovery (`R2`) + `k=3` persistence under global `P99.5` achieves `4/4` recall, `34.9511%` macro coverage, `31.1995%` micro coverage, `22.5 min` median delay (`27, 0, 18, 32 min`), `51` non-event alarm episodes (`0.4772` ep/day, `275 min`), `158,852` eligible / `158,808` supported / `44` unknown windows.
- **Effect of `R2_phase` Context vs `R0`**: Upgrading `R0` (`M00`) to `R2` (`M01`) under global P99.5 keeps `4/4` recall, cuts median delay from `12.5` to `6.0 min`, and boosts macro coverage from `6.03%` to `56.63%` (at `2.966` non-event episodes/day). Note: individual event-level effects of `R_global` and `R1` have not been isolated separately on the 4-event benchmark.
- **Controlled Persistence (`k=3`)**: Applying `k=3` cuts non-event episodes across *all* detectors, but `M02_IF_k3` drops to `1/4` events and `M03_LOF_k3` drops to `0/4` events. In contrast, `M01_R2_residual_k3`, `M04_IF_R2_k3` (`34.97%` cov, `22.5 min`, `0.477` ep/day), and `M07_M06_k3` (`36.32%` cov, `13.5 min`, `0.683` ep/day) retain `4/4` recall.
- **Global vs State-Conditioned Threshold**: State-conditioned P99.5 without persistence explodes non-event alarms (`M00`: `26.48` ep/day, `M01`: `30.92` ep/day) due to tight `off`/`offloaded` tails under post-calibration drift. With `k=3`, `M07_M06_k3` drops to `0.533` ep/day (`4/4` events, `21.70%` cov, `24.0 min` delay).
