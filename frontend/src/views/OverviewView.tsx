import {
  AlertTriangle,
  BarChart3,
  BellRing,
  CalendarClock,
  CheckCircle2,
  Database,
  HelpCircle,
  RotateCcw,
  ShieldAlert,
} from "lucide-react";
import { useState } from "react";
import { EventSummary, ModelSpec, OverviewResponse, ReplaySliceResponse, ReplaySyncState } from "../types";
import { ApuComponentId, FALLBACK_MODEL_META, TOKENS, ViewDetailMode } from "../tokens";
import { AssetInspector3D } from "../components/AssetInspector3D";
import { AIDecisionInspector } from "../components/AIDecisionInspector";
import { PlotlyChart } from "../components/PlotlyChart";
import { formatNum, formatPct } from "../utils";
import { useExperience } from "../experience";
import { displayNumber, eventDisplayName, modelLabel, scopeLabel, tr, finiteNumber } from "../display";
import { RoleDecisionSummary } from "../components/RoleDecisionSummary";

interface OverviewViewProps {
  overview: OverviewResponse;
  events: EventSummary[];
  replay?: ReplaySliceResponse;
  syncing?: boolean;
  syncState?: ReplaySyncState;
  activeModel: string;
  activeSpec?: ModelSpec;
  viewMode: ViewDetailMode;
  selectedComponent: ApuComponentId;
  onSelectComponent: (id: ApuComponentId) => void;
  onJumpToEvent: (eventId: string) => void;
  onJumpToFirstAlarm: (cursorIdx: number) => void;
}

export function OverviewView({
  overview,
  events,
  replay,
  syncing = false,
  syncState = "initial",
  activeModel,
  activeSpec,
  viewMode,
  selectedComponent,
  onSelectComponent,
  onJumpToEvent,
  onJumpToFirstAlarm,
}: OverviewViewProps) {
  const { role, locale, terms } = useExperience();
  const { provenance, ablation, phase1_6_retro_comparison: retro16 } = overview;
  const [highlightModel, setHighlightModel] = useState<string | null>(null);

  // Overview current historical evidence always uses the confirmed snapshot identity when available
  const confirmedModel = replay?.model ?? activeModel;
  const confirmedSpec = replay?.model_spec ?? activeSpec;
  const effectiveHighlight = highlightModel ?? confirmedModel;

  // Lookup live metrics for the confirmed model (zero hardcoded fallback numbers!)
  const m16 = retro16.find((r) => r.model === confirmedModel);
  const m14 = ablation.find((r) => r.model === confirmedModel);

  const detectedCount = m16
    ? `${m16.detected_events ?? "—"} / ${m16.observable_events ?? "—"}`
    : m14
    ? `${m14.detected_events ?? "—"} / ${m14.observable_events ?? "—"}`
    : tr(locale, "Unavailable", "Tidak tersedia");
  const macroCov = m16
    ? formatPct(m16.macro_event_coverage_eligible as number | null)
    : m14
    ? formatPct(m14.mean_event_coverage as number | null)
    : tr(locale, "Unavailable", "Tidak tersedia");
  const medianDelay = m16
    ? formatNum(m16.median_detection_delay_minutes as number | null, 1)
    : m14
    ? formatNum(m14.median_detection_delay_minutes as number | null, 1)
    : tr(locale, "Unavailable", "Tidak tersedia");
  const epPerDay = m16
    ? formatNum(m16.non_event_alarm_episodes_per_observed_day as number | null, 4)
    : m14
    ? formatNum(m14.non_event_alarm_episodes_per_observed_day as number | null, 4)
    : tr(locale, "Unavailable", "Tidak tersedia");
  const totalEp = m16
    ? String(m16.non_event_alarm_episodes ?? "—")
    : m14
    ? String(m14.non_event_alarm_episodes ?? "—")
    : tr(locale, "Unavailable", "Tidak tersedia");
  const unknownWin = m16 ? String(m16.unknown_windows ?? "—") : "—";

  // Chart series matching confirmed model's scope
  const chartRows = (confirmedSpec?.scope === "retrospective_exploratory" ? retro16 : ablation).filter(
    (row) => finiteNumber(row.non_event_alarm_episodes_per_observed_day) !== null &&
      finiteNumber(row.macro_event_coverage_eligible ?? row.mean_event_coverage) !== null
  );
  const isModelPending = Boolean(replay && replay.model !== activeModel);

  return (
    <div className="overview-page" data-confirmed-model={confirmedModel} data-sync-state={syncState}>
      <div className="overview-hero-grid">
        <div className="overview-asset-column">
          <div className="section-heading">
            <div>
              <h2>{tr(locale, "Asset Studio", "Studio Aset")}</h2>
            </div>
            <span className="section-caption">
              {syncState === "failed"
                ? tr(locale, "Last confirmed snapshot · request failed", "Snapshot terkonfirmasi terakhir · permintaan gagal")
                : syncing || isModelPending
                ? tr(locale, "Last confirmed snapshot · update pending", "Snapshot terkonfirmasi terakhir · menunggu pembaruan")
                : tr(locale, "Confirmed replay context", "Konteks replay terkonfirmasi")}
            </span>
          </div>
          <AssetInspector3D
            current={replay?.current}
            selectedId={selectedComponent}
            onSelectComponent={onSelectComponent}
            syncing={syncing || !replay}
          />
        </div>

        <div className="overview-decision-column">
          <div className="section-heading">
            <div>
              <h2>{role === "supervisor" ? tr(locale, "What needs attention", "Apa yang perlu diperiksa") : tr(locale, "AI decision evidence", "Bukti keputusan AI")}</h2>
            </div>
            <span className="section-caption">
              {replay ? `${tr(locale, "Confirmed", "Terkonfirmasi")}: ${replay.model} · obs ${replay.cursor_idx}` : tr(locale, "Same confirmed snapshot", "Snapshot terkonfirmasi yang sama")}
            </span>
          </div>
          <AIDecisionInspector
            context={replay?.decision_context}
            modelSpec={confirmedSpec}
            viewMode={viewMode}
            continuityId={replay?.current.continuity_id}
            syncing={syncing || !replay}
          />
        </div>
      </div>

      <RoleDecisionSummary replay={replay} syncing={!replay} pending={syncing && Boolean(replay)} failed={syncState === "failed"} />

      <div className="notice-box provenance-notice" data-testid="overview-evaluation-context">
        <div className="notice-heading"><ShieldAlert size={14} /> {tr(locale, "Evaluation context", "Konteks evaluasi")}</div>
        <div>
          <strong>{scopeLabel(confirmedSpec, locale)}</strong>{" "}
          <span className="font-mono-num" style={{ fontSize: 11, color: "var(--ui-muted)" }}>
            ({modelLabel(confirmedSpec, role, locale)})
          </span>
          {isModelPending && (
            <span className="badge" style={{ marginLeft: 8, color: "var(--ui-cyan)", background: "rgba(0,169,214,0.14)" }}>
              {tr(locale, `Pending model change: ${activeModel}`, `Menunggu pergantian model: ${activeModel}`)}
            </span>
          )}
          <span className="notice-footnote">
            {viewMode === "simple"
              ? tr(locale, " Historical playback mode, not a live sensor feed.", " Pemutaran data historis, bukan pemantauan langsung.")
              : tr(locale, " Historical evaluation, not live monitoring. Non-event alarms are not verified false positives, and no active alarm does not guarantee asset health.", " Evaluasi historis, bukan pemantauan langsung. Alarm di luar laporan bukan false positive terverifikasi, dan tanpa alarm bukan jaminan aset sehat.")}
          </span>
          {role === "researcher" && viewMode === "engineering" && <p>{confirmedSpec?.summary_description ?? provenance.benchmark_note}</p>}
        </div>
      </div>

      {role === "researcher" && <section className="overview-metrics-section" data-testid="overview-research-metrics">
        <div className="section-heading compact-heading">
          <div>
            <h2>{terms.researchEvidence}</h2>
          </div>
          <span className="section-caption">{tr(locale, "Aggregate benchmark metrics · not live telemetry", "Metrik benchmark agregat · bukan telemetri langsung")}</span>
        </div>
        <div className="grid-4 overview-kpi-grid">
        <div className="card metric-card metric-card-cyan">
          <div className="kpi-label">{tr(locale, "Usable 60 s Windows", "Window 60 detik Layak")}</div>
          <div className="kpi-value">{provenance.window_audit.usable_windows.toLocaleString()}</div>
          <div className="kpi-sub">
            {tr(locale, "Review", "Review")}: {provenance.split.review.rows.toLocaleString()} · {tr(locale, "Dev", "Dev")}:{" "}
            {(provenance.split.train.rows + provenance.split.calibration.rows).toLocaleString()}
          </div>
        </div>

        <div className="card metric-card metric-card-steel">
          <div className="kpi-label">{tr(locale, "Dataset Continuity", "Kontinuitas Dataset")}</div>
          <div className="kpi-value">{provenance.raw_gaps_over_limit} {tr(locale, "Gaps", "Gap")}</div>
          <div className="kpi-sub">
            Median {provenance.median_gap_seconds}s · {provenance.gaps_over_hour} {tr(locale, "gaps > 1h", "gap > 1 jam")}
          </div>
        </div>

        <div className="card metric-card metric-card-yellow">
          <div className="kpi-label">
            {viewMode === "simple"
              ? tr(locale, "Events Detected", "Kejadian Terdeteksi")
              : `${confirmedSpec?.short_label ?? confirmedModel} ${tr(locale, "Recall & Delay", "Recall & Jeda")}`}
          </div>
          <div className="kpi-value" style={{ color: "var(--ui-accent-text)" }}>
            {detectedCount} {tr(locale, "Events", "Kejadian")}
          </div>
          <div className="kpi-sub">
            {tr(locale, "Macro cov", "Cakupan makro")}: {macroCov} · {tr(locale, "Median delay", "Median jeda")}: {medianDelay} {tr(locale, "min", "mnt")}
          </div>
        </div>

        <div className="card metric-card metric-card-green">
          <div className="kpi-label">{tr(locale, "Non-Event Alarm Burden", "Beban Alarm Non-Event")}</div>
          <div className="kpi-value" style={{ color: "var(--ui-status-normal)" }}>
            {epPerDay} / {tr(locale, "day", "hari")}
          </div>
          <div className="kpi-sub">
            {totalEp} {tr(locale, "episodes", "episode")} · {tr(locale, "Unknown windows", "Window unknown")}: {unknownWin}
          </div>
        </div>
        </div>
      </section>}

      {/* Event Quick Jump + Scope-Matched Benchmark Scatter */}
      <section className={`overview-support-grid ${role === "researcher" ? "grid-2" : "role-single-column"}`}>
        <div className="card support-card">
          <div className="card-title">
            <span>{tr(locale, "Reported events", "Kejadian yang dilaporkan")} ({modelLabel(confirmedSpec, role, locale)})</span>
            <Database size={15} color={"var(--ui-cyan)"} />
          </div>
          <p className="sensor-method-note">{tr(locale, "Static reported-event reference using confirmed model identity, not a prediction at the replay cursor.", "Referensi kejadian yang dilaporkan menggunakan identitas model terkonfirmasi, bukan prediksi pada waktu replay saat ini.")}</p>
          <table className="data-table">
            <thead>
              <tr>
                <th>{tr(locale, "Event", "Kejadian")}</th>
                <th>{tr(locale, "Interval", "Periode")}</th>
                <th>{tr(locale, "Windows", "Window")}</th>
                <th>{tr(locale, "Detection status", "Status deteksi")}</th>
                <th>{tr(locale, "Action", "Aksi")}</th>
              </tr>
            </thead>
            <tbody>
              {events.map((ev) => {
                const row =
                  confirmedSpec?.scope === "retrospective_exploratory"
                    ? ev.per_model_phase1_6.find((m) => m.model === confirmedModel)
                    : ev.per_model.find((m) => m.model === confirmedModel);
                const detected = row?.detected;
                const delay = row?.detection_delay_minutes as number | null | undefined;
                const firstAlarmIdx = row?.first_alarm_idx as number | null | undefined;
                return (
                  <tr key={ev.id}>
                    <td style={{ fontWeight: 600 }}>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                        <CalendarClock size={13} color="var(--ui-cyan)" />
                        {eventDisplayName(ev.id, locale)}
                      </span>
                    </td>
                    <td className="font-mono-num" style={{ fontSize: 11 }}>
                      {ev.start} → {ev.end}
                    </td>
                    <td className="font-mono-num">{ev.n_windows}</td>
                    <td>
                      {detected === true ? (
                        <span style={{ color: "var(--ui-status-normal)", display: "inline-flex", alignItems: "center", gap: 4 }}>
                          <CheckCircle2 size={13} /> {tr(locale, "Detected", "Terdeteksi")} (+{formatNum(delay, 0)}m)
                        </span>
                      ) : detected === false ? (
                        <span style={{ color: "var(--ui-status-anomaly)", display: "inline-flex", alignItems: "center", gap: 4 }}>
                          <AlertTriangle size={13} /> {tr(locale, "Missed", "Tidak terdeteksi")}
                        </span>
                      ) : (
                        <span style={{ color: "var(--ui-status-unknown)", display: "inline-flex", alignItems: "center", gap: 4 }}>
                          <HelpCircle size={13} /> {tr(locale, "Unavailable", "Tidak tersedia")}
                        </span>
                      )}
                    </td>
                    <td>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                        <button className="btn" onClick={() => onJumpToEvent(ev.id)}>
                          <RotateCcw size={13} />
                          {tr(locale, "Replay (-10m)", "Putar ulang (-10m)")}
                        </button>
                        {detected === true && typeof firstAlarmIdx === "number" && Number.isInteger(firstAlarmIdx) && firstAlarmIdx >= 0 ? (
                          <button
                            className="btn btn-primary"
                            data-testid={`jump-first-alarm-${ev.id}`}
                            onClick={() => onJumpToFirstAlarm(firstAlarmIdx)}
                            title={`Jump to verified first alarm at ${String(row?.first_alarm ?? "")}`}
                          >
                            <BellRing size={13} />
                            {tr(locale, "First Alarm", "Alarm pertama")} (+{formatNum(delay, 0)}m)
                          </button>
                        ) : detected === false ? (
                          <span
                            data-testid={`missed-no-first-alarm-${ev.id}`}
                            style={{ fontSize: 11, color: "var(--ui-muted)", alignSelf: "center" }}
                            title="This model did not detect this event and no verified first-alarm timestamp exists."
                          >
                            {tr(locale, "Missed — No Alarm", "Tidak terdeteksi — tanpa alarm")}
                          </span>
                        ) : <span>{tr(locale, "First alarm unavailable", "Alarm pertama tidak tersedia")}</span>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {role === "researcher" && <div className="card support-card">
          <div className="card-title">
            <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
              <BarChart3 size={15} color="var(--ui-cyan)" />
              {confirmedSpec?.scope === "retrospective_exploratory"
                ? tr(locale, "Exploratory Historical Coverage vs Alarm Burden (Global P99.5)", "Evaluasi Historis Eksploratif: Cakupan vs Beban Alarm (P99.5 Global)")
                : tr(locale, "Reviewed Benchmark Coverage vs Alarm Burden (E00–E06)", "Benchmark Terdahulu: Cakupan vs Beban Alarm (E00–E06)")}
            </span>
            <select
              className="ctrl-select"
              data-testid="overview-research-highlight-select"
              aria-label={tr(locale, "Highlight scatter model label", "Sorot label model scatter")}
              value={effectiveHighlight}
              onChange={(event) => setHighlightModel(event.target.value)}
            >
              {chartRows.map((row) => (
                <option key={String(row.model)} value={String(row.model)}>
                  {String(row.model)}
                </option>
              ))}
            </select>
          </div>
          <PlotlyChart
            height={265}
            data={[
              {
                x: chartRows.map((r) => finiteNumber(r.non_event_alarm_episodes_per_observed_day)),
                y: chartRows.map((r) =>
                  finiteNumber(r.macro_event_coverage_eligible ?? r.mean_event_coverage) === null ? null : Number(r.macro_event_coverage_eligible ?? r.mean_event_coverage) * 100
                ),
                text: chartRows.map((r) => {
                  const id = String(r.model);
                  if (id !== effectiveHighlight) return "";
                  const short = FALLBACK_MODEL_META[id]?.short ?? id;
                  return `${short} (${r.detected_events}/4)`;
                }),
                customdata: chartRows.map((r) => `${String(r.model)} (${r.detected_events}/4)`),
                hovertemplate: "%{customdata}<br>Coverage %{y:.2f}%<br>Burden %{x:.4f}/day<extra></extra>",
                mode: "text+markers",
                textposition: "top center",
                marker: {
                  size: chartRows.map((r) => String(r.model) === effectiveHighlight ? 16 : 9 + Number(r.detected_events ?? 0) * 3),
                  color: chartRows.map((r) => FALLBACK_MODEL_META[String(r.model)]?.color ?? "#64748B"),
                  line: { color: "#FFFFFF", width: 1 },
                },
                type: "scatter",
              },
            ]}
            layout={{
              margin: { t: 28, r: 20, b: 44, l: 54 },
              xaxis: { title: tr(locale, "Non-event episodes / observed day (lower = quieter)", "Episode non-event / hari observasi (lebih rendah = lebih tenang)") },
              yaxis: { title: tr(locale, "Macro coverage (%)", "Cakupan makro (%)") },
            }}
          />
          <p className="sensor-method-note" style={{ marginTop: 6 }}>
            {tr(locale, `Label highlights selected model (${effectiveHighlight}). Hover any point for exact metrics.`, `Label menyorot model terpilih (${effectiveHighlight}). Arahkan kursor ke titik mana saja untuk metrik lengkap.`)}
          </p>
        </div>}
      </section>
    </div>
  );
}
