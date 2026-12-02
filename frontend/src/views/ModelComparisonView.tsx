import { useEffect, useState } from "react";
import { api } from "../api";
import { PlotlyChart } from "../components/PlotlyChart";
import { MODEL_META, TOKENS } from "../tokens";

export function ModelComparisonView() {
  const [data, setData] = useState<Record<string, Record<string, unknown>> | null>(null);
  const [tab, setTab] = useState<"frozen14" | "retro16" | "dev16">("frozen14");

  useEffect(() => {
    api.modelsComparison().then(setData);
  }, []);

  if (!data) return <div className="card">Loading benchmark and Phase 1.6 model comparison...</div>;

  const frozenAblation = (data.phase1_4_frozen?.ablation as Array<Record<string, unknown>>) ?? [];
  const retroComp = (
    (data.phase1_6_retrospective_exploratory?.comparison as Array<Record<string, unknown>>) ?? []
  ).filter((r) => r.support_scope === "native" && r.threshold_mode === "global");
  const devComp = (
    (data.phase1_6_development_only?.comparison as Array<Record<string, unknown>>) ?? []
  ).filter((r) => r.support_scope === "native");
  const contrib = (
    (data.phase1_6_retrospective_exploratory?.effective_contribution as Array<Record<string, unknown>>) ?? []
  ).filter((r) => r.split === "retro_review");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="card" style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", gap: 8 }}>
          <button
            className={`btn ${tab === "frozen14" ? "btn-primary" : ""}`}
            onClick={() => setTab("frozen14")}
          >
            Phase 1.4 Frozen Benchmark (E00–E06)
          </button>
          <button
            className={`btn ${tab === "retro16" ? "btn-primary" : ""}`}
            onClick={() => setTab("retro16")}
          >
            Phase 1.6 Retrospective Exploratory (M00–M07 + Controls)
          </button>
          <button
            className={`btn ${tab === "dev16" ? "btn-primary" : ""}`}
            onClick={() => setTab("dev16")}
          >
            Phase 1.6 Development-Only (Fold A & Fold B)
          </button>
        </div>
        <span style={{ fontSize: 11, color: "#9FB3C8" }}>
          Frozen Phase 1.4 &amp; Phase 1.6 results are strictly separated by provenance scope.
        </span>
      </div>

      {tab === "frozen14" && (
        <>
          <div className="grid-2">
            <div className="card">
              <div className="card-title">
                <span>E00–E06 Coverage vs Non-Event Alarm Burden</span>
              </div>
              <PlotlyChart
                height={300}
                data={[
                  {
                    x: frozenAblation.map((r) => Number(r.non_event_alarm_episodes_per_observed_day)),
                    y: frozenAblation.map((r) => Number(r.mean_event_coverage) * 100),
                    text: frozenAblation.map((r) => `${r.model} (${r.detected_events}/4)`),
                    mode: "text+markers",
                    textposition: "top center",
                    type: "scatter",
                    marker: {
                      size: frozenAblation.map((r) => 11 + Number(r.detected_events) * 4),
                      color: frozenAblation.map((r) => MODEL_META[String(r.model)]?.color ?? "#64748B"),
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
                <span>Phase 1.6 M06 Effective Variance Contribution (Retro Review)</span>
              </div>
              <PlotlyChart
                height={300}
                data={[
                  {
                    x: contrib.map((r) => String(r.component)),
                    y: contrib.map((r) => Number(r.variance_contribution_share) * 100),
                    text: contrib.map((r) => `${(Number(r.variance_contribution_share) * 100).toFixed(1)}%`),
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
              <span>Frozen Phase 1.4 Ablation Table (158,852 Review Windows)</span>
            </div>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Model</th>
                  <th>Detected</th>
                  <th>Macro Cov (%)</th>
                  <th>Median Delay (m)</th>
                  <th>Non-Event Episodes</th>
                  <th>Ep / Observed Day</th>
                  <th>Alarm Minutes</th>
                </tr>
              </thead>
              <tbody>
                {frozenAblation.map((r) => (
                  <tr key={String(r.model)}>
                    <td style={{ fontWeight: 600, color: MODEL_META[String(r.model)]?.color }}>{String(r.model)}</td>
                    <td className="font-mono-num">{String(r.detected_events)}/{String(r.observable_events)}</td>
                    <td className="font-mono-num">{(Number(r.mean_event_coverage) * 100).toFixed(2)}%</td>
                    <td className="font-mono-num">{Number(r.median_detection_delay_minutes).toFixed(1)}</td>
                    <td className="font-mono-num">{String(r.non_event_alarm_episodes)}</td>
                    <td className="font-mono-num">{Number(r.non_event_alarm_episodes_per_observed_day).toFixed(4)}</td>
                    <td className="font-mono-num">{Number(r.alarm_window_minutes).toFixed(0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === "retro16" && (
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
                <tr key={String(r.model)}>
                  <td style={{ fontWeight: 600 }}>{String(r.model)}</td>
                  <td className="font-mono-num">{String(r.detected_events)}/4</td>
                  <td className="font-mono-num">{(Number(r.macro_event_coverage_eligible) * 100).toFixed(2)}%</td>
                  <td className="font-mono-num">{(Number(r.micro_event_coverage_eligible) * 100).toFixed(2)}%</td>
                  <td className="font-mono-num">
                    {r.median_detection_delay_minutes !== null ? Number(r.median_detection_delay_minutes).toFixed(1) : "—"}
                  </td>
                  <td className="font-mono-num">{Number(r.non_event_alarm_episodes_per_observed_day).toFixed(4)}</td>
                  <td className="font-mono-num">{String(r.unknown_windows)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "dev16" && (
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
                  <td className="font-mono-num">{Number(r.dev_alarm_episodes_per_observed_day).toFixed(4)}</td>
                  <td className="font-mono-num">{Number(r.alarm_duration_minutes).toFixed(0)}</td>
                  <td className="font-mono-num">{(Number(r.max_daily_alarm_share) * 100).toFixed(2)}%</td>
                  <td className="font-mono-num">{String(r.unknown_windows)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
