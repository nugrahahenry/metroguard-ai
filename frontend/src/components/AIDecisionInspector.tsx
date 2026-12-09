import { useTheme } from "../theme";
import { useExperience } from "../experience";
import { tr } from "../display";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  BrainCircuit,
  CheckCircle2,
  Gauge,
  HelpCircle,
  Zap,
} from "lucide-react";
import { TOKENS, ViewDetailMode } from "../tokens";
import { DecisionContext, ModelSpec } from "../types";
import { formatNum } from "../utils";

interface AIDecisionInspectorProps {
  context?: DecisionContext;
  modelSpec?: ModelSpec;
  viewMode: ViewDetailMode;
  continuityId?: number;
  syncing?: boolean;
}

function ScoreThresholdGauge({
  context,
  statusColor,
  simple = true,
}: {
  context: DecisionContext;
  statusColor: string;
  simple?: boolean;
}) {
  const { locale } = useExperience();
  const isUnknown = context.status === "unknown" || context.score === null || !Number.isFinite(context.score);
  if (isUnknown) {
    return (
      <div data-testid="score-threshold-gauge" data-gauge-mode="unknown" style={{ marginTop: 4 }}>
        <div
          style={{
            position: "relative",
            height: 20,
            borderRadius: 6,
            overflow: "hidden",
            border: "1px dashed rgba(148,163,184,0.55)",
            background: "var(--ui-hatch)",
            display: "grid",
            placeItems: "center",
          }}
        >
          <span style={{ fontSize: 10.5, fontWeight: 700, color: "var(--ui-text)", letterSpacing: 0.2 }}>
            {simple
              ? tr(locale, "DATA UNAVAILABLE", "DATA BELUM TERSEDIA")
              : tr(locale, "UNKNOWN / NOT EVALUATED (NO ZERO-FILL)", "TIDAK DIKETAHUI / TIDAK DIEVALUASI")}
          </span>
        </div>
        {!simple && (
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: "var(--ui-muted)", marginTop: 3 }}>
            <span>Data status: {context.data_status ?? "unknown"}</span>
            <span>Threshold ({formatNum(context.threshold, 4)}) not compared</span>
          </div>
        )}
      </div>
    );
  }

  const score = context.score as number;
  const threshold = Math.max(context.threshold, 1e-6);

  if (score < 0) {
    // Signed diverging track: [negMin .. 0] mapped to [0% .. 28%], [0 .. posMax] mapped to [28% .. 100%]
    const zeroAnchor = 28;
    const negMin = -Math.max(1.0, Math.ceil(Math.abs(score) * 1.25 * 10) / 10);
    const posMax = Math.max(threshold * 1.5, threshold + 0.1);
    const negWidth = Math.min(zeroAnchor, (Math.abs(score) / Math.abs(negMin)) * zeroAnchor);
    const negLeft = zeroAnchor - negWidth;
    const thPos = zeroAnchor + (threshold / posMax) * (100 - zeroAnchor);

    return (
      <div data-testid="score-threshold-gauge" data-gauge-mode="negative" style={{ marginTop: 4 }}>
        <div
          style={{
            position: "relative",
            height: 20,
            background: "var(--ui-control)",
            borderRadius: 6,
            overflow: "hidden",
            border: "1px solid rgba(56,189,248,0.28)",
          }}
        >
          <div
            style={{
              position: "absolute",
              left: `${negLeft}%`,
              width: `${negWidth}%`,
              top: 0,
              bottom: 0,
              backgroundColor: "var(--ui-cyan)",
              opacity: 0.85,
            }}
          />
          <div
            title="Zero / Calibration Median Baseline (0)"
            style={{
              position: "absolute",
              left: `${zeroAnchor}%`,
              top: 0,
              bottom: 0,
              width: 2,
              backgroundColor: "var(--ui-muted)",
            }}
          />
          <div
            title={`Threshold ${formatNum(threshold, 4)}`}
            style={{
              position: "absolute",
              left: `${Math.min(97, thPos)}%`,
              top: 0,
              bottom: 0,
              width: 2,
              backgroundColor: "var(--ui-text)",
            }}
          />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: "var(--ui-muted)", marginTop: 3 }}>
          <span>{formatNum(negMin, 1)}</span>
          <span style={{ color: "var(--ui-cyan)" }}>0</span>
          <span>{tr(locale, "Limit", "Batas")} ({formatNum(threshold, 2)})</span>
          <span>{formatNum(posMax, 1)}</span>
        </div>
        {!simple && (
          <div style={{ fontSize: 10, color: "var(--ui-cyan)", marginTop: 2 }}>
            {tr(
              locale,
              `Negative z-score (${formatNum(score, 4)}), quieter than median 0 and ${formatNum(threshold - score, 4)} below threshold.`,
              `Z-score negatif (${formatNum(score, 4)}), lebih tenang dari median 0 dan ${formatNum(threshold - score, 4)} di bawah ambang.`,
            )}
          </div>
        )}
      </div>
    );
  }

  const posMax = Math.max(threshold * 1.5, score * 1.12, 1e-4);
  const fillPct = Math.min(100, Math.max(0, (score / posMax) * 100));
  const thresholdPct = Math.min(96, Math.max(4, (threshold / posMax) * 100));

  return (
    <div data-testid="score-threshold-gauge" data-gauge-mode="nonnegative" style={{ marginTop: 4 }}>
      <div style={{ position: "relative", height: 18, background: "var(--ui-control)", borderRadius: 6, overflow: "hidden" }}>
        <div
          style={{
            width: `${fillPct}%`,
            height: "100%",
            backgroundColor: statusColor,
          }}
        />
        <div
          title={`Threshold ${formatNum(threshold, 4)}`}
          style={{
            position: "absolute",
            left: `${thresholdPct}%`,
            top: 0,
            bottom: 0,
            width: 2,
            backgroundColor: "var(--ui-text)",
          }}
        />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: "var(--ui-muted)", marginTop: 3 }}>
        <span>0</span>
        <span>{tr(locale, "Limit", "Batas")} ({formatNum(threshold, 2)})</span>
        <span>{formatNum(posMax, 2)}</span>
      </div>
    </div>
  );
}

function simpleOperatingStateText(state: string, locale: "en" | "id"): string {
  if (locale !== "id") return state.toUpperCase();
  const s = state.toLowerCase();
  if (s === "loaded") return "BERBEBAN";
  if (s === "offloaded") return "TANPA BEBAN";
  if (s === "off") return "MATI";
  if (s === "starting") return "START AWAL";
  return "TIDAK DIKETAHUI";
}

function localizedSimpleDecisionReason(context: DecisionContext, locale: "en" | "id"): string {
  if (locale !== "id") return context.decision_reason_simple;
  if (context.status === "unknown") {
    return "Referensi kondisi tidak mencukupi pada menit ini sehingga status ditahan sebagai tidak diketahui.";
  }
  if (context.status === "anomaly") {
    return `Penyimpangan melewati batas aman selama ${context.streak} menit beruntun (syarat minimal ${context.persistence_k} menit), sehingga alarm aktif.`;
  }
  if (context.status === "warning") {
    return `Melewati batas aman pada ${context.streak} dari ${context.persistence_k} menit beruntun. Alarm belum aktif sebelum bertahan.`;
  }
  return "Perilaku tekanan masih berada di bawah batas aman sehingga tidak ada alarm aktif.";
}

export function AIDecisionInspector({
  context,
  modelSpec,
  viewMode,
  continuityId,
  syncing = false,
}: AIDecisionInspectorProps) {
  const { palette } = useTheme();
  const { locale } = useExperience();
  if (!context) {
    return (
      <div className="card" data-testid="ai-decision-inspector" data-sync-state="pending">
        <div className="card-title">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <BrainCircuit size={16} color={"var(--ui-accent-text)"} />
            {tr(locale, "AI Decision Inspector", "Inspektur Keputusan AI")}
          </span>
        </div>
        <div style={{ fontSize: 12, color: "var(--ui-muted)" }}>
          {tr(locale, `Synchronizing confirmed replay snapshot for ${modelSpec?.model_id ?? "selected model"}...`, `Menyelaraskan snapshot replay terkonfirmasi untuk ${modelSpec?.model_id ?? "model terpilih"}...`)}
        </div>
      </div>
    );
  }

  const thresholdDisplayLabel =
    context.threshold_label ??
    (context.threshold_type === "fixed_rule"
      ? tr(locale, "Fixed Rule Threshold", "Ambang Aturan Tetap")
      : tr(locale, "P99.5 Threshold", "Ambang P99.5"));

  const statusConfig = {
    anomaly: { color: palette.anomaly, Icon: AlertCircle, title: tr(locale, "Active Anomaly Alarm", "Alarm Anomali Aktif") },
    warning: { color: palette.warning, Icon: AlertTriangle, title: tr(locale, "Threshold Exceeded (Pending)", "Ambang Terlampaui (Menunggu)") },
    no_alarm: { color: palette.normal, Icon: CheckCircle2, title: tr(locale, "No Active Alarm", "Tidak Ada Alarm Aktif") },
    unknown: { color: palette.unknown, Icon: HelpCircle, title: tr(locale, "Unknown / Unsupported", "Tidak Diketahui / Tidak Didukung") },
  }[context.status];
  const StatusIcon = statusConfig.Icon;

  const isSimple = viewMode === "simple";
  const simplePressureCue =
    context.data_status !== "supported"
      ? tr(locale, "Comparison data is unavailable for this minute.", "Data pembanding belum tersedia pada menit ini.")
      : context.threshold_exceeded
      ? tr(locale, "Pressure rose slower than normal under this operating load.", "Kenaikan tekanan lebih lambat daripada kondisi normal.")
      : tr(locale, "Pressure behavior matches normal reference expectations.", "Perilaku tekanan sesuai dengan batas normal.");

  return (
    <div className="card" data-testid="ai-decision-inspector" data-sync-state={syncing ? "pending" : "confirmed"} data-view-mode={viewMode}>
      <div className="card-title">
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <BrainCircuit size={16} color={"var(--ui-accent-text)"} />
          {tr(locale, "AI Decision Inspector", "Inspektur Keputusan AI")}
          <span className={`detail-mode-badge mode-${viewMode}`}>
            {isSimple ? tr(locale, "Simple view", "Mode Ringkas") : tr(locale, "Engineering view", "Mode Engineering")}
          </span>
          {syncing && (
            <span className="badge" style={{ color: "var(--ui-cyan)", background: "rgba(0,169,214,0.14)", fontSize: 10 }}>
              {tr(locale, "Pending update", "Menunggu pembaruan")}
            </span>
          )}
        </span>
        <span
          className="badge"
          style={{
            color: statusConfig.color,
            backgroundColor: `${statusConfig.color}22`,
            border: `1px solid ${statusConfig.color}66`,
          }}
        >
          <StatusIcon size={13} />
          {statusConfig.title}
        </span>
      </div>

      <div className="grid-3" style={{ gap: 12 }}>
        {/* 1 & 2: Compressor Activity & Pressure Behavior */}
        <div
          style={{
            background: "var(--ui-inset)",
            borderRadius: 8,
            padding: 12,
            border: "1px solid var(--ui-border)",
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, color: "var(--ui-accent-text)" }}>
            <Zap size={14} /> {isSimple ? tr(locale, "1. Compressor Status", "1. Kondisi Kompresor") : tr(locale, "1. Compressor State & Current", "1. Kondisi Kompresor & Arus")}
          </div>
          {isSimple ? (
            <>
              <div className="font-mono-num" style={{ fontSize: 12.5, color: "var(--ui-text)", fontWeight: 600 }}>
                {simpleOperatingStateText(context.operating_state, locale)} · {formatNum(context.motor_current_mean, 1)} A
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, color: "var(--ui-cyan)", marginTop: 4 }}>
                <Gauge size={14} /> {tr(locale, "2. Pressure Summary", "2. Ringkasan Tekanan")}
              </div>
              <div style={{ fontSize: 12, color: "var(--ui-soft)", lineHeight: 1.45 }}>
                {simplePressureCue}
              </div>
            </>
          ) : (
            <>
              <div style={{ fontSize: 12, color: "var(--ui-text)", lineHeight: 1.45 }}>
                {context.compressor_activity}
              </div>
              <div className="font-mono-num" style={{ fontSize: 11, color: "var(--ui-muted)" }}>
                {tr(locale, "State", "Kondisi")}: <strong>{context.operating_state.toUpperCase()}</strong> · Motor:{" "}
                <strong>{formatNum(context.motor_current_mean, 2)} A</strong>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, color: "var(--ui-cyan)", marginTop: 4 }}>
                <Gauge size={14} /> {tr(locale, "2. Pressure & Reference", "2. Tekanan & Referensi")} ({context.recovery_family})
              </div>
              <div style={{ fontSize: 12, color: "var(--ui-text)", lineHeight: 1.45 }}>
                {context.pressure_behavior}
              </div>
              {context.recovery_family !== "none" && (
                <div className="interaction-caption">
                  {context.data_status === "supported"
                    ? tr(locale, "Formula: Deficit = mean(max(0, expected − actual)) across supported reference pairs.", "Rumus: Defisit = rata-rata max(0, ekspektasi − aktual) pada pasangan referensi yang didukung.")
                    : tr(locale, "Reference support is unavailable here, so status stays Unknown.", "Referensi pemulihan tidak tersedia pada titik ini sehingga status tetap Tidak diketahui.")}
                </div>
              )}
            </>
          )}
        </div>

        {/* 3 & 4: Deviation & Score vs Threshold Bar */}
        <div
          style={{
            background: "var(--ui-inset)",
            borderRadius: 8,
            padding: 12,
            border: "1px solid var(--ui-border)",
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, color: "var(--ui-cyan)" }}>
            <Activity size={14} /> {isSimple ? tr(locale, "3. Risk Indicator", "3. Indikator Penyimpangan") : tr(locale, "3–4. Score vs Reference Threshold", "3–4. Skor vs Ambang Referensi")}
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
            <span style={{ color: "var(--ui-muted)" }}>
              {isSimple
                ? tr(locale, "Current level", "Level saat ini")
                : context.threshold_type === "fixed_rule"
                ? tr(locale, "Rule Output (0/1):", "Output Aturan (0/1):")
                : tr(locale, "Current Score (not probability):", "Skor Saat Ini (bukan probabilitas):")}
            </span>
            <span className="font-mono-num" style={{ fontWeight: 700, color: statusConfig.color }}>
              {context.status === "unknown"
                ? tr(locale, "Unavailable", "Tidak tersedia")
                : formatNum(context.score, isSimple ? 2 : context.threshold_type === "fixed_rule" ? 1 : 4, "Unknown")}
            </span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
            <span style={{ color: "var(--ui-muted)" }}>
              {isSimple
                ? context.threshold_type === "fixed_rule"
                  ? tr(locale, "Fixed Rule Threshold:", "Batas Aturan Tetap:")
                  : tr(locale, "Safety limit:", "Batas aman:")
                : `${thresholdDisplayLabel}:`}
            </span>
            <span className="font-mono-num" style={{ fontWeight: 600 }}>
              {formatNum(context.threshold, isSimple ? 2 : context.threshold_type === "fixed_rule" ? 1 : 4)}
            </span>
          </div>

          <ScoreThresholdGauge context={context} statusColor={statusConfig.color} simple={isSimple} />

          <div style={{ fontSize: 11, color: "var(--ui-muted)", marginTop: "auto" }}>
            {tr(locale, "Exceeds threshold now?", "Melewati batas saat ini?")}{" "}
            <strong
              style={{
                color:
                  context.status === "unknown"
                    ? palette.unknown
                    : context.threshold_exceeded
                    ? palette.warning
                    : palette.normal,
              }}
            >
              {context.status === "unknown"
                ? tr(locale, "Unknown", "Tidak diketahui")
                : context.threshold_exceeded
                ? tr(locale, "YES", "YA")
                : tr(locale, "NO", "TIDAK")}
            </strong>
          </div>
        </div>

        {/* 5 & 6: Temporal Persistence Sequence & Decision Reason */}
        <div
          style={{
            background: "var(--ui-inset)",
            borderRadius: 8,
            padding: 12,
            border: "1px solid var(--ui-border)",
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, color: "var(--ui-accent-text)" }}>
            <StatusIcon size={14} color={statusConfig.color} /> {isSimple ? tr(locale, "4. Alarm Confirmation", "4. Konfirmasi Alarm") : tr(locale, "5–6. Persistence & Decision Logic", "5–6. Persistensi & Logika Keputusan")}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            {Array.from({ length: context.persistence_k }).map((_, idx) => {
              const filled = context.status !== "unknown" && context.streak >= idx + 1;
              return (
                <div
                  key={idx}
                  className="decision-streak-step"
                  style={{
                    flex: 1,
                    height: 22,
                    borderRadius: 5,
                    display: "grid",
                    placeItems: "center",
                    fontSize: 11,
                    fontWeight: 700,
                    backgroundColor: filled
                      ? context.streak >= context.persistence_k
                        ? palette.anomaly
                        : palette.warning
                      : "var(--ui-control)",
                    color: filled ? "var(--ui-on-status-fill)" : "var(--ui-muted)",
                    border: "1px solid var(--ui-border)",
                  }}
                >
                  W{idx + 1}
                </div>
              );
            })}
            <span className="font-mono-num" style={{ fontSize: 11, color: "var(--ui-soft)", minWidth: 52, textAlign: "right" }}>
              {context.status === "unknown" ? "—" : context.streak} / {context.persistence_k}
            </span>
          </div>

          <div style={{ fontSize: 12, color: "var(--ui-text)", lineHeight: 1.45 }} data-testid="decision-reason-text">
            {isSimple ? localizedSimpleDecisionReason(context, locale) : context.decision_reason_engineering}
          </div>

          {!isSimple && (
            <div className="font-mono-num" style={{ fontSize: 10.5, color: "var(--ui-muted)", marginTop: "auto" }}>
              Model: {modelSpec?.model_id} · Scope: {modelSpec?.scope} · Continuity #{continuityId ?? "—"}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
