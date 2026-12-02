# Evaluation Metrics and Explicit Denominators

## 1. Recovery Accuracy Metrics (Development & Retrospective)
Computed on common supported pairs (and native supported pairs) between `actual_rate` and `expected_rate`:
- **MAE** (bar/min): $\frac{1}{N} \sum_{i=1}^N |r_i - \hat{r}_i|$
- **RMSE** (bar/min): $\sqrt{\frac{1}{N} \sum_{i=1}^N (r_i - \hat{r}_i)^2}$
- **Median Bias** (bar/min): $\operatorname{median}(r_i - \hat{r}_i)$
- **Support / Exact / Fallback / Unknown Shares**: Fraction of qualifying pairs predicted with finite reference, at exact requested hierarchy level, via backoff parent level, or left `NaN` (`unknown`).

## 2. Development-Only Alarm Diagnostics (Pre-Event Only)
- **Dev Alarm Rate**: Fraction of `supported_windows` (or `eligible_windows`) triggering alarm. *Never* reported as verified false positives.
- **Dev Alarm Episodes & Episodes / Observed Day**: Contiguous alarm runs breaking on `continuity_id` gaps, divided by observed calendar-equivalent days (`N * 60 / 86400`).
- **Daily Alarm Concentration**: `max_daily_alarm_share` and `top3_days_alarm_fraction`.
- **Component Diagnostics**: Pairwise Pearson $r$ & Spearman $\rho$ among `IF`, `LOF`, `R0`, `R2`; additive variance contribution $\frac{\operatorname{Cov}(z_c, S_{\text{M06}})}{3 \operatorname{Var}(S_{\text{M06}})}$; pairwise Jaccard alarm overlap.

## 3. Retrospective Event Benchmark Metrics (Previously Inspected 4 Events)
- **Event Recall**: `detected_events / observable_events` (all 4 events are observable).
- **Macro Event Coverage**: Mean of per-event coverages $\frac{1}{4}\sum_{e=1}^4 \frac{\text{hits}_e}{\text{denom}_e}$, reported explicitly for both `eligible` (`1434, 391, 2859, 268`) and `native_supported` (`1434, 391, 2839, 267`) denominators, plus `common` (`1434, 391, 2839, 267`).
- **Micro Event Coverage**: $\frac{\sum_e \text{hits}_e}{\sum_e \text{denom}_e}$.
- **Detection Delay (min)**: `(first_alarm_window_end - event_start)` for each detected event; summarized via median over detected events only. Note: a window ending at `event_start` uses samples `[event_start - 60s, event_start)`.
- **Non-Event Alarm Burden**: Windows overlapping `[event_start, event_end]` are excluded from the non-event denominator (`153,897` eligible non-event windows = `106.8729` observed days). Reported as `non_event_alarm_episodes`, `episodes / observed day`, `non_event_alarm_duration_minutes`, and `mean_episode_duration_minutes`.
