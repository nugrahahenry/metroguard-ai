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
  Reservoirs_mean: number;
  Motor_current_mean: number;
  TP2_mean: number;
  TP3_mean: number;
  H1_mean: number;
  DV_pressure_mean: number;
  Oil_temperature_mean: number;
  COMP_mean: number;
  DV_eletric_mean: number;
  Towers_mean: number;
  MPG_mean: number;
  LPS_max: number;
  LPS_mean: number;
  Pressure_switch_mean: number;
  Oil_level_mean: number;
  Caudal_impulses_mean: number;
  recovery_score: number;
  actual_rate: number | null;
  expected_rate: number | null;
  supported_pairs: number;
  score?: number;
  threshold?: number;
  raw_alarm?: boolean;
  alarm?: boolean;
}

export interface ReplaySliceResponse {
  provenance: {
    mode: string;
    benchmark_id: string;
    causal_constraint: string;
  };
  model: string;
  threshold: number;
  persistence_k: number;
  cursor_idx: number;
  max_idx: number;
  cursor_window_end: string;
  active_reported_events: string[];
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
  per_model: Array<{
    model: string;
    event_id: string;
    event_windows: number;
    alarm_windows: number;
    event_coverage: number;
    detected: boolean;
    first_alarm: string | null;
    detection_delay_minutes: number | null;
    max_score: number;
  }>;
}

export interface OverviewResponse {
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
  state_counts: Array<{ state: string; rows: number }>;
  recovery_reference: Array<{ state: string; count: number; median: number; supported: boolean }>;
  sensor_describe: Array<Record<string, unknown>>;
}
