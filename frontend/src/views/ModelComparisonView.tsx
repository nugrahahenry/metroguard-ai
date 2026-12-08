import { useExperience } from "../experience";
import { eventDisplayName, modelDisplayById, tr } from "../display";
import { useEffect, useState } from "react";
import { BarChart3, BookmarkCheck, FlaskConical, GitCompare, Layers, Sparkles, Table2 } from "lucide-react";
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

function componentLabel(comp: string, locale: "en" | "id"): string {
  const key = comp.toLowerCase();
  if (key.includes("resid") || key.includes("r2")) return tr(locale, "Recovery Residual (R2)", "Residu Pemulihan (R2)");
  if (key.includes("if")) return "Isolation Forest";
  if (key.includes("lof")) return "Local Outlier Factor";
  return comp;
}

export function ModelComparisonView({
  tab: controlledTab,
  onTabChange,
  selectedModel: controlledSelectedModel,
  onSelectModel,
}: ModelComparisonViewProps = {}) {
  const { role, locale } = useExperience();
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

  if (!data) {
    return (
      <div className="card loading-skeleton-card" role="status">
        <div className="skeleton-line skeleton-title" />
        <div className="skeleton-line" />
        <div className="skeleton-line skeleton-short" />
      </div>
    );
  }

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
        description={tr(locale, "Compare previously reviewed benchmarks, exploratory historical evaluations, and pre-event development diagnostics cleanly across separate validation scopes.", "Bandingkan performa model antar cakupan evaluasi secara terpisah agar mudah dibaca dan bebas klaim berlebihan.")}
        context={tr(locale, "Scope-separated evidence · no final model claim", "Bukti dipisahkan per cakupan · bukan klaim model final")}
      />

      <div
        className="card"
        style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", justifyContent: "space-between" }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <button
            data-testid="comparison-tab-retro16"
            className={`btn ${tab === "retro16" ? "btn-primary" : ""}`}
            onClick={() => setTab("retro16")}
          >
            <Sparkles size={14} />
            {tr(locale, "Exploratory historical evaluation", "Evaluasi historis eksploratif")}
          </button>
          <button
            data-testid="comparison-tab-frozen14"
            className={`btn ${tab === "frozen14" ? "btn-primary" : ""}`}
            onClick={() => setTab("frozen14")}
          >
            <BookmarkCheck size={14} />
            {tr(locale, "Previously reviewed benchmark", "Benchmark yang telah ditinjau")}
          </button>
          <button
            data-testid="comparison-tab-dev16"
            className={`btn ${tab === "dev16" ? "btn-primary" : ""}`}
            onClick={() => setTab("dev16")}
          >
            <FlaskConical size={14} />
            {tr(locale, "Development diagnostics (Fold A & Fold B)", "Diagnostik pengembangan (Fold A & B)")}
          </button>
        </div>
        <span style={{ fontSize: 11.5, color: "var(--ui-muted)" }}>
          {tr(locale, "Each tab uses its own evaluation cohort and cannot be combined directly.", "Setiap tab menggunakan protokol pengujian berbeda sehingga tidak digabung langsung.")}
        </span>
      </div>

      {/* Tab 1: Previously Reviewed Benchmark (E00-E06) */}
      {tab === "frozen14" && (
        <>
          <div className="grid-2">
            <div className="card">
              <div className="card-title">
                <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                  <BarChart3 size={15} color="var(--ui-cyan)" />
                  {tr(locale, "Event Coverage vs Non-Event Alarm Burden", "Cakupan Deteksi vs Frekuensi Alarm Non-Kejadian")}
                </span>
                <select className="ctrl-select" data-testid="comparison-frozen-selected-model" aria-label={tr(locale, "Selected model label", "Label model terpilih")} value={frozenSelectedModel} onChange={(event) => setSelectedModel(event.target.value)}>
                  {frozenAblation.map((row) => {
                    const mId = String(row.model);
                    return <option key={mId} value={mId}>{modelDisplayById(mId, role, locale)}</option>;
                  })}
                </select>
              </div>
              <PlotlyChart
                height={300}
                data={[
                  {
                    x: frozenAblation.map((r) => Number(r.non_event_alarm_episodes_per_observed_day ?? 0)),
                    y: frozenAblation.map((r) => Number(r.mean_event_coverage ?? 0) * 100),
                    text: frozenAblation.map((r) => String(r.model) === frozenSelectedModel ? `${FALLBACK_MODEL_META[String(r.model)]?.short ?? String(r.model).split("_")[0]} (${r.detected_events}/4)` : ""),
                    customdata: frozenAblation.map((r) => modelDisplayById(String(r.model), role, locale)),
                    hovertemplate: `%{customdata}<br>${tr(locale, "Coverage", "Cakupan")} %{y:.2f}%<br>${tr(locale, "Non-event burden", "Beban non-kejadian")} %{x:.4f}/${tr(locale, "day", "hari")}<extra></extra>`,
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
                  xaxis: { title: tr(locale, "Non-event episodes / observed day", "Episode non-kejadian / hari observasi") },
                  yaxis: { title: tr(locale, "Mean event coverage (%)", "Rata-rata cakupan kejadian (%)") },
                }}
              />
            </div>

            <div className="card">
              <div className="card-title">
                <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                  <Layers size={15} color="var(--ui-accent-text)" />
                  {tr(locale, "Detection Coverage by Documented Event", "Cakupan Deteksi per Kejadian Terdokumentasi")}
                </span>
              </div>
              <PlotlyChart
                height={300}
                data={["event_1", "event_2", "event_3", "event_4"].map((evId, idx) => ({
                  x: frozenAblation.map((r) => role === "researcher" ? String(r.model) : String(r.model).split("_")[0]),
                  y: frozenAblation.map((r) => {
                    const row = frozenEvents.find((e) => e.model === r.model && e.event_id === evId);
                    return Number(row?.event_coverage ?? 0) * 100;
                  }),
                  name: eventDisplayName(evId, locale),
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
                layout={{ barmode: "group", yaxis: { title: tr(locale, "Event coverage (%)", "Cakupan kejadian (%)") } }}
              />
            </div>
          </div>

          <div className="card" style={{ overflowX: "auto" }}>
            <div className="card-title">
              <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                <Table2 size={15} color="var(--ui-cyan)" />
                {tr(locale, "Previously Reviewed Benchmark Summary (158,852 Windows)", "Ringkasan Benchmark Historis Terdahulu (158.852 Window)")}
              </span>
            </div>
            <table className="data-table">
              <thead>
                <tr>
                  <th>{tr(locale, "Model", "Model")}</th>
                  <th>{tr(locale, "Threshold Rule", "Aturan Ambang")}</th>
                  <th>{tr(locale, "Detected", "Terdeteksi")}</th>
                  <th>{tr(locale, "Macro Cov (%)", "Cakupan Makro (%)")}</th>
                  <th>{tr(locale, "Median Delay (m)", "Median Jeda (mnt)")}</th>
                  <th>{tr(locale, "Non-Event Episodes", "Episode Non-Kejadian")}</th>
                  <th>{tr(locale, "Ep / Observed Day", "Episode / Hari")}</th>
                  <th>{tr(locale, "Alarm Minutes", "Menit Alarm")}</th>
                </tr>
              </thead>
              <tbody>
                {frozenAblation.map((r) => {
                  const mId = String(r.model);
                  return (
                    <tr key={mId} aria-selected={mId === frozenSelectedModel} style={mId === frozenSelectedModel ? { background: "var(--ui-inset)" } : undefined}>
                      <td style={{ fontWeight: 600, color: "var(--ui-text)" }}>
                        {modelDisplayById(mId, role, locale)}
                      </td>
                      <td className="font-mono-num" style={{ fontSize: 11 }}>
                        {mId === "E00_rule"
                          ? tr(locale, "Fixed rule (<7 bar / LPS)", "Aturan tetap (<7 bar / LPS)")
                          : tr(locale, "Shared P99.5 threshold", "Ambang bersama P99.5")}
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

      {/* Tab 2: Exploratory Historical Evaluation */}
      {tab === "retro16" && (
        <>
          <div className="grid-2">
            <div className="card">
              <div className="card-title">
                <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                  <BarChart3 size={15} color="var(--ui-cyan)" />
                  {tr(locale, "Detection Coverage vs Alarm Burden (Global P99.5)", "Cakupan Deteksi vs Beban Alarm (P99.5 Global)")}
                </span>
                <select className="ctrl-select" data-testid="comparison-retro-selected-model" aria-label={tr(locale, "Selected model label", "Label model terpilih")} value={retroSelectedModel} onChange={(event) => setSelectedModel(event.target.value)}>
                  {retroComp.map((row) => {
                    const mId = String(row.model);
                    return <option key={mId} value={mId}>{modelDisplayById(mId, role, locale)}</option>;
                  })}
                </select>
              </div>
              <PlotlyChart
                height={300}
                data={[
                  {
                    x: retroComp.map((r) => Number(r.non_event_alarm_episodes_per_observed_day ?? 0)),
                    y: retroComp.map((r) => Number(r.macro_event_coverage_eligible ?? 0) * 100),
                    text: retroComp.map((r) => {
                      const mId = String(r.model);
                      if (mId !== retroSelectedModel) return "";
                      const shortTag = mId.endsWith("_k3") ? `${mId.split("_")[0]}+k3` : mId.split("_")[0];
                      return `${shortTag} (${r.detected_events}/4)`;
                    }),
                    customdata: retroComp.map((r) => modelDisplayById(String(r.model), role, locale)),
                    hovertemplate: `%{customdata}<br>${tr(locale, "Macro coverage", "Cakupan makro")} %{y:.2f}%<br>${tr(locale, "Non-event burden", "Beban non-kejadian")} %{x:.4f}/${tr(locale, "day", "hari")}<extra></extra>`,
                    mode: "text+markers",
                    textposition: "top right",
                    type: "scatter",
                    marker: {
                      size: retroComp.map((r) => String(r.model) === retroSelectedModel ? 17 : 10 + Number(r.detected_events ?? 0) * 3),
                      color: retroComp.map((r) => FALLBACK_MODEL_META[String(r.model)]?.color ?? "#00A9D6"),
                      line: { color: "#FFFFFF", width: 1 },
                    },
                  },
                ]}
                layout={{
                  xaxis: { title: tr(locale, "Non-event episodes / observed day", "Episode non-kejadian / hari observasi"), range: [-0.3, 10.2] },
                  yaxis: { title: tr(locale, "Macro coverage (%)", "Cakupan makro (%)") },
                }}
              />
            </div>

            <div className="card">
              <div className="card-title">
                <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                  <Layers size={15} color="var(--ui-accent-text)" />
                  {tr(locale, "Hybrid Model Component Share (M06)", "Kontribusi Komponen Model Hybrid (M06)")}
                </span>
              </div>
              <PlotlyChart
                height={300}
                data={[
                  {
                    x: retroContrib.map((r) => componentLabel(String(r.component), locale)),
                    y: retroContrib.map((r) => Number(r.variance_contribution_share ?? 0) * 100),
                    text: retroContrib.map((r) => formatPct(r.variance_contribution_share as number | null, 1)),
                    textposition: "outside",
                    type: "bar",
                    marker: { color: [TOKENS.algorithm.E01, TOKENS.algorithm.E02, TOKENS.algorithm.E03] },
                  },
                ]}
                layout={{ yaxis: { title: tr(locale, "Variance Contribution (%)", "Kontribusi Varians (%)"), range: [0, 105] } }}
              />
            </div>
          </div>

          <div className="card" style={{ overflowX: "auto" }}>
            <div className="card-title">
              <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                <Table2 size={15} color="var(--ui-cyan)" />
                {tr(locale, "Exploratory Historical Models Summary (Global P99.5 · Native Support)", "Ringkasan Model Evaluasi Historis Eksploratif (P99.5 Global · Dukungan Native)")}
              </span>
            </div>
            <table className="data-table">
              <thead>
                <tr>
                  <th>{tr(locale, "Model", "Model")}</th>
                  <th>{tr(locale, "Detected", "Terdeteksi")}</th>
                  <th>{tr(locale, "Macro Cov (Eligible)", "Cakupan Makro (Eligible)")}</th>
                  <th>{tr(locale, "Micro Cov (Eligible)", "Cakupan Mikro (Eligible)")}</th>
                  <th>{tr(locale, "Median Delay (m)", "Median Jeda (mnt)")}</th>
                  <th>{tr(locale, "Non-Event Ep / Day", "Episode Non-Kejadian / Hari")}</th>
                  <th>{tr(locale, "Unknown Windows", "Window Unknown")}</th>
                </tr>
              </thead>
              <tbody>
                {retroComp.map((r) => {
                  const mId = String(r.model);
                  return (
                    <tr key={mId} aria-selected={mId === retroSelectedModel} style={mId === retroSelectedModel ? { background: "var(--ui-inset)" } : undefined}>
                      <td
                        style={{
                          fontWeight: 600,
                          color:
                            mId === "M01_R2_residual_k3"
                              ? TOKENS.brand.telemetry_cyan
                              : FALLBACK_MODEL_META[mId]?.color,
                        }}
                      >
                        {modelDisplayById(mId, role, locale)}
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
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Tab 3: Development Diagnostics */}
      {tab === "dev16" && (
        <>
          <div className="card">
            <div className="card-title">
              <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                <Layers size={15} color="var(--ui-accent-text)" />
                {tr(locale, "Hybrid Component Share on Pre-Event Folds (Fold A & Fold B)", "Kontribusi Komponen Hybrid pada Fold Pengembangan (Fold A & B)")}
              </span>
            </div>
            <PlotlyChart
              height={270}
              data={["fold_a_val", "fold_b_val"].map((sp, idx) => {
                const sub = devContrib.filter((r) => r.split === sp);
                return {
                  x: sub.map((r) => componentLabel(String(r.component), locale)),
                  y: sub.map((r) => Number(r.variance_contribution_share ?? 0) * 100),
                  name: sp === "fold_a_val" ? tr(locale, "Fold A Validation", "Validasi Fold A") : tr(locale, "Fold B Validation", "Validasi Fold B"),
                  type: "bar",
                  marker: { color: idx === 0 ? TOKENS.brand.telemetry_cyan : TOKENS.brand.metro_yellow },
                };
              })}
              layout={{ barmode: "group", yaxis: { title: tr(locale, "Variance Contribution (%)", "Kontribusi Varians (%)"), range: [0, 105] } }}
            />
          </div>

          <div className="card" style={{ overflowX: "auto" }}>
            <div className="card-title">
              <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                <Table2 size={15} color="var(--ui-cyan)" />
                {tr(locale, "Pre-Event Development Diagnostics (Before 2020-04-18 · Non-Failure Baseline)", "Diagnostik Pengembangan Pra-Kejadian (Sebelum 2020-04-18 · Non-Failure)")}
              </span>
            </div>
            <table className="data-table">
              <thead>
                <tr>
                  <th>{tr(locale, "Fold", "Fold")}</th>
                  <th>{tr(locale, "Model", "Model")}</th>
                  <th>{tr(locale, "Threshold Mode", "Mode Ambang")}</th>
                  <th>{tr(locale, "Dev Alarms / Day", "Alarm Dev / Hari")}</th>
                  <th>{tr(locale, "Alarm Minutes", "Menit Alarm")}</th>
                  <th>{tr(locale, "Max Daily Share", "Porsi Harian Maks")}</th>
                  <th>{tr(locale, "Unknown", "Unknown")}</th>
                </tr>
              </thead>
              <tbody>
                {devComp.map((r, idx) => (
                  <tr key={idx}>
                    <td className="font-mono-num">{String(r.fold).replace("_", " ").toUpperCase()}</td>
                    <td style={{ fontWeight: 600 }}>{modelDisplayById(String(r.model), role, locale)}</td>
                    <td>{String(r.threshold_mode) === "global" ? tr(locale, "Global", "Global") : String(r.threshold_mode)}</td>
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
