import { useTheme, chartInk } from "../theme";
import { AlertCircle, AlertTriangle, CheckCircle2, HelpCircle, Zap } from "lucide-react";
import { TOKENS } from "../tokens";

export function DetectionBadge({ status, simple = false }: { status?: string; simple?: boolean }) {
  const { palette } = useTheme();
  const map: Record<
    string,
    { label: string; simpleLabel: string; color: string; bg: string; Icon: typeof CheckCircle2 }
  > = {
    no_alarm: {
      label: "No Active Alarm (Not Verified Healthy)",
      simpleLabel: "No Active Alarm (Not Guaranteed Healthy)",
      color: palette.normal,
      bg: "rgba(22, 168, 121, 0.16)",
      Icon: CheckCircle2,
    },
    warning: {
      label: "Threshold Exceeded (Pending Persistence)",
      simpleLabel: "Threshold Exceeded (Waiting Confirmation)",
      color: palette.warning,
      bg: "rgba(242, 140, 40, 0.18)",
      Icon: AlertTriangle,
    },
    anomaly: {
      label: "Active Anomaly Alarm (Persistent)",
      simpleLabel: "Active Anomaly Alarm",
      color: palette.anomaly,
      bg: "rgba(229, 72, 77, 0.22)",
      Icon: AlertCircle,
    },
    unknown: {
      label: "Unknown (Unsupported Recovery Window)",
      simpleLabel: "Unknown (Insufficient Data)",
      color: palette.unknown,
      bg: "rgba(148, 163, 184, 0.20)",
      Icon: HelpCircle,
    },
  };
  const cfg = map[status ?? "unknown"] ?? map.unknown;
  const Icon = cfg.Icon;
  return (
    <span
      className="badge"
      data-testid="detection-status-badge"
      style={{
        color: cfg.color,
        backgroundColor: cfg.bg,
        border: `1px solid ${cfg.color}66`,
      }}
    >
      <Icon size={13} />
      {simple ? cfg.simpleLabel : cfg.label}
    </span>
  );
}

export function OperatingStateBadge({ state }: { state?: string }) {
  const { palette } = useTheme();
  const st = state ?? "unknown";
  const color = chartInk(TOKENS.state[st] ?? palette.unknown, palette);
  return (
    <span
      className="badge"
      data-testid="operating-state-badge"
      style={{
        color,
        backgroundColor: "var(--ui-control)",
        border: `1px solid ${color}66`,
      }}
    >
      <Zap size={12} />
      STATE: {st.toUpperCase()}
    </span>
  );
}
