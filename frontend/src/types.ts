export interface ModelSpec {
  model_id: string;
  short_label: string;
  display_name: string;
  descriptive_name: string;
  experiment_id: string;
  scope: "reviewed_benchmark" | "retrospective_exploratory";
  scope_label: string;
  role: string;
  recovery_family: "none" | "R0" | "R2";
  persistence_k: number;
  threshold_type?: "quantile_p99_5" | "fixed_rule";
  threshold_label?: string;
  color: string;
  summary_description: string;
  threshold: number | null;
}

export type ReplaySyncState = "initial" | "pending" | "confirmed" | "failed";

export interface AppMetadata {
  app_name: string;
  app_version: string;
  design_system: string;
  build_commit: string;
  scientific_freeze_tag: string;
  scientific_freeze_commit: string;
  selected_candidate: string;
}

export interface DecisionContext {
  operating_state: string;
  motor_current_mean: number | null;
  compressor_activity: string;
  pressure_behavior: string;
  recovery_family: "none" | "R0" | "R2";
  score: number | null;
  raw_frozen_score?: number | null;
  threshold: number;
  threshold_type?: "quantile_p99_5" | "fixed_rule";
  threshold_label?: string;
  threshold_exceeded: boolean;
  streak: number;
  persistence_k: number;
  status: "no_alarm" | "warning" | "anomaly" | "unknown";
  data_status?: "supported" | "unsupported_r0" | "unsupported_r2" | "missing_score";
  historical_decision?: "alarm" | "raw_hit_only" | "no_alarm";
  decision_reason_simple: string;
  decision_reason_engineering: string;
}

export interface ReplayWindowRow {
  idx: number;
  window_start: string;
  window_end: string;
  continuity_id: number;
  n_samples: number;
  window_state: string;
  operating_state?: string;
  detection_status?: "no_alarm" | "warning" | "anomaly" | "unknown";
  gap_before?: boolean;
  Reservoirs_mean: number | null;
  Motor_current_mean: number | null;
  TP2_mean: number | null;
  TP3_mean: number | null;
  H1_mean: number | null;
  DV_pressure_mean: number | null;
  Oil_temperature_mean: number | null;
  COMP_mean: number | null;
  DV_eletric_mean: number | null;
  Towers_mean: number | null;
  MPG_mean: number | null;
  LPS_max: number | null;
  LPS_mean: number | null;
  Pressure_switch_mean: number | null;
  Oil_level_mean: number | null;
  Caudal_impulses_mean: number | null;
  recovery_score: number | null;
  actual_rate: number | null;
  expected_rate: number | null;
  supported_pairs: number;
  active_recovery_family?: "none" | "R0" | "R2";
  active_supported_pairs?: number | null;
  active_actual_rate?: number | null;
  active_expected_rate?: number | null;
  active_recovery_deficit?: number | null;
  score?: number | null;
  raw_frozen_score?: number | null;
  threshold?: number;
  threshold_type?: "quantile_p99_5" | "fixed_rule";
  threshold_label?: string;
  known?: boolean;
  raw_alarm?: boolean;
  alarm?: boolean;
  streak?: number;
  data_status?: "supported" | "unsupported_r0" | "unsupported_r2" | "missing_score";
  historical_decision?: "alarm" | "raw_hit_only" | "no_alarm";
}

export interface ReplaySliceResponse {
  provenance: {
    mode: string;
    experiment_id: string;
    scope: string;
    scope_label: string;
    causal_constraint: string;
  };
  model: string;
  model_spec: ModelSpec;
  threshold: number;
  threshold_type?: "quantile_p99_5" | "fixed_rule";
  threshold_label?: string;
  persistence_k: number;
  cursor_idx: number;
  requested_cursor_idx?: number;
  requested_lookback_windows?: number;
  clamped?: boolean;
  max_idx: number;
  cursor_window_end: string;
  observed_windows_in_slice: number;
  calendar_span_minutes: number;
  continuity_gaps_in_slice: number;
  active_reported_events: string[];
  decision_context: DecisionContext;
  current: ReplayWindowRow;
  series: ReplayWindowRow[];
}

export interface EventSummary {
  id: string;
  start: string;
  end: string;
  start_idx: number;
  end_idx: number;
  preview_start_idx: number;
  n_windows: number;
  per_model: Array<Record<string, unknown>>;
  per_model_phase1_6: Array<Record<string, unknown>>;
}

export interface OverviewResponse {
  app_metadata?: AppMetadata;
  default_model: string;
  registry: ModelSpec[];
  phase24_provenance: Record<string, unknown> | null;
  provenance: {
    benchmark_id: string;
    benchmark_note: string;
    raw_sha256: string;
    raw_rows: number;
    raw_start: string;
    raw_end: string;
    median_gap_seconds: number;
    raw_gaps_over_limit: number;
    gaps_over_hour: number;
    window_audit: {
      nonempty_windows: number;
      usable_windows: number;
      rejected_nonempty_windows: number;
      empty_calendar_windows: number;
    };
    split: Record<string, { rows: number; first_start: string; last_end: string }>;
  };
  validation: Record<string, unknown>;
  ablation: Array<Record<string, unknown>>;
  event_results: Array<Record<string, unknown>>;
  phase1_6_retro_comparison: Array<Record<string, unknown>>;
  phase1_6_retro_events: Array<Record<string, unknown>>;
  state_counts: Array<{ state: string; rows: number }>;
  recovery_reference: Array<{ state: string; count: number; median: number; supported: boolean }>;
  sensor_describe: Array<Record<string, unknown>>;
}
