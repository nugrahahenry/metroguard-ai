import { AlertTriangle, CheckCircle2, Database, HelpCircle, ShieldAlert, TrainFront } from "lucide-react";
import { EventSummary, ModelSpec, OverviewResponse, ReplaySliceResponse } from "../types";
import { ApuComponentId, FALLBACK_MODEL_META, TOKENS, ViewDetailMode } from "../tokens";
import { AssetInspector3D } from "../components/AssetInspector3D";
import { AIDecisionInspector } from "../components/AIDecisionInspector";
import { PlotlyChart } from "../components/PlotlyChart";
import { formatNum, formatPct } from "../utils";
import { useExperience } from "../experience";
import { modelLabel, scopeLabel, tr, finiteNumber } from "../display";
import { RoleDecisionSummary } from "../components/RoleDecisionSummary";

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
  onJumpToFirstAlarm: (cursorIdx: number) => void;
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
  onJumpToFirstAlarm,
}: OverviewViewProps) {
  const { role, locale, roleCopy, terms } = useExperience();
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
  const unknownWin = m16 ? String(m16.unknown_windows ?? "—") : "—";

  // Chart series matching active model's scope
  const chartRows = (activeSpec?.scope === "retrospective_exploratory" ? retro16 : ablation).filter(
    (row) => finiteNumber(row.non_event_alarm_episodes_per_observed_day) !== null &&
      finiteNumber(row.macro_event_coverage_eligible ?? row.mean_event_coverage) !== null
  );

  return (
    <div className="overview-page">
      <section className="overview-intro">
        <div>
          <div className="eyebrow"><TrainFront size={13} /> {locale === "id" ? "PEMANTAUAN ASET / APU" : "ASSET MONITORING / APU"}</div>
          <h1 className="overview-title">
            {role === "supervisor"
              ? locale === "id" ? "Kondisi kereta dalam satu pandangan" : "Train condition at a glance"
              : role === "engineer"
              ? locale === "id" ? "Bukti kondisi aset saat ini" : "Current asset condition evidence"
              : locale === "id" ? "Bukti replay untuk analisis" : "Replay evidence for analysis"}
          </h1>
          <p className="overview-lede">
            {roleCopy.description} {locale === "id" ? "Semua mode membaca snapshot replay yang sama." : "Every mode reads the same confirmed replay snapshot."}
          </p>
        </div>
        <div className="overview-intro-meta">
          <span className="meta-label">{locale === "id" ? "PERAN AKTIF" : "ACTIVE ROLE"}</span>
          <strong>{roleCopy.label}</strong>
          <span className="meta-label model-meta-label">{locale === "id" ? "MODEL AKTIF" : "ACTIVE MODEL"}</span>
          <strong>{modelLabel(activeSpec, role, locale)}</strong>
          <span>{scopeLabel(activeSpec, locale)}</span>
        </div>
      </section>

      <RoleDecisionSummary replay={replay} syncing={syncing || !replay} />

      <div className="notice-box provenance-notice">
        <div className="notice-heading"><ShieldAlert size={14} /> {tr(locale, "Evaluation context", "Konteks evaluasi")}</div>
        <div>
          <strong>{scopeLabel(activeSpec, locale)}</strong>
          <span className="notice-footnote"> {tr(locale, "Historical evaluation, not live monitoring. Non-event alarms are not verified false positives. No active alarm does not guarantee asset health.", "Evaluasi historis, bukan pemantauan langsung. Alarm di luar laporan bukan false positive terverifikasi. Tidak ada alarm bukan jaminan aset sehat.")}</span>
          {role === "researcher" && <p>{activeSpec?.summary_description ?? provenance.benchmark_note}</p>}
        </div>
      </div>

      <div className="overview-hero-grid">
        <div className="overview-asset-column">
          <div className="section-heading">
            <div>
              <div className="eyebrow">01 / ASSET VIEW</div>
              <h2>{locale === "id" ? "Inspeksi Air Production Unit" : "Air Production Unit inspection"}</h2>
            </div>
            <span className="section-caption">Replay-synchronized visual context</span>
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
              <div className="eyebrow">02 / DECISION</div>
              <h2>{role === "supervisor" ? locale === "id" ? "Apa yang perlu diperiksa" : "What needs attention" : locale === "id" ? "Apa yang dilihat AI sekarang" : "What the AI sees now"}</h2>
            </div>
            <span className="section-caption">Same confirmed replay snapshot</span>
          </div>
          <AIDecisionInspector
            context={replay?.decision_context}
            modelSpec={replay?.model_spec ?? activeSpec}
            viewMode={viewMode}
            continuityId={replay?.current.continuity_id}
            syncing={syncing || !replay}
          />
        </div>
      </div>

      {role === "researcher" && <section className="overview-metrics-section" data-testid="overview-research-metrics">
        <div className="section-heading compact-heading">
          <div>
            <div className="eyebrow">03 / RESEARCH CONTEXT</div>
            <h2>{role === "researcher" ? terms.researchEvidence : locale === "id" ? "Bukti di balik tampilan ini" : "Evidence behind the current view"}</h2>
          </div>
          <span className="section-caption">Aggregate benchmark metrics · not live telemetry</span>
        </div>
        <div className="grid-4 overview-kpi-grid">
        <div className="card metric-card metric-card-cyan">
          <div className="kpi-label">Usable 60 s Windows</div>
          <div className="kpi-value">{provenance.window_audit.usable_windows.toLocaleString()}</div>
          <div className="kpi-sub">
            Review: {provenance.split.review.rows.toLocaleString()} · Dev:{" "}
            {(provenance.split.train.rows + provenance.split.calibration.rows).toLocaleString()}
          </div>
        </div>

        <div className="card metric-card metric-card-steel">
          <div className="kpi-label">Dataset Continuity</div>
          <div className="kpi-value">{provenance.raw_gaps_over_limit} Gaps</div>
          <div className="kpi-sub">
            Median {provenance.median_gap_seconds}s · {provenance.gaps_over_hour} gaps &gt; 1h
          </div>
        </div>

        <div className="card metric-card metric-card-yellow">
          <div className="kpi-label">
            {viewMode === "simple" ? "Events Detected" : `${activeSpec?.short_label ?? activeModel} Recall & Delay`}
          </div>
          <div className="kpi-value" style={{ color: "var(--ui-accent-text)" }}>
            {detectedCount} Events
          </div>
          <div className="kpi-sub">
            Macro cov: {macroCov} · Median delay: {medianDelay} min
          </div>
        </div>

        <div className="card metric-card metric-card-green">
          <div className="kpi-label">Non-Event Alarm Burden</div>
          <div className="kpi-value" style={{ color: "var(--ui-status-normal)" }}>
            {epPerDay} / day
          </div>
          <div className="kpi-sub">
            {totalEp} episodes · Unknown windows: {unknownWin}
          </div>
        </div>
        </div>
      </section>}

      {/* Event Quick Jump + Scope-Matched Benchmark Scatter */}
      <section className={`overview-support-grid ${role === "researcher" ? "grid-2" : "role-single-column"}`}>
        <div className="card support-card">
          <div className="card-title">
            <span>{tr(locale, "Reported events", "Kejadian yang dilaporkan")} ({modelLabel(activeSpec, role, locale)})</span>
            <Database size={15} color={"var(--ui-cyan)"} />
          </div>
          <p className="sensor-method-note">{tr(locale, "Static reported-event reference, not a prediction at the replay cursor.", "Referensi kejadian yang dilaporkan, bukan prediksi pada waktu replay saat ini.")}</p>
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
                  activeSpec?.scope === "retrospective_exploratory"
                    ? ev.per_model_phase1_6.find((m) => m.model === activeModel)
                    : ev.per_model.find((m) => m.model === activeModel);
                const detected = row?.detected;
                const delay = row?.detection_delay_minutes as number | null | undefined;
                const firstAlarmIdx = row?.first_alarm_idx as number | null | undefined;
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
                          {tr(locale, "Replay (-10m)", "Putar ulang (-10m)")}
                        </button>
                        {detected === true && typeof firstAlarmIdx === "number" && Number.isInteger(firstAlarmIdx) && firstAlarmIdx >= 0 ? (
                          <button
                            className="btn btn-primary"
                            data-testid={`jump-first-alarm-${ev.id}`}
                            onClick={() => onJumpToFirstAlarm(firstAlarmIdx)}
                            title={`Jump to verified first alarm at ${String(row?.first_alarm ?? "")}`}
                          >
                            {tr(locale, "First Alarm", "Alarm pertama")} (+{formatNum(delay, 0)}m)
                          </button>
                        ) : detected === false ? (
                          <span
                            data-testid={`missed-no-first-alarm-${ev.id}`}
                            style={{ fontSize: 11, color: "var(--ui-muted)", alignSelf: "center" }}
                            title="This model did not detect this event; no verified first-alarm timestamp exists."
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
            <span>
              {activeSpec?.scope === "retrospective_exploratory"
                ? "Phase 1.6 Retrospective Coverage vs Burden (Global P99.5)"
                : "Frozen Phase 1.4 Coverage vs Alarm Burden (E00–E06)"}
            </span>
            <ShieldAlert size={15} color={"var(--ui-accent-text)"} />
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
        </div>}
      </section>
    </div>
  );
}
