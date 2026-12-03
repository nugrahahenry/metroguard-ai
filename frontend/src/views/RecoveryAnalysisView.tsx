import { useEffect, useState } from "react";
import { Gauge } from "lucide-react";
import { api } from "../api";
import { PlotlyChart } from "../components/PlotlyChart";
import { TOKENS } from "../tokens";
import { ViewHeader } from "../components/ViewHeader";

export function RecoveryAnalysisView() {
  const [data, setData] = useState<Record<string, Array<Record<string, unknown>>> | null>(null);

  useEffect(() => {
    api.recoveryAnalysis().then(setData);
  }, []);

  if (!data) return <div className="card">Loading Phase 1.5 & Phase 1.6 recovery diagnostics...</div>;

  const p15Folds = data.phase1_5_fold_metrics ?? [];
  const p15Loaded = data.phase1_5_loaded_profile ?? [];
  const p15Daily = data.phase1_5_calibration_daily ?? [];
  const p16Iso = (data.phase1_6_dev_recovery_isolation ?? []).filter((r) => r.support_scope === "common");

  const foldOrder = ["F1", "F2", "F3", "CAL"];
  const recModels15 = [
    { id: "R0_state", label: "R0 (State)", color: "#64748B" },
    { id: "R1_pressure", label: "R1 (State + Pressure)", color: TOKENS.brand.telemetry_cyan },
    { id: "R2_phase", label: "R2 (State + Pressure + Age)", color: "#D9A600" },
  ];

  const earlyLoaded = p15Loaded.filter((r) => r.phase === "early" && r.supported);
  const estLoaded = p15Loaded.filter((r) => r.phase === "established" && r.supported);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <ViewHeader
        icon={Gauge}
        eyebrow="07 / PRESSURE DIAGNOSTICS"
        title="Recovery analysis"
        description="Inspect how operating state, pressure bin, and temporal context shape the pressure-recovery reference used by the research pipeline."
        context="Development-only diagnostics · lower MAE is not automatic failure recall"
      />
      <div className="notice-box">
        <strong>Development-Only Recovery Analysis:</strong> Evaluates conditional reconstruction error
        (bar/min) strictly prior to <code>2020-04-18</code>. Lower MAE does not automatically guarantee
        better failure recall.
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-title">
            <span>Phase 1.5 Chronological Fold MAE (Common Pairs)</span>
          </div>
          <PlotlyChart
            height={300}
            data={recModels15.map((rm) => ({
              x: foldOrder,
              y: foldOrder.map(
                (f) => Number(p15Folds.find((r) => r.fold === f && r.model === rm.id)?.MAE ?? 0)
              ),
              name: rm.label,
              type: "scatter",
              mode: "lines+markers",
              line: { color: rm.color, width: 2.2 },
            }))}
            layout={{ yaxis: { title: "MAE (bar/min)", rangemode: "tozero" } }}
          />
        </div>

        <div className="card">
          <div className="card-title">
            <span>Phase 1.6 Context Isolation: R-Global vs R0–R2 (Fold A & Fold B)</span>
          </div>
          <PlotlyChart
            height={300}
            data={["fold_a", "fold_b"].map((fold, idx) => {
              const order = ["R_global", "R0_state", "R1_pressure", "R2_phase"];
              return {
                x: order,
                y: order.map(
                  (m) =>
                    Number(p16Iso.find((r) => r.fold === fold && r.recovery_model === m)?.MAE ?? 0)
                ),
                name: fold === "fold_a" ? "Fold A (40/20/20)" : "Fold B (60/20/20)",
                type: "bar",
                marker: { color: idx === 0 ? TOKENS.brand.telemetry_cyan : "#D9A600" },
              };
            })}
            layout={{ barmode: "group", yaxis: { title: "Common-Support MAE (bar/min)" } }}
          />
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-title">
            <span>Loaded State Recovery by Pressure Bin & State Age (CAL Reference)</span>
          </div>
          <PlotlyChart
            height={290}
            data={[
              {
                x: earlyLoaded.map((r) => Number(r.pressure_bin)),
                y: earlyLoaded.map((r) => Number(r.expected)),
                name: "Early (<60s)",
                type: "scatter",
                mode: "lines+markers",
                line: { color: TOKENS.brand.telemetry_cyan, width: 2 },
              },
              {
                x: estLoaded.map((r) => Number(r.pressure_bin)),
                y: estLoaded.map((r) => Number(r.expected)),
                name: "Established (>=60s)",
                type: "scatter",
                mode: "lines+markers",
                line: { color: "#D9A600", width: 2 },
              },
            ]}
            layout={{
              xaxis: { title: "Initial Pressure Bin Floor (bar)" },
              yaxis: { title: "Expected Median Rate (bar/min)" },
            }}
          />
        </div>

        <div className="card">
          <div className="card-title">
            <span>Calibration Daily Exceedance Concentration (P99.5)</span>
          </div>
          <PlotlyChart
            height={290}
            data={recModels15.map((rm) => {
              const sub = p15Daily.filter((r) => r.model === rm.id);
              return {
                x: sub.map((r) => String(r.day)),
                y: sub.map((r) => Number(r.above_threshold_share ?? 0) * 100),
                name: rm.label,
                type: "scatter",
                mode: "lines+markers",
                line: { color: rm.color, width: 1.8 },
              };
            })}
            layout={{ yaxis: { title: "Above P99.5 Windows (%)" } }}
          />
        </div>
      </div>
    </div>
  );
}
