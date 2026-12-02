import { ReplaySliceResponse, EventSummary } from "../types";
import { ApuComponentId, MODEL_META, TOKENS } from "../tokens";
import { PlotlyChart, buildGapAwareSeries } from "../components/PlotlyChart";
import { AssetInspector3D } from "../components/AssetInspector3D";
import { DetectionBadge, OperatingStateBadge } from "../components/StatusBadges";

interface ReplayViewProps {
  replay?: ReplaySliceResponse;
  events: EventSummary[];
  lookback: number;
  onChangeLookback: (v: number) => void;
  selectedComponent: ApuComponentId;
  onSelectComponent: (id: ApuComponentId) => void;
  onJumpToEvent: (eventId: string) => void;
}

export function ReplayView({
  replay,
  events,
  lookback,
  onChangeLookback,
  selectedComponent,
  onSelectComponent,
  onJumpToEvent,
}: ReplayViewProps) {
  if (!replay) {
    return <div className="card">Loading frozen historical replay slice...</div>;
  }

  const rows = replay.series;
  const cur = replay.current;
  const meta = MODEL_META[replay.model] ?? { label: replay.model, color: TOKENS.brand.telemetry_cyan };

  const resSeries = buildGapAwareSeries(rows, (r) => r.Reservoirs_mean);
  const actRateSeries = buildGapAwareSeries(rows, (r) => r.actual_rate);
  const expRateSeries = buildGapAwareSeries(rows, (r) => r.expected_rate);
  const scoreSeries = buildGapAwareSeries(rows, (r) => r.score);

  const rawAlarmRows = rows.filter((r) => r.raw_alarm);
  const finalAlarmRows = rows.filter((r) => r.alarm);
  const gapRows = rows.filter((r) => r.gap_before);

  const shapes: Array<Partial<Plotly.Shape>> = [];
  const winStart = rows[0]?.window_end;
  const winEnd = rows[rows.length - 1]?.window_end;
  if (winStart && winEnd) {
    for (const ev of events) {
      if (ev.end >= winStart && ev.start <= winEnd) {
        shapes.push({
          type: "rect",
          xref: "x",
          yref: "paper",
          x0: ev.start < winStart ? winStart : ev.start,
          x1: ev.end > winEnd ? winEnd : ev.end,
          y0: 0,
          y1: 1,
          fillcolor: "rgba(245, 196, 0, 0.12)",
          line: { width: 1, color: "rgba(245, 196, 0, 0.45)", dash: "dot" },
        });
      }
    }
    for (const g of gapRows) {
      shapes.push({
        type: "line",
        xref: "x",
        yref: "paper",
        x0: g.window_end,
        x1: g.window_end,
        y0: 0,
        y1: 1,
        line: { width: 1.2, color: TOKENS.status.unknown, dash: "dash" },
      });
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Causal Replay Telemetry Bar */}
      <div className="card" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
          <OperatingStateBadge state={cur.operating_state ?? cur.window_state} />
          <DetectionBadge status={cur.detection_status} />
          {replay.active_reported_events.length > 0 && (
            <span className="badge" style={{ color: "#102537", background: TOKENS.brand.metro_yellow }}>
              REPORTED INTERVAL: {replay.active_reported_events.join(", ")}
            </span>
          )}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 12, color: "#9FB3C8" }}>Lookback:</span>
          <select
            className="ctrl-select"
            value={lookback}
            onChange={(e) => onChangeLookback(Number(e.target.value))}
          >
            <option value={120}>120 min (2h)</option>
            <option value={240}>240 min (4h)</option>
            <option value={720}>720 min (12h)</option>
          </select>
          {events.map((ev) => (
            <button key={ev.id} className="btn" onClick={() => onJumpToEvent(ev.id)}>
              {ev.id}
            </button>
          ))}
        </div>
      </div>

      {/* Synchronized Telemetry Readout Cards */}
      <div className="grid-4">
        <div className="card">
          <div className="kpi-label">Model Score ({meta.short})</div>
          <div className="kpi-value" style={{ color: meta.color }}>
            {cur.score !== undefined ? cur.score.toFixed(4) : "—"}
          </div>
          <div className="kpi-sub">Threshold: {replay.threshold.toFixed(4)} · k={replay.persistence_k}</div>
        </div>
        <div className="card">
          <div className="kpi-label">Reservoirs / Motor</div>
          <div className="kpi-value">
            {cur.Reservoirs_mean.toFixed(2)} bar · {cur.Motor_current_mean.toFixed(2)} A
          </div>
          <div className="kpi-sub">Samples in window: {cur.n_samples} · Continuity #{cur.continuity_id}</div>
        </div>
        <div className="card">
          <div className="kpi-label">Recovery Rate (Act / Exp)</div>
          <div className="kpi-value">
            {cur.actual_rate !== null ? cur.actual_rate.toFixed(3) : "Unknown"} /{" "}
            {cur.expected_rate !== null ? cur.expected_rate.toFixed(3) : "Unknown"}
          </div>
          <div className="kpi-sub">
            Supported pairs: {cur.supported_pairs} · Deficit: {cur.recovery_score.toFixed(3)} bar/min
          </div>
        </div>
        <div className="card">
          <div className="kpi-label">Raw vs Persistent Alarm</div>
          <div className="kpi-value" style={{ color: cur.alarm ? TOKENS.status.anomaly : cur.raw_alarm ? TOKENS.status.warning : TOKENS.status.normal }}>
            {cur.alarm ? "PERSISTENT ALARM" : cur.raw_alarm ? "RAW HIT ONLY" : "NO ALARM"}
          </div>
          <div className="kpi-sub">Strictly causal: future windows after cursor hidden</div>
        </div>
      </div>

      {/* Multi-Track Synchronized Plotly Charts */}
      <div className="grid-2">
        <div className="card">
          <div className="card-title">
            <span>Reservoir Pressure & Recovery Rate (No Gap Interpolation)</span>
            <span className="font-mono-num" style={{ fontSize: 11, color: "#9FB3C8" }}>
              {gapRows.length} continuity breaks in slice
            </span>
          </div>
          <PlotlyChart
            height={300}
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
              {
                x: actRateSeries.x,
                y: actRateSeries.y,
                name: "Actual rate (bar/m)",
                yaxis: "y2",
                type: "scatter",
                mode: "lines",
                connectgaps: false,
                line: { color: "#94A3B8", width: 1.3 },
              },
              {
                x: expRateSeries.x,
                y: expRateSeries.y,
                name: "Expected rate (bar/m)",
                yaxis: "y2",
                type: "scatter",
                mode: "lines",
                connectgaps: false,
                line: { color: TOKENS.brand.metro_yellow, width: 1.5, dash: "dot" },
              },
            ]}
            layout={{
              shapes,
              yaxis: { title: "Pressure (bar)", gridcolor: "rgba(220,228,234,0.1)" },
              yaxis2: {
                title: "Rate (bar/min)",
                overlaying: "y",
                side: "right",
                gridcolor: "rgba(0,0,0,0)",
              },
            }}
          />
        </div>

        <div className="card">
          <div className="card-title">
            <span>{meta.label} Score & Alarms (Up to Cursor)</span>
            <span className="font-mono-num" style={{ fontSize: 11, color: "#9FB3C8" }}>
              Raw: {rawAlarmRows.length} · Final: {finalAlarmRows.length}
            </span>
          </div>
          <PlotlyChart
            height={300}
            data={[
              {
                x: scoreSeries.x,
                y: scoreSeries.y,
                name: "Model Score",
                type: "scatter",
                mode: "lines",
                connectgaps: false,
                line: { color: meta.color, width: 2 },
              },
              {
                x: rows.length ? [rows[0].window_end, rows[rows.length - 1].window_end] : [],
                y: [replay.threshold, replay.threshold],
                name: "P99.5 Threshold",
                type: "scatter",
                mode: "lines",
                line: { color: TOKENS.status.anomaly, width: 1.3, dash: "dash" },
              },
              {
                x: rawAlarmRows.map((r) => r.window_end),
                y: rawAlarmRows.map((r) => r.score ?? 0),
                name: "Raw Hit",
                type: "scatter",
                mode: "markers",
                marker: { color: TOKENS.status.warning, size: 6, symbol: "circle-open" },
              },
              {
                x: finalAlarmRows.map((r) => r.window_end),
                y: finalAlarmRows.map((r) => r.score ?? 0),
                name: "Persistent Alarm",
                type: "scatter",
                mode: "markers",
                marker: { color: TOKENS.status.anomaly, size: 8, symbol: "diamond" },
              },
            ]}
            layout={{
              shapes,
              yaxis: { title: "Anomaly Score", gridcolor: "rgba(220,228,234,0.1)" },
            }}
          />
        </div>
      </div>

      {/* Compact Synced 3D / 2D Asset Inspector */}
      <AssetInspector3D
        current={cur}
        selectedId={selectedComponent}
        onSelectComponent={onSelectComponent}
        compact
      />
    </div>
  );
}
