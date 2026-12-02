# Candidate Proposed Method & Ablation Architecture (RM3)

> **Status Note**: STRL remains a working name for the candidate state-conditioned residual + temporal persistence pipeline. Final method selection awaits Research Lead review of Phase 1.6 evidence.

## 1. Conceptual Components
1. **Heuristic Operating State Conditioning**: Classifies each raw observation into `off`, `offloaded`, `loaded`, or `starting` using `Motor_current` thresholds (`1.0, 5.5, 8.5 A`).
2. **Hierarchical Context-Conditioned Pressure Recovery (`R0` -> `R1` -> `R2`)**:
   - `R_global`: unconditioned global median recovery rate.
   - `R0_state`: median recovery rate within `state`.
   - `R1_pressure`: median within `(state, floor(pressure_initial))`.
   - `R2_phase`: median within `(state, floor(pressure_initial), phase)` where `phase` distinguishes observed state age `< 60 s` (`early`) vs `>= 60 s` (`established`).
   - Minimum support: `>= 30` training pairs per group, with hierarchical backoff `R2 -> R1 -> R0 -> unknown (NaN)`.
3. **Positive Deficit Residual**: Only under-recovery (`expected - actual > 0`) accumulates deficit, targeting air leaks where reservoir pressure fails to build or bleeds faster than expected.
4. **Equal-Weight Robust-Normalized Fusion & Temporal Persistence**:
   - Calibration-only median/IQR standardization (`z_IF`, `z_LOF`, `z_R2`), combined into `M04 (IF+R2)`, `M05 (LOF+R2)`, `M06 (IF+LOF+R2)`, and `M07 (M06 + k=3 persistence)`.
   - Crucially, Phase 1.6 proves `z_LOF` contributes `83.6%–93.3%` of `M06` variance due to heavy tails (`std = 17.8–43.9`), whereas `M01_R2_residual_k3` and `M04_IF_R2_k3` avoid LOF tail spikes while preserving `4/4` event detection.
