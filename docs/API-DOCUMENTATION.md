# MetroGuard AI — Data & Historical Replay API Documentation (v2.4.0)

Base URL: `http://127.0.0.1:8000` (FastAPI serving `/api/*` and built static UI `frontend/dist/`).

## Authoritative Model Registry
All model selectors and metadata are synchronized from `src/model_registry.py` and the `model_registry` SQLite table:

| Model ID | Experiment ID | Scope | Recovery Family | Persistence | Role |
|---|---|---|---|---:|---|
| `M01_R2_residual_k3` | `phase1_6/retrospective_exploratory_001` | `retrospective_exploratory` | `R2` | `k=3` | Selected Demonstration Candidate (Default) |
| `M04_IF_R2_k3` | `phase1_6/retrospective_exploratory_001` | `retrospective_exploratory` | `R2` | `k=3` | Ablation Control (`IF + R2`) |
| `M07_M06_k3` | `phase1_6/retrospective_exploratory_001` | `retrospective_exploratory` | `R2` | `k=3` | Hybrid Comparison (`IF + LOF + R2`) |
| `E06_STRL` | `phase1_4/run_001` | `reviewed_benchmark` | `R0` | `k=3` | Frozen Legacy STRL Candidate |
| `E05_IF_LOF_residual` | `phase1_4/run_001` | `reviewed_benchmark` | `R0` | `k=1` | Ablation Baseline |
| `E04_IF_LOF` | `phase1_4/run_001` | `reviewed_benchmark` | `none` | `k=1` | Ablation Baseline |
| `E03_residual` | `phase1_4/run_001` | `reviewed_benchmark` | `R0` | `k=1` | State-Only Residual Baseline |
| `E02_LOF` | `phase1_4/run_001` | `reviewed_benchmark` | `none` | `k=1` | Research Baseline (`LOF`) |
| `E01_IF` | `phase1_4/run_001` | `reviewed_benchmark` | `none` | `k=1` | Research Baseline (`IF`) |
| `E00_rule` | `phase1_4/run_001` | `reviewed_benchmark` | `none` | `k=1` | Rule-Based Detection (`<7 bar` / `LPS`, Fixed Rule Threshold) |

## Endpoints

### `GET /api/health`
Returns server status, default model (`M01_R2_residual_k3`), review window count (`158852`), dataset SHA-256, `registry`, and Porto Rail Intelligence V1.0 design tokens.

### `GET /api/overview`
Returns frozen Phase 1.4 provenance, audit counts, `ablation`, `event_results`, Phase 1.6 retrospective global summary (`phase1_6_retro_comparison`, `phase1_6_retro_events`), `phase24_provenance`, training state counts, and sensor summary statistics.

### `GET /api/events`
Returns all 4 documented air-leak failure events (`event_1`–`event_4`) with SQLite index bounds (`start_idx`, `end_idx`, `preview_start_idx`), Phase 1.4 per-model results (`per_model`), and Phase 1.6 retrospective per-model results (`per_model_phase1_6`).

### `GET /api/replay/seek?event_id=...&offset_minutes=-10&timestamp=...`
Maps a reported event ID + offset or ISO timestamp to the earliest causal `cursor_idx` (`window_end >= target`).

### `GET /api/replay/timeline?model=M01_R2_residual_k3&bins=360`
Returns downsampled timeline bins across all `158,852` review windows for the selected model, plus `model_spec` and `threshold`.

### `GET /api/replay/slice?model=M01_R2_residual_k3&cursor_idx=60440&lookback_windows=240`
**Causal Replay Endpoint**. Strictly clamps results to `idx <= cursor_idx` (zero future leakage).
- **Recovery Family Parity**:
  - For `R2` models (`M01_R2_residual_k3`, `M04_IF_R2_k3`, `M07_M06_k3`), returns `active_actual_rate`, `active_expected_rate`, `active_recovery_deficit`, and `active_supported_pairs` from `recovery_r2`.
  - For `R0` models (`E03_residual`, `E05_IF_LOF_residual`, `E06_STRL`), returns `R0` values from `windows`.
  - For `none` models (`E00_rule`, `E01_IF`, `E02_LOF`, `E04_IF_LOF`), returns `null` for recovery fields (`active_recovery_family = "none"`).
- **Explicit Unknown, R0 Audit & Gap Annotation**: `known = false` (`score = null`) sets `detection_status = "unknown"` and resets `streak = 0`. `data_status` (`"supported" | "unsupported_r0" | "unsupported_r2" | "missing_score"`) is explicitly separated from `historical_decision` (`"alarm" | "raw_hit_only" | "no_alarm"`), ensuring unsupported `R0` windows in legacy Phase 1.4 (`E03_residual`, `E05_IF_LOF_residual`, `E06_STRL`) never regress into `"no_alarm"`. `gap_before = true` marks continuity breaks.
- **Threshold Distinction**: `threshold_type` (`"fixed_rule"` vs `"quantile_p99_5"`) and `threshold_label` distinguish Rule-Based Detection (`0.5` fixed rule) from P99.5 quantile-calibrated models.
- **AI Decision Context (`decision_context`)**: Plain-language and engineering explanations derived strictly from the cursor window (`compressor_activity`, `pressure_behavior`, `score`, `threshold`, `threshold_type`, `threshold_label`, `data_status`, `historical_decision`, `streak`, `persistence_k`, `decision_reason_simple`, `decision_reason_engineering`).

### `GET /api/sensors/slice?cursor_idx=60440&lookback_windows=360`
Returns trailing observed sensor windows up to `cursor_idx` with `gap_before` markers, plus training-only `sensor_describe` and `sensor_correlation`.

### `GET /api/recovery/analysis`
Returns Phase 1.4 `R0` reference medians, Phase 1.5 chronological fold/state/calibration diagnostics, and Phase 1.6 `R_global` vs `R0` vs `R1` vs `R2` isolation metrics.

### `GET /api/models/comparison`
Returns strictly separated `phase1_4_frozen`, `phase1_6_retrospective_exploratory`, and `phase1_6_development_only` tables and diagnostics.

### `GET /api/events/{event_id}?pad_minutes=60`
Retrospective post-hoc event investigation endpoint returning per-model scores (`E00`–`E06` and `M01_R2_residual_k3`, `M04_IF_R2_k3`, `M07_M06_k3`) and sensor context around `[start - pad, end + pad]`.
