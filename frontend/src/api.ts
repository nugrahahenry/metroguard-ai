const API_BASE = "";

async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, { signal });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`API ${path} failed (${res.status}): ${text}`);
  }
  return (await res.json()) as T;
}

export const api = {
  health: () =>
    getJson<{
      status: string;
      default_model: string;
      review_windows: number;
      models: string[];
      registry: import("./types").ModelSpec[];
    }>("/api/health"),
  overview: () => getJson<import("./types").OverviewResponse>("/api/overview"),
  events: () => getJson<{ events: import("./types").EventSummary[] }>("/api/events"),
  seek: (params: { event_id?: string; offset_minutes?: number; timestamp?: string }, signal?: AbortSignal) => {
    const q = new URLSearchParams();
    if (params.event_id) q.set("event_id", params.event_id);
    if (params.offset_minutes !== undefined) q.set("offset_minutes", String(params.offset_minutes));
    if (params.timestamp) q.set("timestamp", params.timestamp);
    return getJson<{ cursor_idx: number; window_end: string }>(`/api/replay/seek?${q.toString()}`, signal);
  },
  replaySlice: (model: string, cursorIdx: number, lookback = 240, signal?: AbortSignal) =>
    getJson<import("./types").ReplaySliceResponse>(
      `/api/replay/slice?model=${encodeURIComponent(model)}&cursor_idx=${cursorIdx}&lookback_windows=${lookback}`,
      signal
    ),
  sensorsSlice: (cursorIdx: number, lookback = 360, signal?: AbortSignal) =>
    getJson<{
      cursor_idx: number;
      requested_cursor_idx?: number;
      requested_lookback_windows?: number;
      clamped?: boolean;
      max_idx?: number;
      series: import("./types").ReplayWindowRow[];
      sensor_describe: Array<Record<string, unknown>>;
      sensor_correlation: Array<Record<string, unknown>>;
    }>(`/api/sensors/slice?cursor_idx=${cursorIdx}&lookback_windows=${lookback}`, signal),
  recoveryAnalysis: () => getJson<Record<string, Array<Record<string, unknown>>>>("/api/recovery/analysis"),
  modelsComparison: () => getJson<Record<string, unknown>>("/api/models/comparison"),
  eventDetail: (eventId: string, signal?: AbortSignal) =>
    getJson<Record<string, unknown>>(`/api/events/${encodeURIComponent(eventId)}`, signal),
};
