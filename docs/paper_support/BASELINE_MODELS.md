# Baseline Models (RM2)

All baseline comparators share identical 60 s window exposure (`158,852` review windows in Phase 1.4 / Phase 1.6 retrospective) and fixed parameters:

1. **Rule-Based Detection (`E00_rule`)**:
   - Untrained physical rule: triggers if `Reservoirs_min < 7.0 bar` OR `LPS_max > 0` during the completed minute.
   - Threshold: fixed rule threshold `0.5` on binary `{0, 1}` rule output (distinct from quantile `P99.5` thresholds used by statistical/ML detectors).
   - Frozen Phase 1.4 result: `2/4` events detected (`event_3`, `event_4`), macro coverage `8.40%`, median delay `1,097.5 min`, `0.936` non-event episodes/day.

2. **Isolation Forest (`E01_IF` / `M02_IF`)**:
   - `Pipeline([SimpleImputer('median'), RobustScaler(), IsolationForest(n_estimators=100, random_state=42)])` fit on `15,000` shared training windows (`57` features).
   - Score: `-score_samples(X)`, calibrated at `P99.5 = 0.661224`.
   - Frozen Phase 1.4 / Phase 1.6 global result (`k=1`): `2/4` events detected (`event_3`, `event_4`), macro coverage `4.35%`, median delay `144.0 min`, `9.450` non-event episodes/day (`1,010` episodes).
   - With `k=3` persistence control (`M02_IF_k3` global): drops to `1/4` events, macro coverage `2.12%`, `0.477` non-event episodes/day.

3. **Local Outlier Factor (`E02_LOF` / `M03_LOF`)**:
   - `Pipeline([SimpleImputer('median'), RobustScaler(), LocalOutlierFactor(n_neighbors=35, novelty=True)])` fit on `15,000` shared training windows (`57` features).
   - Score: `-score_samples(X)`, calibrated at `P99.5 = 5.033992`.
   - Frozen Phase 1.4 / Phase 1.6 global result (`k=1`): `1/4` events detected (`event_3` at delay `1,752.0 min`), macro coverage `0.0175%`, `6.709` non-event episodes/day (`717` episodes).
   - With `k=3` persistence control (`M03_LOF_k3`): collapses to `0/4` events (`0.168` non-event episodes/day).
