import { useState } from "react";
import { useExperience } from "../experience";
import { eventDisplayName, tr } from "../display";
import { EventSummary, ReplaySliceResponse, ReplaySyncState } from "../types";
import { Activity, CalendarClock, Crosshair, Fingerprint, History, LineChart, RotateCcw } from "lucide-react";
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
  syncState?: ReplaySyncState;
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
  syncState = "initial",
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
      <div className="card" data-testid="replay-syncing-state" data-sync-state={syncState}>
        {syncState === "failed"
          ? tr(locale, "Replay request failed and the last confirmed snapshot remains available.", "Permintaan replay gagal namun snapshot terkonfirmasi terakhir tetap tersedia.")
          : tr(locale, "Synchronizing confirmed historical replay slice", "Menyelaraskan potongan replay historis terkonfirmasi")} {requestedModel ?? tr(locale, "selected model", "model terpilih")} (obs {requestedCursorIdx ?? "..."})…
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
    <div data-testid="replay-view" data-sync-state={syncState} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <ViewHeader
        icon={History}
        eyebrow={tr(locale, "TEMPORAL EVIDENCE", "BUKTI HISTORIS")}
        title={tr(locale, "Historical replay", "Replay historis")}
        description={viewMode === "simple"
          ? tr(locale, "Step through recorded minutes while 3D visuals and alarms follow along.", "Telusuri rekaman historis sementara tampilan 3D dan status alarm bergerak sinkron.")
          : tr(locale, "Move through observed windows while the asset view, model decision, and sensor tracks stay synchronized to one confirmed cursor.", "Telusuri observasi historis agar tampilan aset, keputusan AI, dan sensor mengikuti waktu terkonfirmasi.")}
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
          {syncState === "failed" ? (
            <span className="badge" style={{ color: "var(--ui-status-anomaly)", background: "rgba(229,72,77,0.14)" }}>
              {tr(locale, "Last confirmed shown · request failed", "Snapshot terakhir ditampilkan · permintaan gagal")}
            </span>
          ) : syncing ? (
            <span className="badge" style={{ color: "var(--ui-cyan)", background: "rgba(0,169,214,0.14)" }}>
              {tr(locale, "Last confirmed snapshot shown · pending", "Snapshot terakhir ditampilkan · menunggu")}
            </span>
          ) : cur.detection_status === "unknown" || cur.known === false ? (
            <span className="badge" data-evidence-state="unavailable" style={{ color: "var(--ui-status-unknown)", background: "rgba(148,163,184,0.18)" }}>
              {tr(locale, "Confirmed window · evaluation unavailable", "Window terkonfirmasi · evaluasi tidak tersedia")}
            </span>
          ) : null}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 12, color: "var(--ui-muted)" }}>{tr(locale, "Observed lookback:", "Lookback observasi:")}</span>
          <select
            className="ctrl-select"
            value={lookback}
            onChange={(e) => onChangeLookback(Number(e.target.value))}
          >
            <option value={120}>120 {tr(locale, "observed windows", "window observasi")} (2h {tr(locale, "observed", "observasi")})</option>
            <option value={240}>240 {tr(locale, "observed windows", "window observasi")} (4h {tr(locale, "observed", "observasi")})</option>
            <option value={720}>720 {tr(locale, "observed windows", "window observasi")} (12h {tr(locale, "observed", "observasi")})</option>
          </select>
          <button
            className={`btn ${followCursor ? "btn-primary" : ""}`}
            data-testid="follow-cursor-btn"
            onClick={() => { setFollowCursor(true); setZoomRevision((value) => value + 1); }}
            title={tr(locale, "Keep the latest confirmed cursor in view", "Pertahankan cursor terkonfirmasi terbaru dalam tampilan")}
          >
            <Crosshair size={14} />
            {tr(locale, "Follow cursor", "Ikuti cursor")}
          </button>
          <button
            className="btn"
            data-testid="reset-replay-zoom-btn"
            onClick={() => { setFollowCursor(false); setZoomRevision((value) => value + 1); }}
            title={tr(locale, "Reset chart zoom", "Reset zoom grafik")}
          >
            <RotateCcw size={14} />
            {tr(locale, "Reset view", "Reset tampilan")}
          </button>
          {events.map((ev) => (
            <button key={ev.id} className="btn" onClick={() => onJumpToEvent(ev.id)}>
              <CalendarClock size={13} />
              {eventDisplayName(ev.id, locale)}
            </button>
          ))}
        </div>
      </div>
      {viewMode === "engineering" && (
        <>
          <p className="sensor-method-note replay-method-note">
            {tr(locale, "Speed advances observed windows per tick rather than calendar minutes per second. Lookback counts observed 60-second windows and may span gaps.", "Kecepatan memajukan window observasi per tick, bukan menit kalender per detik. Lookback menghitung jumlah window 60 detik yang dapat melintasi jeda data.")}
          </p>

          <div className="card replay-identity-card" data-testid="replay-request-identity">
            <div className="card-title">
              <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                <Fingerprint size={15} color="var(--ui-cyan)" />
                {tr(locale, "Replay request identity", "Identitas permintaan replay")}
              </span>
            </div>
            <div className="replay-identity-grid">
              <span>{tr(locale, "Confirmed", "Terkonfirmasi")}: <strong>{replay.model} · obs {replay.cursor_idx} · {replay.cursor_window_end} · {replay.requested_lookback_windows ?? lookback}w</strong></span>
              <span>{tr(locale, "Requested", "Diminta")}: <strong>{requestedModel ?? replay.model} · obs {requestedCursorIdx ?? replay.requested_cursor_idx ?? replay.cursor_idx} · {lookback}w</strong></span>
              <span className={`badge ${replay.clamped ? "replay-clamped" : ""}`} data-clamped={replay.clamped ? "true" : "false"}>
                {replay.clamped ? tr(locale, "Cursor clamped to dataset boundary", "Cursor dibatasi ke batas dataset") : tr(locale, "Cursor within dataset boundary", "Cursor berada dalam batas dataset")}
              </span>
            </div>
          </div>
        </>
      )}

      {/* Synchronized Telemetry Readout Cards */}
      <div className="grid-4">
        <div className="card">
          <div className="kpi-label">
            {spec?.threshold_type === "fixed_rule" ? tr(locale, "Rule Output", "Output Aturan") : tr(locale, "Model Score", "Skor Model")} ({spec?.short_label ?? fallback.short})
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
          <div className="kpi-label">{tr(locale, "Window Exposure & Gaps", "Cakupan Window & Gap")}</div>
          <div className="kpi-value">{replay.observed_windows_in_slice} obs</div>
          <div className="kpi-sub">
            {tr(locale, "Calendar span", "Rentang kalender")}: {formatNum(replay.calendar_span_minutes, 0)}m · {tr(locale, "Gaps", "Gap")}: {replay.continuity_gaps_in_slice}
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
            <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
              <Activity size={15} color="var(--ui-cyan)" />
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
            <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
              <LineChart size={15} color="var(--ui-accent-text)" />
              {spec?.display_name ?? fallback.label} — Score &amp; Alarms (Up to Cursor)
            </span>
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
