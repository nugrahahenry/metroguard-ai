import { useState } from "react";
import { useExperience } from "../experience";
import { tr } from "../display";
import { EventSummary, ReplaySliceResponse } from "../types";
import { History } from "lucide-react";
import { ApuComponentId, FALLBACK_MODEL_META, TOKENS, ViewDetailMode } from "../tokens";
import { PlotlyChart, buildGapAwareSeries } from "../components/PlotlyChart";
import { AssetInspector3D } from "../components/AssetInspector3D";
import { AIDecisionInspector } from "../components/AIDecisionInspector";
import { DetectionBadge, OperatingStateBadge } from "../components/StatusBadges";
import { formatNum } from "../utils";
import { ViewHeader } from "../components/ViewHeader";

interface ReplayViewProps {
  replay?: ReplaySliceResponse;
  syncing?: boolean;
  requestedModel?: string;
  requestedCursorIdx?: number;
  events: EventSummary[];
  lookback: number;
  viewMode: ViewDetailMode;
  onChangeLookback: (v: number) => void;
  selectedComponent: ApuComponentId;
  onSelectComponent: (id: ApuComponentId) => void;
  onJumpToEvent: (eventId: string) => void;
}

export function ReplayView({
  replay,
  syncing = false,
  requestedModel,
  requestedCursorIdx,
  events,
  lookback,
  viewMode,
  onChangeLookback,
  selectedComponent,
  onSelectComponent,
  onJumpToEvent,
}: ReplayViewProps) {
  const { locale } = useExperience();
  const [followCursor, setFollowCursor] = useState(true);
  const [zoomRevision, setZoomRevision] = useState(0);
  if (!replay) {
    return (
      <div className="card" data-testid="replay-syncing-state">
        Synchronizing confirmed historical replay slice for {requestedModel ?? "selected model"} (obs{" "}
        {requestedCursorIdx ?? "..."})...
      </div>
    );
  }

  const rows = replay.series;
  const cur = replay.current;
  const spec = replay.model_spec;
  const fallback = FALLBACK_MODEL_META[replay.model] ?? {
    label: replay.model,
    color: TOKENS.brand.telemetry_cyan,
    short: replay.model,
  };
  const modelColor = spec?.color ?? fallback.color;

  const resSeries = buildGapAwareSeries(rows, (r) => r.Reservoirs_mean);
  const actRateSeries = buildGapAwareSeries(rows, (r) => r.active_actual_rate ?? null);
  const expRateSeries = buildGapAwareSeries(rows, (r) => r.active_expected_rate ?? null);
  const scoreSeries = buildGapAwareSeries(rows, (r) => r.score ?? null);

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

  const recoveryLabel =
    spec.recovery_family === "R2"
      ? "R2 Contextual Recovery (State+Bin+Age)"
      : spec.recovery_family === "R0"
      ? "R0 State-Only Recovery"
      : "No Recovery Reference Used";

  const followRange = rows.length > 1
    ? [rows[Math.max(0, rows.length - 60)].window_end, rows[rows.length - 1].window_end]
    : undefined;

  return (
    <div data-testid="replay-view" data-sync-state={syncing ? "syncing" : "confirmed"} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <ViewHeader
        icon={History}
        eyebrow={tr(locale, "TEMPORAL EVIDENCE", "BUKTI HISTORIS")}
        title={tr(locale, "Historical replay", "Replay historis")}
        description={tr(locale, "Move through observed windows while the asset view, model decision, and sensor tracks stay synchronized to one confirmed cursor.", "Telusuri observasi historis; tampilan aset, keputusan AI dan sensor mengikuti waktu yang terkonfirmasi.")}
        context={`${spec.short_label} · ${replay.cursor_window_end} · ${replay.observed_windows_in_slice.toLocaleString()} observed windows`}
      />
      {/* Causal Replay Telemetry Bar */}
      <div
        className="card"
        style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
          <OperatingStateBadge state={cur.operating_state ?? cur.window_state} />
          <DetectionBadge status={cur.detection_status} simple={viewMode === "simple"} />
          {replay.active_reported_events.length > 0 && (
            <span className="badge" style={{ color: "#102537", background: TOKENS.brand.metro_yellow }}>
              REPORTED INTERVAL: {replay.active_reported_events.join(", ")}
            </span>
          )}
          {syncing && (
            <span className="badge" style={{ color: "var(--ui-cyan)", background: "rgba(0,169,214,0.14)" }}>
              {tr(locale, "Last confirmed snapshot shown · pending", "Snapshot terakhir ditampilkan · menunggu")}
            </span>
          )}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 12, color: "var(--ui-muted)" }}>Observed Lookback:</span>
          <select
            className="ctrl-select"
            value={lookback}
            onChange={(e) => onChangeLookback(Number(e.target.value))}
          >
            <option value={120}>120 obs windows (2h obs)</option>
            <option value={240}>240 obs windows (4h obs)</option>
            <option value={720}>720 obs windows (12h obs)</option>
          </select>
          <button
            className={`btn ${followCursor ? "btn-primary" : ""}`}
            data-testid="follow-cursor-btn"
            onClick={() => { setFollowCursor(true); setZoomRevision((value) => value + 1); }}
            title={tr(locale, "Keep the latest confirmed cursor in view", "Pertahankan cursor terkonfirmasi terbaru dalam tampilan")}
          >
            {tr(locale, "Follow cursor", "Ikuti cursor")}
          </button>
          <button
            className="btn"
            data-testid="reset-replay-zoom-btn"
            onClick={() => { setFollowCursor(false); setZoomRevision((value) => value + 1); }}
            title={tr(locale, "Reset chart zoom", "Reset zoom grafik")}
          >
            {tr(locale, "Reset view", "Reset tampilan")}
          </button>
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
          <div className="kpi-label">
            {spec?.threshold_type === "fixed_rule" ? "Rule Output" : "Model Score"} ({spec?.short_label ?? fallback.short})
          </div>
          <div className="kpi-value" style={{ color: "var(--ui-text)" }}>
            {cur.detection_status === "unknown"
              ? "Unknown"
              : formatNum(cur.score, spec?.threshold_type === "fixed_rule" ? 1 : 4, "Unknown")}
          </div>
          <div className="kpi-sub">
            {spec?.threshold_type === "fixed_rule" ? "Fixed Rule Threshold" : "Threshold"}:{" "}
            {formatNum(replay.threshold, spec?.threshold_type === "fixed_rule" ? 1 : 4)} · k={replay.persistence_k} · Streak:{" "}
            {cur.streak ?? 0}/{replay.persistence_k}
          </div>
        </div>

        <div className="card">
          <div className="kpi-label">Reservoirs / Motor Current</div>
          <div className="kpi-value">
            {formatNum(cur.Reservoirs_mean, 2)} bar · {formatNum(cur.Motor_current_mean, 2)} A
          </div>
          <div className="kpi-sub">
            Samples: {cur.n_samples} · Continuity #{cur.continuity_id}
          </div>
        </div>

        <div className="card">
          <div className="kpi-label">{recoveryLabel}</div>
          <div className="kpi-value">
            {spec.recovery_family === "none"
              ? "Not Applicable"
              : `${formatNum(cur.active_actual_rate, 3, "Unknown")} / ${formatNum(
                  cur.active_expected_rate,
                  3,
                  "Unknown"
                )}`}
          </div>
          <div className="kpi-sub">
            {spec.recovery_family === "none"
              ? "Model uses multivariate/rule score only"
              : `Supported pairs: ${cur.active_supported_pairs ?? 0} · Deficit: ${formatNum(
                  cur.active_recovery_deficit,
                  3,
                  "Unknown"
                )} bar/min`}
          </div>
        </div>

        <div className="card">
          <div className="kpi-label">Window Exposure &amp; Gaps</div>
          <div className="kpi-value">{replay.observed_windows_in_slice} obs</div>
          <div className="kpi-sub">
            Calendar span: {formatNum(replay.calendar_span_minutes, 0)}m · Gaps: {replay.continuity_gaps_in_slice}
          </div>
        </div>
      </div>

          <AIDecisionInspector
            context={replay.decision_context}
            modelSpec={spec}
            viewMode={viewMode}
            continuityId={cur.continuity_id}
            syncing={syncing}
          />

      {/* Multi-Track Synchronized Plotly Charts */}
      <div className="grid-2">
        <div className="card">
          <div className="card-title">
            <span>
              Reservoir Pressure &amp; {spec.recovery_family === "none" ? "Observation" : `${spec.recovery_family} Recovery Rate`} (No Gap Interpolation)
            </span>
            <span className="font-mono-num" style={{ fontSize: 11, color: "var(--ui-muted)" }}>
              {gapRows.length} continuity breaks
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
              ...(spec.recovery_family !== "none"
                ? [
                    {
                      x: actRateSeries.x,
                      y: actRateSeries.y,
                      name: "Actual rate (bar/m)",
                      yaxis: "y2",
                      type: "scatter" as const,
                      mode: "lines" as const,
                      connectgaps: false,
                      line: { color: "#94A3B8", width: 1.3 },
                    },
                    {
                      x: expRateSeries.x,
                      y: expRateSeries.y,
                      name: `Expected ${spec.recovery_family} (bar/m)`,
                      yaxis: "y2",
                      type: "scatter" as const,
                      mode: "lines" as const,
                      connectgaps: false,
                      line: { color: TOKENS.brand.metro_yellow, width: 1.5, dash: "dot" as const },
                    },
                  ]
                : []),
            ]}
            layout={{
              shapes,
              uirevision: `replay-pressure-${replay.model}-${zoomRevision}`,
              xaxis: followCursor && followRange ? { range: followRange, autorange: false } : { autorange: true },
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
            <span>{spec?.display_name ?? fallback.label} — Score &amp; Alarms (Up to Cursor)</span>
            <span className="font-mono-num" style={{ fontSize: 11, color: "var(--ui-muted)" }}>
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
                line: { color: modelColor, width: 2 },
              },
              {
                x: rows.length ? [rows[0].window_end, rows[rows.length - 1].window_end] : [],
                y: [replay.threshold, replay.threshold],
                name: spec?.threshold_label ?? replay.threshold_label ?? "P99.5 Threshold",
                type: "scatter",
                mode: "lines",
                line: { color: TOKENS.status.anomaly, width: 1.3, dash: "dash" },
              },
              {
                x: rawAlarmRows.map((r) => r.window_end),
                y: rawAlarmRows.map((r) => r.score ?? null),
                name: "Raw Hit",
                type: "scatter",
                mode: "markers",
                marker: { color: TOKENS.status.warning, size: 6, symbol: "circle-open" },
              },
              {
                x: finalAlarmRows.map((r) => r.window_end),
                y: finalAlarmRows.map((r) => r.score ?? null),
                name: "Persistent Alarm",
                type: "scatter",
                mode: "markers",
                marker: { color: TOKENS.status.anomaly, size: 8, symbol: "diamond" },
              },
            ]}
            layout={{
              shapes,
              uirevision: `replay-score-${replay.model}-${zoomRevision}`,
              xaxis: followCursor && followRange ? { range: followRange, autorange: false } : { autorange: true },
              yaxis: { title: "Anomaly Score (Not Probability)", gridcolor: "rgba(220,228,234,0.1)" },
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
        syncing={syncing}
      />
    </div>
  );
}
