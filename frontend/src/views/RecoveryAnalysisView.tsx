import { useExperience } from "../experience";
import { tr } from "../display";
import { RecoveryEvidence } from "../components/RecoveryEvidence";
import { useEffect, useState } from "react";
import { Activity, ArrowRight, BarChart3, Gauge, HelpCircle, Layers, LineChart, TrendingUp } from "lucide-react";
import { api } from "../api";
import { PlotlyChart } from "../components/PlotlyChart";
import { TOKENS, ViewDetailMode } from "../tokens";
import { ViewHeader } from "../components/ViewHeader";
import { ReplaySliceResponse, ReplaySyncState } from "../types";
import { formatNum } from "../utils";
import { DetectionBadge, OperatingStateBadge } from "../components/StatusBadges";

interface RecoveryAnalysisViewProps {
  replay?: ReplaySliceResponse;
  syncing?: boolean;
  syncState?: ReplaySyncState;
  requestedModel?: string;
  requestedCursorIdx?: number;
  viewMode?: ViewDetailMode;
  onOpenReplay?: () => void;
}

export function RecoveryAnalysisView({
  replay,
  syncing = false,
  syncState = "initial",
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
  const isUnavailable = Boolean(
    replay &&
      cur &&
      spec &&
      (spec.recovery_family === "none" ||
        cur.known === false ||
        cur.detection_status === "unknown" ||
        (cur.active_supported_pairs ?? 0) <= 0),
  );
  const recoveryState = !replay || !cur || !spec
    ? (syncState === "failed" ? "failed" : "pending")
    : syncState === "failed"
    ? "failed"
    : syncing
    ? "pending"
    : isUnavailable
    ? "unavailable"
    : "confirmed";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <ViewHeader
        icon={Gauge}
        eyebrow={tr(locale, "PRESSURE DIAGNOSTICS", "PEMULIHAN TEKANAN")}
        title={tr(locale, "Recovery analysis", "Analisis pemulihan")}
        description={tr(locale, "Inspect current replay cursor recovery telemetry alongside static pre-event research diagnostics, kept strictly separated by provenance.", "Bandingkan pemulihan tekanan pada observasi terpilih dengan bukti penelitian statis yang disajikan terpisah.")}
        context={
          replay
            ? `${syncing ? tr(locale, "Last confirmed", "Terkonfirmasi terakhir") : tr(locale, "Confirmed", "Terkonfirmasi")} obs ${replay.cursor_idx} (${spec?.recovery_family ?? "—"}) + ${tr(locale, "static pre-2020-04-18 plots", "grafik statis pra-2020-04-18")}`
            : tr(locale, "Static research + replay cursor recovery", "Riset statis + pemulihan cursor replay")
        }
      />

      {/* Section A: Confirmed Replay Cursor Recovery Evidence (Retains last-confirmed snapshot across pending/failed) */}
      <section className="card" data-testid="recovery-cursor-evidence" data-recovery-state={recoveryState} style={{ borderColor: "rgba(0, 169, 214, 0.35)" }}>
        <div className="card-title">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
            <Activity size={15} color="var(--ui-cyan)" />
            {tr(locale, "A. Current historical recovery evidence", "A. Bukti pemulihan pada observasi terpilih")}
          </span>
          {onOpenReplay && (
            <button className="btn" onClick={onOpenReplay}>
              {tr(locale, "Open in Historical Replay", "Buka di Replay Historis")} <ArrowRight size={13} />
            </button>
          )}
        </div>
        {!replay || !cur || !spec ? (
          <div data-testid="recovery-sync-banner" data-sync-state={recoveryState} style={{ fontSize: 12, color: "var(--ui-muted)" }}>
            {recoveryState === "failed"
              ? tr(locale, `Recovery request failed before initial confirmation for ${requestedModel ?? "selected model"} (obs ${requestedCursorIdx ?? "..."}).`, `Permintaan pemulihan gagal sebelum konfirmasi awal untuk ${requestedModel ?? "model terpilih"} (obs ${requestedCursorIdx ?? "..."}).`)
              : tr(locale, `Synchronizing confirmed cursor recovery evidence for ${requestedModel ?? "selected model"} (obs ${requestedCursorIdx ?? "..."})...`, `Menyelaraskan bukti pemulihan terkonfirmasi untuk ${requestedModel ?? "model terpilih"} (obs ${requestedCursorIdx ?? "..."})...`)}
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
              <span className="badge" style={{ color: "var(--ui-cyan)", background: "rgba(0,169,214,0.14)" }}>
                {tr(locale, "CONFIRMED MODEL", "MODEL TERKONFIRMASI")}: {spec.short_label} ({spec.recovery_family})
              </span>
              <OperatingStateBadge state={cur.operating_state ?? cur.window_state} />
              <DetectionBadge status={cur.detection_status} simple={viewMode === "simple"} />
              <span
                className="badge"
                data-testid="recovery-sync-banner"
                data-sync-state={recoveryState}
                style={{
                  color:
                    recoveryState === "failed"
                      ? "var(--ui-status-anomaly)"
                      : recoveryState === "pending"
                      ? "var(--ui-cyan)"
                      : recoveryState === "unavailable"
                      ? "var(--ui-status-unknown)"
                      : "var(--ui-status-normal)",
                  background:
                    recoveryState === "failed"
                      ? "rgba(229,72,77,0.14)"
                      : recoveryState === "pending"
                      ? "rgba(0,169,214,0.14)"
                      : recoveryState === "unavailable"
                      ? "rgba(148,163,184,0.16)"
                      : "rgba(22,168,121,0.14)",
                }}
              >
                {recoveryState === "failed"
                  ? tr(locale, `Stale last-confirmed snapshot shown · request failed for ${requestedModel ?? spec.model_id} (obs ${requestedCursorIdx ?? replay.cursor_idx})`, `Menampilkan snapshot terakhir terkonfirmasi · permintaan gagal untuk ${requestedModel ?? spec.model_id} (obs ${requestedCursorIdx ?? replay.cursor_idx})`)
                  : recoveryState === "pending"
                  ? tr(locale, `Last-confirmed snapshot retained · update pending for ${requestedModel ?? spec.model_id} (obs ${requestedCursorIdx ?? replay.cursor_idx})`, `Snapshot terakhir terkonfirmasi dipertahankan · menunggu pembaruan ${requestedModel ?? spec.model_id} (obs ${requestedCursorIdx ?? replay.cursor_idx})`)
                  : recoveryState === "unavailable"
                  ? tr(locale, "Recovery comparison unavailable for this observation/model", "Perbandingan pemulihan tidak tersedia untuk observasi/model ini")
                  : tr(locale, "Confirmed recovery evidence", "Bukti pemulihan terkonfirmasi")}
              </span>
              <span className="font-mono-num" style={{ fontSize: 11.5, color: "var(--ui-muted)" }}>
                {tr(locale, "Window End", "Akhir Window")}: {replay.cursor_window_end} (obs {replay.cursor_idx}) ·{" "}
                {tr(locale, "Supported Pairs", "Pasangan Didukung")}: <strong>{cur.active_supported_pairs ?? 0}</strong> ·{" "}
                {tr(locale, "Data Status", "Status Data")}: <strong>{cur.data_status ?? "supported"}</strong>
              </span>
            </div>

            {spec.recovery_family === "none" ? (
              <div className="notice-box" style={{ margin: 0 }}>
                <HelpCircle size={14} style={{ display: "inline", marginRight: 6 }} />
                <strong>{tr(locale, "Not applicable for this model", "Tidak berlaku untuk model ini")}:</strong>{" "}
                {tr(locale, "This model scores telemetry without a contextual pressure-recovery reference. Raw reservoir pressure is", "Model ini menilai telemetri tanpa referensi pemulihan tekanan kontekstual. Tekanan reservoir mentah adalah")}{" "}
                <strong>{formatNum(cur.Reservoirs_mean, 2)} bar</strong>. {tr(locale, "Choose an R2 or R0 model to inspect supported recovery evidence.", "Pilih model R2 atau R0 untuk memeriksa bukti pemulihan yang didukung.")}
              </div>
            ) : <RecoveryEvidence row={cur} spec={spec} />}
          </div>
        )}
      </section>

      {/* Section B: Static Pre-Event Research Diagnostics (Independent of Replay Cursor) */}
      <section data-testid="recovery-static-research" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <div className="notice-box">
          <strong>{tr(locale, "B. Static Pre-Event Diagnostics (Before 2020-04-18 · Non-Live Reference):", "B. Diagnostik Pengembangan Pra-Kejadian (Sebelum 2020-04-18 · Referensi Statis):")}</strong>{" "}
          {tr(
            locale,
            "Charts below summarize offline validation splits and stay fixed across replay scrubbing. Lower fold error alone does not guarantee higher leak detection recall.",
            "Grafik di bawah merangkum evaluasi offline pra-kejadian dan tidak berubah saat waktu replay digeser. Galat fold yang kecil tidak otomatis menjamin deteksi kebocoran lebih baik.",
          )}
        </div>

        {!data ? (
          <div className="card loading-skeleton-card" role="status">
            <div className="skeleton-line skeleton-title" />
            <div className="skeleton-line" />
            <div className="skeleton-line skeleton-short" />
          </div>
        ) : viewMode === "simple" ? (
          <div className="card">
            <p className="product-note">
              {tr(
                locale,
                "Switch to Engineering view in Settings to inspect offline calibration curves and fold-by-fold model error diagnostics.",
                "Aktifkan Mode Engineering di Pengaturan jika ingin melihat grafik kalibrasi offline dan galat estimasi per fold.",
              )}
            </p>
          </div>
        ) : (
          <>

      <div className="grid-2">
        <div className="card">
          <div className="card-title">
            <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
              <LineChart size={15} color="var(--ui-cyan)" />
              {tr(locale, "Recovery estimation error · common pairs", "Galat estimasi pemulihan · pasangan bersama")}
            </span>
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
            <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
              <BarChart3 size={15} color="var(--ui-accent-text)" />
              {tr(locale, "Effect of recovery context · Fold A & Fold B", "Pengaruh konteks pemulihan · Fold A & Fold B")}
            </span>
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
            <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
              <TrendingUp size={15} color="var(--ui-cyan)" />
              {tr(locale, "Loaded-state reference by pressure and state age (calibration)", "Referensi kondisi loaded berdasarkan tekanan dan usia kondisi (kalibrasi)")}
            </span>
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
            <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
              <Layers size={15} color="var(--ui-accent-text)" />
              {tr(locale, "Daily threshold exceedance (calibration P99.5)", "Penyimpangan harian melampaui ambang (kalibrasi P99.5)")}
            </span>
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
