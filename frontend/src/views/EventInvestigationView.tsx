import { useEffect, useState } from "react";
import { Play } from "lucide-react";
import { api } from "../api";
import { EventSummary, ReplayWindowRow } from "../types";
import { MODEL_META, TOKENS } from "../tokens";
import { PlotlyChart, buildGapAwareSeries } from "../components/PlotlyChart";

export function EventInvestigationView({
  events,
  onLoadInReplay,
}: {
  events: EventSummary[];
  onLoadInReplay: (eventId: string) => void;
}) {
  const [selectedEvent, setSelectedEvent] = useState("event_4");
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    let alive = true;
    api.eventDetail(selectedEvent).then((d) => {
      if (alive) setDetail(d);
    });
    return () => {
      alive = false;
    };
  }, [selectedEvent]);

  const evObj = detail?.event as { id: string; start: string; end: string } | undefined;
  const windows = (detail?.windows as ReplayWindowRow[]) ?? [];
  const modelScores = (detail?.model_scores as Record<string, Array<{ score: number; raw_alarm: boolean; alarm: boolean }>>) ?? {};
  const frozenRows = (detail?.frozen_per_model as Array<Record<string, unknown>>) ?? [];
  const thresholds = (detail?.thresholds as Record<string, number>) ?? {};

  const resSeries = buildGapAwareSeries(windows, (r) => r.Reservoirs_mean);
  const e5 = modelScores["E05_IF_LOF_residual"] ?? [];
  const e6 = modelScores["E06_STRL"] ?? [];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="card" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 12, color: "#9FB3C8" }}>Inspect Event:</span>
          {events.map((ev) => (
            <button
              key={ev.id}
              className={`btn ${selectedEvent === ev.id ? "btn-primary" : ""}`}
              onClick={() => setSelectedEvent(ev.id)}
            >
              {ev.id}
            </button>
          ))}
        </div>
        <button className="btn btn-primary" onClick={() => onLoadInReplay(selectedEvent)}>
          <Play size={14} /> Load {selectedEvent} in Historical Replay
        </button>
      </div>

      {selectedEvent === "event_4" && (
        <div className="notice-box">
          <strong>Event 4 Persistence Case Study:</strong> In frozen Phase 1.4, <code>E05_IF_LOF_residual</code>{" "}
          records <strong>7 raw hits</strong> inside Event 4, but the longest contiguous streak is{" "}
          <strong>2</strong>, causing <code>E06_STRL (k=3)</code> to report <strong>0 final alarms</strong>.
          In Phase 1.6 retrospective exploratory runs using <code>R2_phase</code>, <code>M07_M06_k3</code>{" "}
          detects Event 4 (31 windows, 11.57% coverage).
        </div>
      )}

      <div className="grid-2">
        <div className="card">
          <div className="card-title">
            <span>{evObj?.id ?? selectedEvent} · Reservoir Pressure Context (±60 min)</span>
          </div>
          <PlotlyChart
            height={280}
            data={[
              {
                x: resSeries.x,
                y: resSeries.y,
                name: "Reservoirs (bar)",
                type: "scatter",
                mode: "lines",
                connectgaps: false,
                line: { color: TOKENS.brand.telemetry_cyan, width: 2 },
              },
            ]}
            layout={
              evObj
                ? {
                    shapes: [
                      {
                        type: "rect",
                        xref: "x",
                        yref: "paper",
                        x0: evObj.start,
                        x1: evObj.end,
                        y0: 0,
                        y1: 1,
                        fillcolor: "rgba(245, 196, 0, 0.14)",
                        line: { width: 1, color: TOKENS.brand.metro_yellow, dash: "dot" },
                      },
                    ],
                  }
                : undefined
            }
          />
        </div>

        <div className="card">
          <div className="card-title">
            <span>E05 Raw Hits vs E06 Persistent Alarms (Shared Score &amp; Threshold)</span>
          </div>
          <PlotlyChart
            height={280}
            data={[
              {
                x: windows.map((w) => w.window_end),
                y: e5.map((x) => x.score),
                name: "Shared E05/E06 Score",
                type: "scatter",
                mode: "lines",
                line: { color: MODEL_META.E05_IF_LOF_residual.color, width: 1.8 },
              },
              {
                x: windows.length ? [windows[0].window_end, windows[windows.length - 1].window_end] : [],
                y: [thresholds.E05_IF_LOF_residual ?? 17.66, thresholds.E05_IF_LOF_residual ?? 17.66],
                name: "Shared P99.5 Threshold",
                type: "scatter",
                mode: "lines",
                line: { color: TOKENS.status.anomaly, width: 1.3, dash: "dash" },
              },
              {
                x: windows.filter((_, i) => e5[i]?.raw_alarm).map((w) => w.window_end),
                y: e5.filter((x) => x.raw_alarm).map((x) => x.score),
                name: "E05 Raw Hit",
                type: "scatter",
                mode: "markers",
                marker: { color: TOKENS.status.warning, size: 7, symbol: "circle-open" },
              },
              {
                x: windows.filter((_, i) => e6[i]?.alarm).map((w) => w.window_end),
                y: e6.filter((x) => x.alarm).map((x) => x.score),
                name: "E06 Final (k=3)",
                type: "scatter",
                mode: "markers",
                marker: { color: TOKENS.brand.metro_yellow, size: 8, symbol: "diamond" },
              },
            ]}
          />
        </div>
      </div>

      <div className="card">
        <div className="card-title">
          <span>Per-Model Frozen Phase 1.4 Results on {selectedEvent}</span>
        </div>
        <table className="data-table">
          <thead>
            <tr>
              <th>Model</th>
              <th>Detected</th>
              <th>Alarm Windows</th>
              <th>Coverage (%)</th>
              <th>First Alarm</th>
              <th>Delay (min)</th>
              <th>Max Score</th>
            </tr>
          </thead>
          <tbody>
            {frozenRows.map((r) => (
              <tr key={String(r.model)}>
                <td style={{ fontWeight: 600, color: MODEL_META[String(r.model)]?.color }}>{String(r.model)}</td>
                <td>{r.detected ? "Yes" : "No"}</td>
                <td className="font-mono-num">{String(r.alarm_windows)}</td>
                <td className="font-mono-num">{(Number(r.event_coverage) * 100).toFixed(2)}%</td>
                <td className="font-mono-num">{r.first_alarm ? String(r.first_alarm) : "—"}</td>
                <td className="font-mono-num">
                  {r.detection_delay_minutes !== null ? Number(r.detection_delay_minutes).toFixed(1) : "—"}
                </td>
                <td className="font-mono-num">{Number(r.max_score).toFixed(4)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
