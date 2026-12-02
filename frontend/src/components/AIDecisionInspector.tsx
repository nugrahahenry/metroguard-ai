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
}

export function AIDecisionInspector({
  context,
  modelSpec,
  viewMode,
  continuityId,
}: AIDecisionInspectorProps) {
  if (!context) {
    return (
      <div className="card" data-testid="ai-decision-inspector">
        <div className="card-title">
          <span>AI Decision Inspector</span>
        </div>
        <div style={{ fontSize: 12, color: "#9FB3C8" }}>Waiting for synchronized replay snapshot...</div>
      </div>
    );
  }

  const ratioPct =
    context.score !== null && context.threshold > 0
      ? Math.min(100, Math.max(0, (context.score / (context.threshold * 1.5)) * 100))
      : 0;
  const thresholdPct = Math.min(95, (1 / 1.5) * 100); // 66.7% mark represents 1.0x threshold

  const statusConfig = {
    anomaly: { color: TOKENS.status.anomaly, Icon: AlertCircle, title: "Active Anomaly Alarm" },
    warning: { color: TOKENS.status.warning, Icon: AlertTriangle, title: "Threshold Exceeded (Pending)" },
    no_alarm: { color: TOKENS.status.normal, Icon: CheckCircle2, title: "No Active Alarm" },
    unknown: { color: TOKENS.status.unknown, Icon: HelpCircle, title: "Unknown / Unsupported" },
  }[context.status];
  const StatusIcon = statusConfig.Icon;

  return (
    <div className="card" data-testid="ai-decision-inspector">
      <div className="card-title">
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <BrainCircuit size={16} color={TOKENS.brand.metro_yellow} />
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
            background: "#0D1E2D",
            borderRadius: 8,
            padding: 12,
            border: "1px solid rgba(220,228,234,0.1)",
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, color: TOKENS.brand.metro_yellow }}>
            <Zap size={14} /> 1. Compressor State &amp; Current
          </div>
          <div style={{ fontSize: 12, color: "#E2E8F0", lineHeight: 1.45 }}>
            {context.compressor_activity}
          </div>
          <div className="font-mono-num" style={{ fontSize: 11, color: "#9FB3C8" }}>
            State: <strong>{context.operating_state.toUpperCase()}</strong> · Motor:{" "}
            <strong>{formatNum(context.motor_current_mean, 2)} A</strong>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, color: TOKENS.brand.telemetry_cyan, marginTop: 4 }}>
            <Gauge size={14} /> 2. Pressure &amp; Reference ({context.recovery_family})
          </div>
          <div style={{ fontSize: 12, color: "#E2E8F0", lineHeight: 1.45 }}>
            {context.pressure_behavior}
          </div>
        </div>

        {/* 3 & 4: Deviation & Score vs Threshold Bar */}
        <div
          style={{
            background: "#0D1E2D",
            borderRadius: 8,
            padding: 12,
            border: "1px solid rgba(220,228,234,0.1)",
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, color: TOKENS.brand.telemetry_cyan }}>
            <Activity size={14} /> 3–4. Score vs Reference Threshold
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
            <span style={{ color: "#9FB3C8" }}>Current Score (not a probability):</span>
            <span className="font-mono-num" style={{ fontWeight: 700, color: statusConfig.color }}>
              {formatNum(context.score, 4, "Unknown")}
            </span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
            <span style={{ color: "#9FB3C8" }}>P99.5 Threshold:</span>
            <span className="font-mono-num" style={{ fontWeight: 600 }}>
              {formatNum(context.threshold, 4)}
            </span>
          </div>

          {/* Score vs Threshold visual gauge */}
          <div style={{ position: "relative", height: 18, background: "#173046", borderRadius: 6, overflow: "hidden", marginTop: 4 }}>
            <div
              style={{
                width: `${ratioPct}%`,
                height: "100%",
                backgroundColor: statusConfig.color,
                transition: "width 0.2s ease",
              }}
            />
            <div
              title={`Threshold ${formatNum(context.threshold, 4)}`}
              style={{
                position: "absolute",
                left: `${thresholdPct}%`,
                top: 0,
                bottom: 0,
                width: 2,
                backgroundColor: "#FFFFFF",
              }}
            />
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: "#8BA1B6" }}>
            <span>0</span>
            <span>Threshold (1.0×)</span>
            <span>1.5×+</span>
          </div>

          <div style={{ fontSize: 11, color: "#9FB3C8", marginTop: "auto" }}>
            Exceeds threshold now?{" "}
            <strong style={{ color: context.threshold_exceeded ? TOKENS.status.warning : TOKENS.status.normal }}>
              {context.status === "unknown" ? "Unknown" : context.threshold_exceeded ? "YES" : "NO"}
            </strong>
          </div>
        </div>

        {/* 5 & 6: Temporal Persistence Sequence & Decision Reason */}
        <div
          style={{
            background: "#0D1E2D",
            borderRadius: 8,
            padding: 12,
            border: "1px solid rgba(220,228,234,0.1)",
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, color: TOKENS.brand.metro_yellow }}>
            <StatusIcon size={14} color={statusConfig.color} /> 5–6. Persistence &amp; Decision Logic
          </div>

          {/* Persistence streak visual blocks */}
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            {Array.from({ length: context.persistence_k }).map((_, idx) => {
              const filled = context.streak >= idx + 1;
              return (
                <div
                  key={idx}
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
                        ? TOKENS.status.anomaly
                        : TOKENS.status.warning
                      : "#173046",
                    color: filled ? "#102537" : "#8BA1B6",
                    border: "1px solid rgba(220,228,234,0.15)",
                  }}
                >
                  W{idx + 1}
                </div>
              );
            })}
            <span className="font-mono-num" style={{ fontSize: 11, color: "#DCE4EA", minWidth: 52, textAlign: "right" }}>
              {context.streak} / {context.persistence_k}
            </span>
          </div>

          <div style={{ fontSize: 12, color: "#E2E8F0", lineHeight: 1.45 }} data-testid="decision-reason-text">
            {viewMode === "simple" ? context.decision_reason_simple : context.decision_reason_engineering}
          </div>

          {viewMode === "engineering" && (
            <div className="font-mono-num" style={{ fontSize: 10.5, color: "#9FB3C8", marginTop: "auto" }}>
              Model: {modelSpec?.model_id} · Exp: {modelSpec?.experiment_id} · Continuity #{continuityId ?? "—"}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
