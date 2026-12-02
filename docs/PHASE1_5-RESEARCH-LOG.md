# Phase 1.5 — Recovery learning and development-only stability

## Protocol and scope
Dataset SHA256 matches Phase 1.4. Raw timestamps at/after 2020-04-18 00:00 are excluded BEFORE feature engineering; only eligible windows ending strictly before that date are included. No benchmark score is computed for a new candidate. Frozen Phase 1.4 CSVs are included for comparison/recoloring only. F1–F3 are sequential disjoint validation blocks inside the prior training set (40%/60%/80% prefixes, next 20% each); CAL uses the existing full training/calibration split. All these are development data, not untouched evaluation or verified normal data. See fold-splits.csv and protocol.json. MAE/RMSE are conditional descriptive reconstruction errors, not causal one-step forecasts of an unknown future state: inclusion requires equal state at both pair endpoints. At decision time both readings are available, pressure/age predictors come from the earlier endpoint. No future values relative to window end.

R0: median rate within state. R1: same state and initial pressure bin of 1 bar (floor). R2: state, bin, and observed state age at preceding sample (<60 s / >=60 s). Rate = 60 * delta pressure / elapsed seconds. A pair must stay within the same minute, same state and segment. Age resets on state change or raw gap >15s; observed age is a lower bound when a run begins after a data gap or at file start. Every group requires >=30 observed pairs; R2 backs off to R1, then R0; if unsupported, unknown/NaN. These are fixed exploratory engineering choices, not statistically optimal values. Counts are correlated observations, not independent samples. R0 medians verified equal to original Phase 1.3 reference. Unknown remains missing in new residual diagnostic (different from old zero-fill). Metrics use same supported pairs for all candidates.

## Actual results
| Block | R0 MAE | R1 MAE | R2 MAE | Pairs |
|---|---:|---:|---:|---:|
| F1 | 0.101130 | 0.098407 | 0.097299 | 72582 |
| F2 | 0.119461 | 0.110028 | 0.108615 | 72104 |
| F3 | 0.143255 | 0.150979 | 0.139834 | 70320 |
| CAL | 0.080164 | 0.074699 | 0.073470 | 89232 |

Pair-weighted pooled MAE across 304238 disjoint validation pairs: R0 0.109062, R1 0.106359, R2 0.102823 bar/min. R2 vs R0 is 5.72% lower pooled MAE; no significance claim (autocorrelation). R2 improves MAE vs R0 across all four blocks, but F3 RMSE is worse (0.369543 vs 0.347340), and R1 alone has worse F3 MAE than R0. In F3 loaded-state R0 MAE 0.759371, R2 0.756144, improvement is very small; substantial negative median bias persists. More context is not a cure for distribution shift. CAL loaded-state MAE R0 0.555989, R2 0.497730. Model R2 has 99.9081% exact group support in CAL, with backoff available for all observed qualifying pairs. Two of 18599 CAL windows have no valid recovery pair and remain unknown. No unsupported qualifying pairs in these folds, but synthetic unit test covers unknown/backoff. State remains a motor-current heuristic.

In training, loaded/8–<9 bar: median rate +1.248 bar/min for age <60s (13763 pairs), +0.060 for age >=60s (1029 pairs). This is a conditional association, not causal proof of pressure behavior. Loaded/9–<10 bar medians are +0.960 and +0.924. Sparse groups are excluded from direct estimates.

Calibration diagnostic only: pooled P99.5 thresholds of supported scores are R0 0.999739, R1 0.952800, R2 0.961340. R0/R1/R2 respectively 93/91/93 above-threshold windows; highest daily fractions 6.55%/6.13%/6.81%. Because these thresholds were fitted on CAL, these rates are descriptive and not out-of-sample false-positive rates. Daily concentration indicates pooled calibration need not guarantee a uniform burden. Do not choose a threshold or persistence to hit the four already inspected events.

## Decision
Retain E00–E06 frozen Phase 1.4 as current benchmark. R2 is a promising development candidate; no new anomaly-detection accuracy, superiority, novelty, or lead-time claim. Lower reconstruction error may even suppress anomalous patterns if the reference includes deterioration. Next: evaluate stability using independent data or a predeclared retrospective exploratory protocol; if none available, present R2 only as development analysis. Investigate negative loaded bias and compare state-conditioned calibration using only development. No dashboard/Word generated this phase.

## Literature context (not claims of novelty)
- Hyndman and Athanasopoulos, Forecasting: Principles and Practice, 3rd ed., time series cross-validation: https://otexts.com/fpp3/tscv.html
- Forecast evaluation for data scientists: common pitfalls and best practices (2022): https://doi.org/10.1007/s10618-022-00894-5
- An Anomaly Detection Method Augmented by Domain Knowledge and Predictive Residuals, IEEE SIU 2026: https://ieeexplore.ieee.org/abstract/document/11636559 (abstract evidence of related MetroPT-3 work; not a full-text comparative review).
- UCI MetroPT-3: https://doi.org/10.24432/C5VW3R
