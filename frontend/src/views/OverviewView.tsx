import { AlertTriangle, CheckCircle2, Database, ShieldAlert } from "lucide-react";
import { OverviewResponse, ReplaySliceResponse, EventSummary } from "../types";
import { ApuComponentId, MODEL_META, TOKENS } from "../tokens";
import { AssetInspector3D } from "../components/AssetInspector3D";
import { PlotlyChart } from "../components/PlotlyChart";

interface OverviewViewProps {
  overview: OverviewResponse;
  events: EventSummary[];
  replay?: ReplaySliceResponse;
  selectedComponent: ApuComponentId;
  onSelectComponent: (id: ApuComponentId) => void;
  onJumpToEvent: (eventId: string) => void;
}

export function OverviewView({
  overview,
  events,
  replay,
  selectedComponent,
  onSelectComponent,
  onJumpToEvent,
}: OverviewViewProps) {
  const { provenance, ablation } = overview;
  const e06 = ablation.find((r) => r.model === "E06_STRL");
  const e05 = ablation.find((r) => r.model === "E05_IF_LOF_residual");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="notice-box">
        <strong>Scientific Provenance:</strong> {provenance.benchmark_note} Non-event alarms are{" "}
        <strong>not</strong> verified false positives, and no-alarm status does{" "}
        <strong>not</strong> guarantee asset health.
      </div>

      {/* Top KPI Cards */}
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
            Median cadence {provenance.median_gap_seconds}s · {provenance.gaps_over_hour} gaps &gt; 1h
          </div>
        </div>

        <div className="card">
          <div className="kpi-label">Frozen E06 STRL Recall</div>
          <div className="kpi-value" style={{ color: TOKENS.brand.metro_yellow }}>
            {String(e06?.detected_events ?? 3)} / {String(e06?.observable_events ?? 4)} Events
          </div>
          <div className="kpi-sub">
            Missed Event 4 (7 raw hits, max streak 2 &lt; k=3)
          </div>
        </div>

        <div className="card">
          <div className="kpi-label">Non-Event Episode Burden</div>
          <div className="kpi-value" style={{ color: TOKENS.status.normal }}>
            {Number(e06?.non_event_alarm_episodes_per_observed_day ?? 0.402).toFixed(3)} / day
          </div>
          <div className="kpi-sub">
            {String(e06?.non_event_alarm_episodes ?? 43)} episodes vs {String(e05?.non_event_alarm_episodes ?? 775)} for E05 (-94.45%)
          </div>
        </div>
      </div>

      {/* Interactive 3D APU Asset Inspection synced to Replay Clock */}
      <AssetInspector3D
        current={replay?.current}
        selectedId={selectedComponent}
        onSelectComponent={onSelectComponent}
      />

      {/* Event Quick Jump + Frozen Benchmark Summary */}
      <div className="grid-2">
        <div className="card">
          <div className="card-title">
            <span>Reported Failure Intervals (UCI MetroPT-3)</span>
            <Database size={15} color={TOKENS.brand.telemetry_cyan} />
          </div>
          <table className="data-table">
            <thead>
              <tr>
                <th>Event</th>
                <th>Interval</th>
                <th>Windows</th>
                <th>E06 Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {events.map((ev) => {
                const e6 = ev.per_model.find((m) => m.model === "E06_STRL");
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
                      {e6?.detected ? (
                        <span style={{ color: TOKENS.status.normal, display: "inline-flex", alignItems: "center", gap: 4 }}>
                          <CheckCircle2 size={13} /> Detected (+{e6.detection_delay_minutes}m)
                        </span>
                      ) : (
                        <span style={{ color: TOKENS.status.anomaly, display: "inline-flex", alignItems: "center", gap: 4 }}>
                          <AlertTriangle size={13} /> Missed (Streak &lt; 3)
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
            <span>Frozen Phase 1.4 Coverage vs Alarm Burden</span>
            <ShieldAlert size={15} color={TOKENS.brand.metro_yellow} />
          </div>
          <PlotlyChart
            height={255}
            data={[
              {
                x: ablation.map((r) => Number(r.non_event_alarm_episodes_per_observed_day)),
                y: ablation.map((r) => Number(r.mean_event_coverage) * 100),
                text: ablation.map((r) => `${MODEL_META[String(r.model)]?.short ?? r.model} (${r.detected_events}/4)`),
                mode: "text+markers",
                textposition: "top center",
                marker: {
                  size: ablation.map((r) => 10 + Number(r.detected_events) * 4),
                  color: ablation.map((r) => MODEL_META[String(r.model)]?.color ?? "#64748B"),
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
