const API_BASE = "";

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`);
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`API ${path} failed (${res.status}): ${text}`);
  }
  return (await res.json()) as T;
}

export const api = {
  health: () => getJson<{ status: string; review_windows: number; models: string[] }>("/api/health"),
  overview: () => getJson<import("./types").OverviewResponse>("/api/overview"),
  events: () => getJson<{ events: import("./types").EventSummary[] }>("/api/events"),
  seek: (params: { event_id?: string; offset_minutes?: number; timestamp?: string }) => {
    const q = new URLSearchParams();
    if (params.event_id) q.set("event_id", params.event_id);
    if (params.offset_minutes !== undefined) q.set("offset_minutes", String(params.offset_minutes));
    if (params.timestamp) q.set("timestamp", params.timestamp);
    return getJson<{ cursor_idx: number; window_end: string }>(`/api/replay/seek?${q.toString()}`);
  },
  timeline: (model: string) =>
    getJson<{
      model: string;
      threshold: number;
      total_windows: number;
      bins: Array<{
        bin_id: number;
        start_idx: number;
        end_idx: number;
        window_end: string;
        max_score: number;
        any_raw_alarm: number;
        any_alarm: number;
      }>;
      events: Array<{ id: string; start: string; end: string }>;
    }>(`/api/replay/timeline?model=${encodeURIComponent(model)}&bins=360`),
  replaySlice: (model: string, cursorIdx: number, lookback = 240) =>
    getJson<import("./types").ReplaySliceResponse>(
      `/api/replay/slice?model=${encodeURIComponent(model)}&cursor_idx=${cursorIdx}&lookback_windows=${lookback}`
    ),
  sensorsSlice: (cursorIdx: number, lookback = 360) =>
    getJson<{
      cursor_idx: number;
      series: import("./types").ReplayWindowRow[];
      sensor_describe: Array<Record<string, unknown>>;
      sensor_correlation: Array<Record<string, unknown>>;
    }>(`/api/sensors/slice?cursor_idx=${cursorIdx}&lookback_windows=${lookback}`),
  recoveryAnalysis: () => getJson<Record<string, Array<Record<string, unknown>>>>("/api/recovery/analysis"),
  modelsComparison: () => getJson<Record<string, Record<string, unknown>>>("/api/models/comparison"),
  eventDetail: (eventId: string) => getJson<Record<string, unknown>>(`/api/events/${encodeURIComponent(eventId)}`),
};
