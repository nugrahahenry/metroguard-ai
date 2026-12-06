import { useExperience } from "../experience";
import { tr } from "../display";
import { RecoveryEvidence } from "../components/RecoveryEvidence";
import { useEffect, useState } from "react";
import { ArrowRight, Gauge, HelpCircle } from "lucide-react";
import { api } from "../api";
import { PlotlyChart } from "../components/PlotlyChart";
import { TOKENS, ViewDetailMode } from "../tokens";
import { ViewHeader } from "../components/ViewHeader";
import { ReplaySliceResponse } from "../types";
import { formatNum } from "../utils";
import { DetectionBadge, OperatingStateBadge } from "../components/StatusBadges";

interface RecoveryAnalysisViewProps {
  replay?: ReplaySliceResponse;
  syncing?: boolean;
  requestedModel?: string;
  requestedCursorIdx?: number;
  viewMode?: ViewDetailMode;
  onOpenReplay?: () => void;
}

export function RecoveryAnalysisView({
  replay,
  syncing = false,
  requestedModel,
  requestedCursorIdx,
  viewMode = "simple",
  onOpenReplay,
}: RecoveryAnalysisViewProps) {
  const { locale } = useExperience();
  const [data, setData] = useState<Record<string, Array<Record<string, unknown>>> | null>(null);

  useEffect(() => {
    api.recoveryAnalysis().then(setData);
  }, []);

  const p15Folds = data?.phase1_5_fold_metrics ?? [];
  const p15Loaded = data?.phase1_5_loaded_profile ?? [];
  const p15Daily = data?.phase1_5_calibration_daily ?? [];
  const p16Iso = (data?.phase1_6_dev_recovery_isolation ?? []).filter((r) => r.support_scope === "common");

  const foldOrder = ["F1", "F2", "F3", "CAL"];
  const recModels15 = [
    { id: "R0_state", label: "R0 (State)", color: "#64748B" },
    { id: "R1_pressure", label: "R1 (State + Pressure)", color: TOKENS.brand.telemetry_cyan },
    { id: "R2_phase", label: "R2 (State + Pressure + Age)", color: "#D9A600" },
  ];

  const earlyLoaded = p15Loaded.filter((r) => r.phase === "early" && r.supported);
  const estLoaded = p15Loaded.filter((r) => r.phase === "established" && r.supported);
  const cur = replay?.current;
  const spec = replay?.model_spec;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <ViewHeader
        icon={Gauge}
        eyebrow={tr(locale, "PRESSURE DIAGNOSTICS", "PEMULIHAN TEKANAN")}
        title={tr(locale, "Recovery analysis", "Analisis pemulihan")}
        description={tr(locale, "Inspect current replay cursor recovery telemetry alongside static pre-event research diagnostics, kept strictly separated by provenance.", "Bandingkan pemulihan tekanan pada observasi terpilih dengan bukti penelitian statis yang disajikan terpisah.")}
        context={
          replay && !syncing
            ? `Confirmed cursor obs ${replay.cursor_idx} (${spec?.recovery_family ?? "—"}) + static pre-2020-04-18 plots`
            : "Static research + replay cursor recovery"
        }
      />

      {/* Section A: Confirmed Replay Cursor Recovery Evidence (Live-Synchronized Telemetry Slice) */}
      <section className="card" data-testid="recovery-cursor-evidence" style={{ borderColor: "rgba(0, 169, 214, 0.35)" }}>
        <div className="card-title">
          <span>{tr(locale, "A. Current historical recovery evidence", "A. Bukti pemulihan pada observasi terpilih")}</span>
          {onOpenReplay && (
            <button className="btn" onClick={onOpenReplay}>
              Open in Historical Replay <ArrowRight size={13} />
            </button>
          )}
        </div>
        {!replay || syncing || !cur || !spec ? (
          <div style={{ fontSize: 12, color: "var(--ui-muted)" }}>
            Synchronizing confirmed cursor recovery evidence for {requestedModel ?? "selected model"} (obs{" "}
            {requestedCursorIdx ?? "..."})...
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
              <span className="badge" style={{ color: "var(--ui-cyan)", background: "rgba(0,169,214,0.14)" }}>
                ACTIVE MODEL: {spec.short_label} ({spec.recovery_family})
              </span>
              <OperatingStateBadge state={cur.operating_state ?? cur.window_state} />
              <DetectionBadge status={cur.detection_status} simple={viewMode === "simple"} />
              <span className="font-mono-num" style={{ fontSize: 11.5, color: "var(--ui-muted)" }}>
                Window End: {replay.cursor_window_end} (obs {replay.cursor_idx}) · Data Status:{" "}
                <strong>{cur.data_status ?? "supported"}</strong>
              </span>
            </div>

            <RecoveryEvidence row={cur} spec={spec} />
            {spec.recovery_family === "none" ? (
              <div className="notice-box" style={{ margin: 0 }}>
                <HelpCircle size={14} style={{ display: "inline", marginRight: 6 }} />
                <strong>Not Applicable for {spec.model_id}:</strong> This model scores telemetry without a
                contextual pressure-recovery reference (<code>recovery_family = &quot;none&quot;</code>). Raw
                reservoir pressure is <strong>{formatNum(cur.Reservoirs_mean, 2)} bar</strong>. Switch to{" "}
                <code>M01_R2_residual_k3</code> (R2) or <code>E06_STRL</code> (R0) to inspect live recovery expectations.
              </div>
            ) : (
              <div className="grid-4">
                <div style={{ background: "var(--ui-inset)", padding: 10, borderRadius: 8, border: "1px solid var(--ui-border)" }}>
                  <div className="kpi-label">Actual Rate (bar/min)</div>
                  <div className="kpi-value" style={{ fontSize: 20 }}>
                    {formatNum(cur.active_actual_rate, 4, "Unknown")}
                  </div>
                  <div className="kpi-sub">Measured Reservoir delta within 60 s</div>
                </div>
                <div style={{ background: "var(--ui-inset)", padding: 10, borderRadius: 8, border: "1px solid var(--ui-border)" }}>
                  <div className="kpi-label">Expected {spec.recovery_family} Rate</div>
                  <div className="kpi-value" style={{ fontSize: 20, color: "var(--ui-accent-text)" }}>
                    {formatNum(cur.active_expected_rate, 4, "Unknown")}
                  </div>
                  <div className="kpi-sub">Strict {spec.recovery_family} family parity</div>
                </div>
                <div style={{ background: "var(--ui-inset)", padding: 10, borderRadius: 8, border: "1px solid var(--ui-border)" }}>
                  <div className="kpi-label">Recovery Deficit</div>
                  <div className="kpi-value" style={{ fontSize: 20, color: cur.detection_status === "unknown" ? "var(--ui-status-unknown)" : "var(--ui-cyan)" }}>
                    {cur.detection_status === "unknown" ? "Unknown" : formatNum(cur.active_recovery_deficit, 4, "Unknown")}
                  </div>
                  <div className="kpi-sub">max(0, expected - actual)</div>
                </div>
                <div style={{ background: "var(--ui-inset)", padding: 10, borderRadius: 8, border: "1px solid var(--ui-border)" }}>
                  <div className="kpi-label">Supported Pairs</div>
                  <div className="kpi-value" style={{ fontSize: 20 }}>
                    {cur.active_supported_pairs ?? 0}
                  </div>
                  <div className="kpi-sub">0 supported pairs -&gt; Unknown (no zero-fill)</div>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Section B: Static Pre-Event Research Diagnostics (Independent of Replay Cursor) */}
      <section data-testid="recovery-static-research" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <div className="notice-box">
          <strong>B. Static Development-Only Research Benchmarks (Pre-2020-04-18 · NOT Live Cursor Telemetry):</strong>{" "}
          Charts below summarize static offline experiments (<code>phase1_5/run_001</code> &amp;{" "}
          <code>phase1_6/dev_run_001</code>) and do <strong>not</strong> change with the replay cursor. Note:
          lower Fold MAE does not always hold in every fold (Fold A shows loaded shift) and does not guarantee
          better failure recall.
        </div>

        {!data ? (
          <div className="card">Loading static Phase 1.5 &amp; Phase 1.6 recovery diagnostics...</div>
        ) : (
          <>

      <div className="grid-2">
        <div className="card">
          <div className="card-title">
            <span>{tr(locale, "Recovery estimation error · common pairs", "Galat estimasi pemulihan · pasangan bersama")}</span>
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
            <span>{tr(locale, "Effect of recovery context · Fold A & Fold B", "Pengaruh konteks pemulihan · Fold A & Fold B")}</span>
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
            <span>{tr(locale, "Loaded-state reference by pressure and state age (calibration)", "Referensi kondisi loaded berdasarkan tekanan dan usia kondisi (kalibrasi)")}</span>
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
            <span>{tr(locale, "Daily threshold exceedance (calibration P99.5)", "Penyimpangan harian melampaui ambang (kalibrasi P99.5)")}</span>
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
          </>
        )}
      </section>
    </div>
  );
}
