import { TOKENS } from "../tokens";

export function DetectionBadge({ status }: { status?: string }) {
  const map: Record<string, { label: string; color: string; bg: string }> = {
    no_alarm: {
      label: "No Alarm (Not Verified Healthy)",
      color: TOKENS.status.normal,
      bg: "rgba(22, 168, 121, 0.16)",
    },
    warning: {
      label: "Warning (Raw > Threshold, Persistence < k)",
      color: TOKENS.status.warning,
      bg: "rgba(242, 140, 40, 0.18)",
    },
    anomaly: {
      label: "Anomaly Alarm (Persistent)",
      color: TOKENS.status.anomaly,
      bg: "rgba(229, 72, 77, 0.22)",
    },
    unknown: {
      label: "Unknown (No Recovery Support)",
      color: TOKENS.status.unknown,
      bg: "rgba(148, 163, 184, 0.20)",
    },
  };
  const cfg = map[status ?? "unknown"] ?? map.unknown;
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
      <span style={{ width: 8, height: 8, borderRadius: "50%", backgroundColor: cfg.color }} />
      {cfg.label}
    </span>
  );
}

export function OperatingStateBadge({ state }: { state?: string }) {
  const st = state ?? "unknown";
  const color = TOKENS.state[st] ?? TOKENS.status.unknown;
  return (
    <span
      className="badge"
      data-testid="operating-state-badge"
      style={{
        color,
        backgroundColor: "rgba(53, 70, 84, 0.55)",
        border: `1px solid ${color}66`,
      }}
    >
      STATE: {st.toUpperCase()}
    </span>
  );
}
