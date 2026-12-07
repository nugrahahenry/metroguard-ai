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
}: {
  context: DecisionContext;
  statusColor: string;
}) {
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
            background:
              "var(--ui-hatch)",
            display: "grid",
            placeItems: "center",
          }}
        >
          <span style={{ fontSize: 10.5, fontWeight: 700, color: "var(--ui-text)", letterSpacing: 0.2 }}>
            UNKNOWN / NOT EVALUATED (NO ZERO-FILL)
          </span>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: "var(--ui-muted)", marginTop: 3 }}>
          <span>Data status: {context.data_status ?? "unknown"}</span>
          <span>Threshold ({formatNum(context.threshold, 4)}) not compared</span>
        </div>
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
          {/* Leftward fill from 0 baseline into negative zone */}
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
          {/* Zero median baseline line */}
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
          {/* Threshold marker */}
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
          <span style={{ color: "var(--ui-cyan)" }}>0 (Median)</span>
          <span>Thr ({formatNum(threshold, 2)})</span>
          <span>{formatNum(posMax, 1)}</span>
        </div>
        <div style={{ fontSize: 10, color: "var(--ui-cyan)", marginTop: 2 }}>
          Negative z-score ({formatNum(score, 4)}): quieter than calibration median 0; {formatNum(threshold - score, 4)} below threshold.
        </div>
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
            transition: "width 0.2s ease",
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
        <span>Threshold ({formatNum(threshold, 2)})</span>
        <span>{formatNum(posMax, 2)}</span>
      </div>
    </div>
  );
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
  if (!context || syncing) {
    return (
      <div className="card" data-testid="ai-decision-inspector" data-sync-state="syncing">
        <div className="card-title">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <BrainCircuit size={16} color={"var(--ui-accent-text)"} />
            AI Decision Inspector
          </span>
        </div>
        <div style={{ fontSize: 12, color: "var(--ui-muted)" }}>
          Synchronizing confirmed replay snapshot for {modelSpec?.model_id ?? "selected model"}...
        </div>
      </div>
    );
  }

  const thresholdDisplayLabel =
    context.threshold_label ??
    (context.threshold_type === "fixed_rule" ? "Fixed Rule Threshold" : "P99.5 Threshold");

  const statusConfig = {
    anomaly: { color: palette.anomaly, Icon: AlertCircle, title: "Active Anomaly Alarm" },
    warning: { color: palette.warning, Icon: AlertTriangle, title: "Threshold Exceeded (Pending)" },
    no_alarm: { color: palette.normal, Icon: CheckCircle2, title: "No Active Alarm" },
    unknown: { color: palette.unknown, Icon: HelpCircle, title: "Unknown / Unsupported" },
  }[context.status];
  const StatusIcon = statusConfig.Icon;

  return (
    <div className="card" data-testid="ai-decision-inspector" data-sync-state="confirmed">
      <div className="card-title">
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <BrainCircuit size={16} color={"var(--ui-accent-text)"} />
          AI Decision Inspector — {viewMode === "simple" ? "Plain-Language Explanation" : "Engineering Evidence"}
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
            <Zap size={14} /> 1. Compressor State &amp; Current
          </div>
          <div style={{ fontSize: 12, color: "var(--ui-text)", lineHeight: 1.45 }}>
            {context.compressor_activity}
          </div>
          <div className="font-mono-num" style={{ fontSize: 11, color: "var(--ui-muted)" }}>
            State: <strong>{context.operating_state.toUpperCase()}</strong> · Motor:{" "}
            <strong>{formatNum(context.motor_current_mean, 2)} A</strong>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, color: "var(--ui-cyan)", marginTop: 4 }}>
            <Gauge size={14} /> 2. Pressure &amp; Reference ({context.recovery_family})
          </div>
          <div style={{ fontSize: 12, color: "var(--ui-text)", lineHeight: 1.45 }}>
            {context.pressure_behavior}
          </div>
          {context.recovery_family !== "none" && (
            <div className="interaction-caption">
              {context.data_status === "supported"
                ? tr(locale, "Deficit = mean(max(0, expected − actual)) across supported reference pairs; actual-rate aggregation may include all qualifying pairs.", "Defisit = mean(max(0, ekspektasi − aktual)) pada pasangan referensi yang didukung; agregat laju aktual dapat mencakup semua pasangan yang memenuhi syarat.")
                : tr(locale, "Recovery reference support is unavailable for this observation; status remains Unknown.", "Referensi pemulihan tidak didukung pada observasi ini; status tetap Tidak diketahui.")}
            </div>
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
            <Activity size={14} /> 3–4. Score vs Reference Threshold
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
            <span style={{ color: "var(--ui-muted)" }}>
              {context.threshold_type === "fixed_rule" ? "Rule Output (0/1):" : "Current Score (not a probability):"}
            </span>
            <span className="font-mono-num" style={{ fontWeight: 700, color: statusConfig.color }}>
              {context.status === "unknown"
                ? "Unknown"
                : formatNum(context.score, context.threshold_type === "fixed_rule" ? 1 : 4, "Unknown")}
            </span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
            <span style={{ color: "var(--ui-muted)" }}>{thresholdDisplayLabel}:</span>
            <span className="font-mono-num" style={{ fontWeight: 600 }}>
              {formatNum(context.threshold, context.threshold_type === "fixed_rule" ? 1 : 4)}
            </span>
          </div>

          <ScoreThresholdGauge context={context} statusColor={statusConfig.color} />

          <div style={{ fontSize: 11, color: "var(--ui-muted)", marginTop: "auto" }}>
            Exceeds threshold now?{" "}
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
              {context.status === "unknown" ? "Unknown" : context.threshold_exceeded ? "YES" : "NO"}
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
            <StatusIcon size={14} color={statusConfig.color} /> 5–6. Persistence &amp; Decision Logic
          </div>

          {/* Persistence streak visual blocks */}
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            {Array.from({ length: context.persistence_k }).map((_, idx) => {
              const filled = context.status !== "unknown" && context.streak >= idx + 1;
              return (
                <div
                  key={idx}
                  className="decision-streak-step"
                  style={{
                    transition: "background-color 160ms ease",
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
            {viewMode === "simple" ? context.decision_reason_simple : context.decision_reason_engineering}
          </div>

          {viewMode === "engineering" && (
            <div className="font-mono-num" style={{ fontSize: 10.5, color: "var(--ui-muted)", marginTop: "auto" }}>
              Model: {modelSpec?.model_id} · Exp: {modelSpec?.experiment_id} · Continuity #{continuityId ?? "—"}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
