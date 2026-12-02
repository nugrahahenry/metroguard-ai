# Algorithm Pseudocode (Phase 1.6 Pipeline)

```text
Algorithm: MetroGuard Causal Context-Conditioned Anomaly Detection
Input: Raw stream D (sorted, gap-segmented), window size W=60s, max_gap=15s,
       min_samples=5, min_pairs=30, q=0.995, min_cal_state=1000, persistence k=3

1. CAUSAL WINDOWING & STATE:
   Segment D wherever gap_seconds > 15s or start of stream.
   Assign operating state s(t) from Motor_current(t).
   Aggregate complete minutes into usable windows w (n_samples >= 5, single segment).
   Compute continuity_id breaking on segment change or non-consecutive minutes.
   Assign window_state(w) = mode(s(t) in w; tie-break by last sample).

2. CAUSAL RECOVERY PAIRS:
   For consecutive samples (t_{i-1}, t_i) in same window, same segment, same state:
       rate_i <- 60 * (Reservoirs[t_i] - Reservoirs[t_{i-1}]) / (t_i - t_{i-1})
       pressure_bin_i <- floor(Reservoirs[t_{i-1}])
       phase_i <- "early" if state_age(t_{i-1}) < 60s else "established"

3. FIT STRICTLY ON TRAINING / SHARED SUBSET:
   tables <- fit median rates for R_global, R0_state, R1_pressure, R2_phase (support >= 30)
   IF_model <- fit IsolationForest(100, seed=42) on 15,000 shared training windows
   LOF_model <- fit LocalOutlierFactor(35, novelty=True) on 15,000 shared training windows

4. CALIBRATE STRICTLY ON CALIBRATION SPLIT:
   Score cal windows with IF, LOF, R0, R2 (preserve NaN where supported_pairs == 0).
   Compute median & IQR on finite calibration scores -> z_IF, z_LOF, z_R2.
   Compute fused scores M04, M05, M06 (NaN if any component is NaN).
   Fit global P99.5 threshold tau_global and state thresholds tau(s) (>= 1000 cal windows).

5. SCORE & ALARM ON VALIDATION / REVIEW SPLIT:
   For each window w in chronological order:
       Compute scores M00..M07 (M07 uses identical score & threshold as M06).
       If score is NaN -> known[w] = False, raw_alarm[w] = False.
       Else raw_alarm[w] = (score[w] > threshold[w]).
       Update streak h[w]: reset to 0 on continuity_id change, known[w]==False, or raw_alarm[w]==False.
       final_alarm[w] = (h[w] >= k).
```
