import { AlertCircle, AlertTriangle, CheckCircle2, Gauge, HelpCircle, Thermometer, Zap } from "lucide-react";
import { useExperience } from "../experience";
import { displayNumber, tr } from "../display";
import type { ReplaySliceResponse } from "../types";

interface Props {
  replay?: ReplaySliceResponse;
  syncing: boolean;
  pending?: boolean;
  failed?: boolean;
}

/** The persona layer only explains the confirmed API decision. It never recomputes alarms. */
export function RoleDecisionSummary({ replay, syncing, pending = false, failed = false }: Props) {
  const { role, locale } = useExperience();
  if (role === "researcher") return null;
  if (syncing || !replay) {
    return <section className="card role-evidence" data-testid="role-summary" aria-live="polite">
      <HelpCircle size={20} /> {failed
        ? tr(locale, "Replay request failed while awaiting initial historical observation.", "Permintaan replay gagal saat menunggu observasi historis awal.")
        : tr(locale, "Waiting for a confirmed historical observation.", "Menunggu observasi historis yang terkonfirmasi.")}
    </section>;
  }
  const { current, decision_context: decision } = replay;
  const statuses = {
    anomaly: { icon: AlertCircle, label: tr(locale, "Active anomaly alarm", "Alarm anomali aktif"), action: tr(locale, "Inspect the recorded sensor evidence and the first alarm before deciding on further inspection.", "Telusuri bukti sensor dan alarm pertama sebelum menentukan pemeriksaan lanjutan.") },
    warning: { icon: AlertTriangle, label: tr(locale, "Deviation awaiting confirmation", "Penyimpangan menunggu konfirmasi"), action: tr(locale, "Inspect the deviation and its sequence of observations.", "Periksa penyimpangan dan rangkaian observasinya.") },
    no_alarm: { icon: CheckCircle2, label: tr(locale, "No active alarm", "Tidak ada alarm aktif"), action: tr(locale, "Review the recorded condition if needed. No alarm does not establish asset health.", "Tinjau kondisi tercatat bila diperlukan. Tidak ada alarm bukan jaminan aset sehat.") },
    unknown: { icon: HelpCircle, label: tr(locale, "Model evidence unavailable", "Bukti model tidak tersedia"), action: tr(locale, "Check data availability and reference support before interpreting the result.", "Periksa ketersediaan data dan dukungan referensi sebelum menafsirkan hasil.") },
  } as const;
  const status = statuses[decision.status];
  const Icon = status.icon;
  const readings = [
    { icon: Gauge, label: tr(locale, "Mean reservoir pressure", "Tekanan rata-rata reservoir"), value: current.Reservoirs_mean, unit: "bar" },
    { icon: Zap, label: tr(locale, "Mean motor current", "Arus rata-rata motor"), value: current.Motor_current_mean, unit: "A" },
    { icon: Thermometer, label: tr(locale, "Mean oil temperature", "Temperatur rata-rata oli"), value: current.Oil_temperature_mean, unit: "°C" },
  ];
  return <section className={`card role-evidence role-status-${decision.status}`} data-testid="role-summary" data-status={decision.status}>
    <div className="role-evidence-heading">
      <Icon size={25} aria-hidden="true" />
      <div>
        <div className="eyebrow">{role === "supervisor" ? tr(locale, "INSPECTION PRIORITY", "PRIORITAS PEMERIKSAAN") : tr(locale, "CURRENT OBSERVATION", "OBSERVASI SAAT INI")}</div>
        <h2>{status.label}</h2>
        <p>{role === "supervisor" ? status.action : tr(locale, "Inferred operating state:", "Kondisi operasi hasil inferensi:") + " " + decision.operating_state.toUpperCase()}</p>
      </div>
    </div>
    {role === "engineer" && <div className="role-reading-grid">
      {readings.map(({ icon: ReadingIcon, label, value, unit }) => <div className="role-reading" key={label}>
        <ReadingIcon size={17} aria-hidden="true" /><span>{label}</span>
        <strong className="font-mono-num">{displayNumber(value, locale)} <small>{unit}</small></strong>
      </div>)}
    </div>}
    <p className="role-evidence-note">{tr(locale, "Historical evidence only · not a diagnosis or operational safety instruction.", "Bukti historis · bukan diagnosis atau instruksi keselamatan operasional.")}</p>
  </section>;
}
