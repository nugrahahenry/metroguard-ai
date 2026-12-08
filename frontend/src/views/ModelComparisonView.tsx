import { useExperience } from "../experience";
import { tr } from "../display";
import { useEffect, useState } from "react";
import { GitCompare } from "lucide-react";
import { api } from "../api";
import { PlotlyChart } from "../components/PlotlyChart";
import { FALLBACK_MODEL_META, TOKENS } from "../tokens";
import { formatNum, formatPct } from "../utils";
import { ViewHeader } from "../components/ViewHeader";

interface ModelComparisonViewProps {
  tab?: "frozen14" | "retro16" | "dev16";
  onTabChange?: (nextTab: "frozen14" | "retro16" | "dev16") => void;
  selectedModel?: string;
  onSelectModel?: (modelId: string) => void;
}

export function ModelComparisonView({
  tab: controlledTab,
  onTabChange,
  selectedModel: controlledSelectedModel,
  onSelectModel,
}: ModelComparisonViewProps = {}) {
  const { locale } = useExperience();
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [localTab, setLocalTab] = useState<"frozen14" | "retro16" | "dev16">("retro16");
  const [localSelectedModel, setLocalSelectedModel] = useState("M01_R2_residual_k3");
  const tab = controlledTab ?? localTab;
  const setTab = onTabChange ?? setLocalTab;
  const selectedModel = controlledSelectedModel ?? localSelectedModel;
  const setSelectedModel = onSelectModel ?? setLocalSelectedModel;

  useEffect(() => {
    api.modelsComparison().then(setData);
  }, []);

  if (!data) return <div className="card">{tr(locale, "Loading benchmark and model comparison...", "Memuat benchmark dan perbandingan model...")}</div>;

  const p14 = (data.phase1_4_frozen as Record<string, unknown>) ?? {};
  const p16Retro = (data.phase1_6_retrospective_exploratory as Record<string, unknown>) ?? {};
  const p16Dev = (data.phase1_6_development_only as Record<string, unknown>) ?? {};

  const frozenAblation = (p14.ablation as Array<Record<string, unknown>>) ?? [];
  const frozenEvents = (p14.event_results as Array<Record<string, unknown>>) ?? [];

  const retroCompAll = (p16Retro.comparison as Array<Record<string, unknown>>) ?? [];
  const retroComp = retroCompAll.filter((r) => r.support_scope === "native" && r.threshold_mode === "global");
  const retroContrib = (
    (p16Retro.effective_contribution as Array<Record<string, unknown>>) ?? []
  ).filter((r) => r.split === "retro_review");

  const devComp = (
    (p16Dev.comparison as Array<Record<string, unknown>>) ?? []
  ).filter((r) => r.support_scope === "native");
  const devContrib = (
    (p16Dev.effective_contribution as Array<Record<string, unknown>>) ?? []
  ).filter((r) => String(r.split).endsWith("_val"));
  const frozenSelectedModel = frozenAblation.some((row) => String(row.model) === selectedModel)
    ? selectedModel
    : String(frozenAblation[0]?.model ?? "");
  const retroSelectedModel = retroComp.some((row) => String(row.model) === selectedModel)
    ? selectedModel
    : String(retroComp[0]?.model ?? "");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <ViewHeader
        icon={GitCompare}
        eyebrow={tr(locale, "RESEARCH COMPARISON", "PERBANDINGAN MODEL")}
        title={tr(locale, "Model comparison", "Perbandingan model")}
        description={tr(locale, "Compare frozen benchmark evidence, retrospective exploratory results, and development-only diagnostics while keeping provenance scopes separate.", "Bandingkan hasil benchmark, evaluasi historis eksploratif, dan diagnostik pengembangan secara terpisah.")}
        context={tr(locale, "Scope-separated evidence · no final model claim", "Bukti dipisahkan per cakupan · bukan klaim model final")}
      />
      <div
        className="card"
        style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", justifyContent: "space-between" }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <button
            data-testid="comparison-tab-retro16"
            className={`btn ${tab === "retro16" ? "btn-primary" : ""}`}
            onClick={() => setTab("retro16")}
          >
            {tr(locale, "Exploratory historical evaluation", "Evaluasi historis eksploratif")}
          </button>
          <button
            data-testid="comparison-tab-frozen14"
            className={`btn ${tab === "frozen14" ? "btn-primary" : ""}`}
            onClick={() => setTab("frozen14")}
          >
            {tr(locale, "Previously reviewed benchmark", "Benchmark yang telah ditinjau")}
          </button>
          <button
            data-testid="comparison-tab-dev16"
            className={`btn ${tab === "dev16" ? "btn-primary" : ""}`}
            onClick={() => setTab("dev16")}
          >
            {tr(locale, "Development diagnostics (Fold A & Fold B)", "Diagnostik pengembangan (Fold A & Fold B)")}
          </button>
        </div>
        <span style={{ fontSize: 11, color: "var(--ui-muted)" }}>
          {tr(locale, "Strictly separated provenance scopes: Retrospective Exploratory vs Frozen Benchmark vs Development-Only.", "Cakupan pembuktian dipisahkan ketat: Evaluasi Historis Eksploratif vs Benchmark Beku vs Diagnostik Pengembangan.")}
        </span>
      </div>

      {/* Tab 1: Phase 1.4 Frozen Benchmark ONLY (no Phase 1.6 variance chart here!) */}
      {tab === "frozen14" && (
        <>
          <div className="grid-2">
            <div className="card">
              <div className="card-title">
                <span>Frozen E00–E06 Coverage vs Non-Event Alarm Burden</span>
                <select className="ctrl-select" data-testid="comparison-frozen-selected-model" aria-label={tr(locale, "Selected model label", "Label model terpilih")} value={frozenSelectedModel} onChange={(event) => setSelectedModel(event.target.value)}>
                  {frozenAblation.map((row) => <option key={String(row.model)} value={String(row.model)}>{String(row.model)}</option>)}
                </select>
              </div>
              <PlotlyChart
                height={300}
                data={[
                  {
                    x: frozenAblation.map((r) => Number(r.non_event_alarm_episodes_per_observed_day ?? 0)),
                    y: frozenAblation.map((r) => Number(r.mean_event_coverage ?? 0) * 100),
                    text: frozenAblation.map((r) => String(r.model) === frozenSelectedModel ? `${r.model} (${r.detected_events}/4)` : ""),
                    customdata: frozenAblation.map((r) => String(r.model)),
                    hovertemplate: "%{customdata}<br>Coverage %{y:.2f}%<br>Burden %{x:.4f}/day<extra></extra>",
          mode: "text+markers",
                    textposition: "top center",
                    type: "scatter",
                    marker: {
                      size: frozenAblation.map((r) => String(r.model) === frozenSelectedModel ? 17 : 11 + Number(r.detected_events ?? 0) * 3),
                      color: frozenAblation.map((r) => FALLBACK_MODEL_META[String(r.model)]?.color ?? "#64748B"),
                      line: { color: "#FFFFFF", width: 1 },
                    },
                  },
                ]}
                layout={{
                  xaxis: { title: "Non-event episodes / observed day" },
                  yaxis: { title: "Mean event coverage (%)" },
                }}
              />
            </div>

            <div className="card">
              <div className="card-title">
                <span>Frozen E00–E06 Event Detection Recall &amp; Coverage by Event</span>
              </div>
              <PlotlyChart
                height={300}
                data={["event_1", "event_2", "event_3", "event_4"].map((evId, idx) => ({
                  x: frozenAblation.map((r) => String(r.model)),
                  y: frozenAblation.map((r) => {
                    const row = frozenEvents.find((e) => e.model === r.model && e.event_id === evId);
                    return Number(row?.event_coverage ?? 0) * 100;
                  }),
                  name: evId,
                  type: "bar",
                  marker: {
                    color: [
                      TOKENS.brand.telemetry_cyan,
                      TOKENS.brand.metro_yellow,
                      TOKENS.status.normal,
                      TOKENS.status.warning,
                    ][idx],
                  },
                }))}
                layout={{ barmode: "group", yaxis: { title: "Event coverage (%)" } }}
              />
            </div>
          </div>

          <div className="card" style={{ overflowX: "auto" }}>
            <div className="card-title">
              <span>Frozen Phase 1.4 Ablation Table (158,852 Review Windows · Previously Inspected)</span>
            </div>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Model</th>
                  <th>Threshold Rule</th>
                  <th>Detected</th>
                  <th>Macro Cov (%)</th>
                  <th>Median Delay (m)</th>
                  <th>Non-Event Episodes</th>
                  <th>Ep / Observed Day</th>
                  <th>Alarm Minutes</th>
                </tr>
              </thead>
              <tbody>
                {frozenAblation.map((r) => {
                  const mId = String(r.model);
                  return (
                    <tr key={mId} aria-selected={mId === frozenSelectedModel} style={mId === frozenSelectedModel ? { background: "var(--ui-inset)" } : undefined}>
                      <td style={{ fontWeight: 600, color: "var(--ui-text)" }}>
                        {mId === "E00_rule" ? "E00_rule (Rule-Based Detection)" : mId}
                      </td>
                      <td className="font-mono-num" style={{ fontSize: 11 }}>
                        {mId === "E00_rule" ? "Fixed Rule (<7 bar / LPS)" : "Shared P99.5"}
                      </td>
                      <td className="font-mono-num">
                        {String(r.detected_events)}/{String(r.observable_events)}
                      </td>
                      <td className="font-mono-num">{formatPct(r.mean_event_coverage as number | null)}</td>
                      <td className="font-mono-num">{formatNum(r.median_detection_delay_minutes as number | null, 1)}</td>
                      <td className="font-mono-num">{String(r.non_event_alarm_episodes)}</td>
                      <td className="font-mono-num">
                        {formatNum(r.non_event_alarm_episodes_per_observed_day as number | null, 4)}
                      </td>
                      <td className="font-mono-num">{formatNum(r.alarm_window_minutes as number | null, 0)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Tab 2: Phase 1.6 Retrospective Exploratory */}
      {tab === "retro16" && (
        <>
          <div className="grid-2">
            <div className="card">
              <div className="card-title">
                <span>Phase 1.6 Retrospective Coverage vs Burden (Global P99.5)</span>
                <select className="ctrl-select" data-testid="comparison-retro-selected-model" aria-label={tr(locale, "Selected model label", "Label model terpilih")} value={retroSelectedModel} onChange={(event) => setSelectedModel(event.target.value)}>
                  {retroComp.map((row) => <option key={String(row.model)} value={String(row.model)}>{String(row.model)}</option>)}
                </select>
              </div>
              <PlotlyChart
                height={300}
                data={[
                  {
                    x: retroComp.map((r) => Number(r.non_event_alarm_episodes_per_observed_day ?? 0)),
                    y: retroComp.map((r) => Number(r.macro_event_coverage_eligible ?? 0) * 100),
                    text: retroComp.map((r) => String(r.model) === retroSelectedModel ? `${String(r.model).replace("_residual", "")} (${r.detected_events}/4)` : ""),
                    customdata: retroComp.map((r) => String(r.model)),
                    hovertemplate: "%{customdata}<br>Macro coverage %{y:.2f}%<br>Burden %{x:.4f}/day<extra></extra>",
          mode: "text+markers",
                    textposition: "top center",
                    type: "scatter",
                    marker: {
                      size: retroComp.map((r) => String(r.model) === retroSelectedModel ? 17 : 10 + Number(r.detected_events ?? 0) * 3),
                      color: retroComp.map((r) => FALLBACK_MODEL_META[String(r.model)]?.color ?? "#00A9D6"),
                      line: { color: "#FFFFFF", width: 1 },
                    },
                  },
                ]}
                layout={{
                  xaxis: { title: "Non-event episodes / observed day" },
                  yaxis: { title: "Macro coverage (%)" },
                }}
              />
            </div>

            <div className="card">
              <div className="card-title">
                <span>Phase 1.6 M06 Effective Variance Contribution (Retro Review)</span>
              </div>
              <PlotlyChart
                height={300}
                data={[
                  {
                    x: retroContrib.map((r) => String(r.component)),
                    y: retroContrib.map((r) => Number(r.variance_contribution_share ?? 0) * 100),
                    text: retroContrib.map((r) => formatPct(r.variance_contribution_share as number | null, 1)),
                    textposition: "outside",
                    type: "bar",
                    marker: { color: [TOKENS.algorithm.E01, TOKENS.algorithm.E02, TOKENS.algorithm.E03] },
                  },
                ]}
                layout={{ yaxis: { title: "Variance Contribution (%)", range: [0, 105] } }}
              />
            </div>
          </div>

          <div className="card" style={{ overflowX: "auto" }}>
            <div className="card-title">
              <span>Phase 1.6 Retrospective Exploratory (Global P99.5 · Native Support · Zero Post-Hoc Tuning)</span>
            </div>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Model</th>
                  <th>Detected</th>
                  <th>Macro Cov (Elig)</th>
                  <th>Micro Cov (Elig)</th>
                  <th>Median Delay (m)</th>
                  <th>Non-Event Ep / Day</th>
                  <th>Unknown Windows</th>
                </tr>
              </thead>
              <tbody>
                {retroComp.map((r) => (
                  <tr key={String(r.model)} aria-selected={String(r.model) === retroSelectedModel} style={String(r.model) === retroSelectedModel ? { background: "var(--ui-inset)" } : undefined}>
                    <td
                      style={{
                        fontWeight: 600,
                        color:
                          r.model === "M01_R2_residual_k3"
                            ? TOKENS.brand.telemetry_cyan
                            : FALLBACK_MODEL_META[String(r.model)]?.color,
                      }}
                    >
                      {String(r.model)}
                    </td>
                    <td className="font-mono-num">{String(r.detected_events)}/4</td>
                    <td className="font-mono-num">{formatPct(r.macro_event_coverage_eligible as number | null)}</td>
                    <td className="font-mono-num">{formatPct(r.micro_event_coverage_eligible as number | null)}</td>
                    <td className="font-mono-num">
                      {formatNum(r.median_detection_delay_minutes as number | null, 1)}
                    </td>
                    <td className="font-mono-num">
                      {formatNum(r.non_event_alarm_episodes_per_observed_day as number | null, 4)}
                    </td>
                    <td className="font-mono-num">{String(r.unknown_windows)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Tab 3: Phase 1.6 Development-Only */}
      {tab === "dev16" && (
        <>
          <div className="card">
            <div className="card-title">
              <span>Phase 1.6 M06 Effective Variance Contribution (Fold A &amp; Fold B Validation)</span>
            </div>
            <PlotlyChart
              height={270}
              data={["fold_a_val", "fold_b_val"].map((sp, idx) => {
                const sub = devContrib.filter((r) => r.split === sp);
                return {
                  x: sub.map((r) => String(r.component)),
                  y: sub.map((r) => Number(r.variance_contribution_share ?? 0) * 100),
                  name: sp.replace("_", " ").toUpperCase(),
                  type: "bar",
                  marker: { color: idx === 0 ? TOKENS.brand.telemetry_cyan : TOKENS.brand.metro_yellow },
                };
              })}
              layout={{ barmode: "group", yaxis: { title: "Variance Contribution (%)", range: [0, 105] } }}
            />
          </div>

          <div className="card" style={{ overflowX: "auto" }}>
            <div className="card-title">
              <span>Phase 1.6 Development-Only Fold A &amp; Fold B (Pre-2020-04-18 · Alarms != Verified FP)</span>
            </div>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Fold</th>
                  <th>Model</th>
                  <th>Threshold Mode</th>
                  <th>Dev Alarm Ep / Day</th>
                  <th>Alarm Min</th>
                  <th>Max Daily Share</th>
                  <th>Unknown</th>
                </tr>
              </thead>
              <tbody>
                {devComp.map((r, idx) => (
                  <tr key={idx}>
                    <td className="font-mono-num">{String(r.fold)}</td>
                    <td style={{ fontWeight: 600 }}>{String(r.model)}</td>
                    <td>{String(r.threshold_mode)}</td>
                    <td className="font-mono-num">
                      {formatNum(r.dev_alarm_episodes_per_observed_day as number | null, 4)}
                    </td>
                    <td className="font-mono-num">{formatNum(r.alarm_duration_minutes as number | null, 0)}</td>
                    <td className="font-mono-num">{formatPct(r.max_daily_alarm_share as number | null)}</td>
                    <td className="font-mono-num">{String(r.unknown_windows)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
