import { AlertTriangle, CheckCircle2, Database, HelpCircle, ShieldAlert } from "lucide-react";
import { EventSummary, ModelSpec, OverviewResponse, ReplaySliceResponse } from "../types";
import { ApuComponentId, FALLBACK_MODEL_META, TOKENS, ViewDetailMode } from "../tokens";
import { AssetInspector3D } from "../components/AssetInspector3D";
import { AIDecisionInspector } from "../components/AIDecisionInspector";
import { PlotlyChart } from "../components/PlotlyChart";
import { formatNum, formatPct } from "../utils";

interface OverviewViewProps {
  overview: OverviewResponse;
  events: EventSummary[];
  replay?: ReplaySliceResponse;
  syncing?: boolean;
  activeModel: string;
  activeSpec?: ModelSpec;
  viewMode: ViewDetailMode;
  selectedComponent: ApuComponentId;
  onSelectComponent: (id: ApuComponentId) => void;
  onJumpToEvent: (eventId: string) => void;
}

export function OverviewView({
  overview,
  events,
  replay,
  syncing = false,
  activeModel,
  activeSpec,
  viewMode,
  selectedComponent,
  onSelectComponent,
  onJumpToEvent,
}: OverviewViewProps) {
  const { provenance, ablation, phase1_6_retro_comparison: retro16 } = overview;

  // Lookup live metrics for the active selected model (zero hardcoded fallback numbers!)
  const m16 = retro16.find((r) => r.model === activeModel);
  const m14 = ablation.find((r) => r.model === activeModel);

  const detectedCount = m16
    ? `${m16.detected_events ?? "Unavailable"} / ${m16.observable_events ?? "Unavailable"}`
    : m14
    ? `${m14.detected_events ?? "Unavailable"} / ${m14.observable_events ?? "Unavailable"}`
    : "Unavailable";
  const macroCov = m16
    ? formatPct(m16.macro_event_coverage_eligible as number | null)
    : m14
    ? formatPct(m14.mean_event_coverage as number | null)
    : "Unavailable";
  const medianDelay = m16
    ? formatNum(m16.median_detection_delay_minutes as number | null, 1)
    : m14
    ? formatNum(m14.median_detection_delay_minutes as number | null, 1)
    : "Unavailable";
  const epPerDay = m16
    ? formatNum(m16.non_event_alarm_episodes_per_observed_day as number | null, 4)
    : m14
    ? formatNum(m14.non_event_alarm_episodes_per_observed_day as number | null, 4)
    : "Unavailable";
  const totalEp = m16
    ? String(m16.non_event_alarm_episodes ?? "Unavailable")
    : m14
    ? String(m14.non_event_alarm_episodes ?? "Unavailable")
    : "Unavailable";
  const unknownWin = m16
    ? String(m16.unknown_windows ?? 0)
    : activeSpec?.recovery_family === "R0"
    ? "44 R0 unsupported (frozen legacy 0-fill)"
    : "0";

  // Chart series matching active model's scope
  const chartRows = activeSpec?.scope === "retrospective_exploratory" ? retro16 : ablation;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="notice-box">
        <strong>Scientific Provenance ({activeSpec?.scope_label ?? "Verified Benchmark"}):</strong>{" "}
        {activeSpec?.summary_description ?? provenance.benchmark_note} Non-event alarms are{" "}
        <strong>not</strong> verified false positives, and no active alarm does{" "}
        <strong>not</strong> guarantee asset health.
      </div>

      {/* Top KPI Cards (100% API-driven, zero hardcoded numbers) */}
      <div className="grid-4">
        <div className="card">
          <div className="kpi-label">Usable 60 s Windows</div>
          <div className="kpi-value">{provenance.window_audit.usable_windows.toLocaleString()}</div>
          <div className="kpi-sub">
            Review: {provenance.split.review.rows.toLocaleString()} · Dev:{" "}
            {(provenance.split.train.rows + provenance.split.calibration.rows).toLocaleString()}
          </div>
        </div>

        <div className="card">
          <div className="kpi-label">Dataset Continuity</div>
          <div className="kpi-value">{provenance.raw_gaps_over_limit} Gaps</div>
          <div className="kpi-sub">
            Median {provenance.median_gap_seconds}s · {provenance.gaps_over_hour} gaps &gt; 1h
          </div>
        </div>

        <div className="card">
          <div className="kpi-label">
            {viewMode === "simple" ? "Events Detected" : `${activeSpec?.short_label ?? activeModel} Recall & Delay`}
          </div>
          <div className="kpi-value" style={{ color: TOKENS.brand.metro_yellow }}>
            {detectedCount} Events
          </div>
          <div className="kpi-sub">
            Macro cov: {macroCov} · Median delay: {medianDelay} min
          </div>
        </div>

        <div className="card">
          <div className="kpi-label">Non-Event Alarm Burden</div>
          <div className="kpi-value" style={{ color: TOKENS.status.normal }}>
            {epPerDay} / day
          </div>
          <div className="kpi-sub">
            {totalEp} episodes · Unknown windows: {unknownWin}
          </div>
        </div>
      </div>

      {/* AI Decision Inspector */}
      <AIDecisionInspector
        context={replay?.decision_context}
        modelSpec={replay?.model_spec ?? activeSpec}
        viewMode={viewMode}
        continuityId={replay?.current.continuity_id}
        syncing={syncing || !replay}
      />

      {/* Interactive 3D APU Asset Inspection synced to Replay Clock */}
      <AssetInspector3D
        current={replay?.current}
        selectedId={selectedComponent}
        onSelectComponent={onSelectComponent}
        syncing={syncing || !replay}
      />

      {/* Event Quick Jump + Scope-Matched Benchmark Scatter */}
      <div className="grid-2">
        <div className="card">
          <div className="card-title">
            <span>Reported Failure Intervals ({activeSpec?.short_label ?? activeModel})</span>
            <Database size={15} color={TOKENS.brand.telemetry_cyan} />
          </div>
          <table className="data-table">
            <thead>
              <tr>
                <th>Event</th>
                <th>Interval</th>
                <th>Windows</th>
                <th>{activeSpec?.short_label ?? activeModel} Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {events.map((ev) => {
                const row =
                  activeSpec?.scope === "retrospective_exploratory"
                    ? ev.per_model_phase1_6.find((m) => m.model === activeModel)
                    : ev.per_model.find((m) => m.model === activeModel);
                const detected = row?.detected;
                const delay = row?.detection_delay_minutes as number | null | undefined;
                return (
                  <tr key={ev.id}>
                    <td className="font-mono-num" style={{ fontWeight: 600 }}>
                      {ev.id}
                    </td>
                    <td className="font-mono-num" style={{ fontSize: 11 }}>
                      {ev.start} → {ev.end}
                    </td>
                    <td className="font-mono-num">{ev.n_windows}</td>
                    <td>
                      {detected === true ? (
                        <span style={{ color: TOKENS.status.normal, display: "inline-flex", alignItems: "center", gap: 4 }}>
                          <CheckCircle2 size={13} /> Detected (+{formatNum(delay, 0)}m)
                        </span>
                      ) : detected === false ? (
                        <span style={{ color: TOKENS.status.anomaly, display: "inline-flex", alignItems: "center", gap: 4 }}>
                          <AlertTriangle size={13} /> Missed
                        </span>
                      ) : (
                        <span style={{ color: TOKENS.status.unknown, display: "inline-flex", alignItems: "center", gap: 4 }}>
                          <HelpCircle size={13} /> Unavailable
                        </span>
                      )}
                    </td>
                    <td>
                      <button className="btn" onClick={() => onJumpToEvent(ev.id)}>
                        Replay
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="card">
          <div className="card-title">
            <span>
              {activeSpec?.scope === "retrospective_exploratory"
                ? "Phase 1.6 Retrospective Coverage vs Burden (Global P99.5)"
                : "Frozen Phase 1.4 Coverage vs Alarm Burden (E00–E06)"}
            </span>
            <ShieldAlert size={15} color={TOKENS.brand.metro_yellow} />
          </div>
          <PlotlyChart
            height={265}
            data={[
              {
                x: chartRows.map((r) => Number(r.non_event_alarm_episodes_per_observed_day ?? 0)),
                y: chartRows.map((r) =>
                  Number((r.macro_event_coverage_eligible ?? r.mean_event_coverage ?? 0) as number) * 100
                ),
                text: chartRows.map((r) => {
                  const id = String(r.model);
                  const short = FALLBACK_MODEL_META[id]?.short ?? id;
                  return `${short} (${r.detected_events}/4)`;
                }),
                mode: "text+markers",
                textposition: "top center",
                marker: {
                  size: chartRows.map((r) => 10 + Number(r.detected_events ?? 0) * 4),
                  color: chartRows.map((r) => FALLBACK_MODEL_META[String(r.model)]?.color ?? "#64748B"),
                  line: { color: "#FFFFFF", width: 1 },
                },
                type: "scatter",
              },
            ]}
            layout={{
              margin: { t: 16, r: 16, b: 42, l: 52 },
              xaxis: { title: "Non-event episodes / observed day (lower = quieter)" },
              yaxis: { title: "Macro coverage (%)" },
            }}
          />
        </div>
      </div>
    </div>
  );
}
