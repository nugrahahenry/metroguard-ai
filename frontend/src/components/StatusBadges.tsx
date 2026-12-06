import { useExperience } from "../experience";
import { tr } from "../display";
import { useTheme, chartInk } from "../theme";
import { AlertCircle, AlertTriangle, CheckCircle2, HelpCircle, Zap } from "lucide-react";
import { TOKENS } from "../tokens";

export function DetectionBadge({ status, simple = false }: { status?: string; simple?: boolean }) {
  const { palette } = useTheme();
  const { locale } = useExperience();
  const map: Record<
    string,
    { label: string; simpleLabel: string; color: string; bg: string; Icon: typeof CheckCircle2 }
  > = {
    no_alarm: {
      label: tr(locale, "No Active Alarm (Not Verified Healthy)", "Tidak ada alarm aktif (bukan bukti sehat)"),
      simpleLabel: tr(locale, "No Active Alarm (Not Guaranteed Healthy)", "Tidak ada alarm aktif (bukan jaminan sehat)"),
      color: palette.normal,
      bg: "rgba(22, 168, 121, 0.16)",
      Icon: CheckCircle2,
    },
    warning: {
      label: tr(locale, "Threshold Exceeded (Pending Persistence)", "Ambang terlampaui (menunggu persistensi)"),
      simpleLabel: tr(locale, "Threshold Exceeded (Waiting Confirmation)", "Penyimpangan menunggu konfirmasi"),
      color: palette.warning,
      bg: "rgba(242, 140, 40, 0.18)",
      Icon: AlertTriangle,
    },
    anomaly: {
      label: tr(locale, "Active Anomaly Alarm (Persistent)", "Alarm anomali aktif (persisten)"),
      simpleLabel: tr(locale, "Active Anomaly Alarm", "Alarm anomali aktif"),
      color: palette.anomaly,
      bg: "rgba(229, 72, 77, 0.22)",
      Icon: AlertCircle,
    },
    unknown: {
      label: tr(locale, "Unknown (Unsupported Recovery Window)", "Tidak diketahui (referensi tidak mendukung)"),
      simpleLabel: tr(locale, "Unknown (Insufficient Data)", "Tidak diketahui (data tidak cukup)"),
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
  const { locale } = useExperience();
  const st = state ?? "unknown";
  const stateLabel: Record<string,string> = { off: "Mati", offloaded: "Tanpa beban", loaded: "Berbeban", starting: "Mulai bekerja", unknown: "Tidak diketahui" };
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
      {tr(locale, "STATE", "KONDISI")}: {locale === "id" ? stateLabel[st] ?? stateLabel.unknown : st.toUpperCase()}
    </span>
  );
}
