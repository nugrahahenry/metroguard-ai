# Selected Demonstration Method & Ablation Architecture (RM3)

> **Scientific Position**: **`M01_R2_residual_k3`** (*Contextual Pressure Recovery + Temporal Persistence*) is locked as the **selected demonstration candidate** based on Phase 1.6 retrospective exploratory evaluation (`global` P99.5 = `0.961340000000002`, `k=3`). It is **not** an independently validated final production model. **`E06_STRL`** (`phase1_4/run_001`) is preserved intact as the **legacy hybrid candidate** for benchmark comparison.

## 1. Conceptual Components (Selected Candidate: `M01_R2_residual_k3`)
1. **Heuristic Operating State Conditioning**: Classifies each raw observation (`~0.1 Hz`) into `off`, `offloaded`, `loaded`, or `starting` using `Motor_current` thresholds (`1.0, 5.5, 8.5 A`); window state (`window_state`) is aggregated as the deterministic mode of raw sample states in `[window_start, window_end)` with ties broken by the last sample's state.
2. **Hierarchical Context-Conditioned Pressure Recovery (`R2_phase`)**:
   - `R2_phase`: median `Reservoirs` pressure rate (bar/min) conditioned on `(state, floor(pressure_initial), phase)` where `phase` distinguishes observed state age `< 60 s` (`early`) vs `>= 60 s` (`established`), with minimum support `>= 30` training pairs and hierarchical backoff `R2 -> R1_pressure -> R0_state -> unknown (NaN)`.
   - Zero supported pairs remain `NaN` (`unknown`) and are never zero-filled.
3. **Positive Deficit Residual (`S_R2`)**: Only under-recovery (`expected - actual > 0`) accumulates deficit, targeting air leaks where reservoir pressure fails to build or bleeds faster than expected. `M01_R2_residual_k3` does **not** require `Isolation Forest` or `Local Outlier Factor`.
4. **Calibration-Only Global Threshold & Temporal Persistence (`k=3`)**:
   - Global `P99.5` threshold (`0.961340000000002`) fit strictly on finite calibration scores, applied with strict `score > threshold`.
   - Temporal persistence requires `k=3` consecutive exceeding valid windows; `streak` resets to `0` on non-exceedance or `unknown`, and resets prior history on `continuity_id` breaks (yielding `streak=1` when the first window of a new continuity segment exceeds threshold).

## 2. Preserved Legacy & Ablation Comparators
- **Legacy Hybrid Candidate (`E06_STRL`)**: Equal-weight `IF + LOF + R0` with `k=3` persistence from frozen Phase 1.4 (`3/4` events, misses `event_4`).
- **Ablation & Hybrid Variants**: `M00 (R0)`, `M04_IF_R2_k3` (`IF + R2 + k=3`), `M05 (LOF + R2)`, and `M07_M06_k3` (`IF + LOF + R2 + k=3`), plus baseline comparators `Rule-Based Detection` (`E00_rule`), `Isolation Forest` (`E01_IF`/`M02`), and `Local Outlier Factor` (`E02_LOF`/`M03`).
- In fused `M06`/`M07`, `z_LOF` exhibits `83.6%–93.3%` variance share due to heavy tails (`std = 17.8–43.9`), while `M01_R2_residual_k3` and `M04_IF_R2_k3` retain `4/4` retrospective recall at `0.477` non-event episodes/day without relying on LOF fusion.
- *Nuances*: `R2` improves event detection over `R0` in reviewed retrospective comparison, yet does not improve recovery estimation MAE in every development fold (Fold A shows `-1.176 bar/min` shift in `loaded`), and the individual event-level effects of `R_global` and `R1` have not been isolated separately on the 4-event benchmark.
