import { useExperience } from "../experience";
import { displayNumber, finiteNumber, tr } from "../display";
import type { ReplayWindowRow, ModelSpec } from "../types";

/** Signed values are plotted on a common zero-centered scale, not as percentages of health. */
export function RecoveryEvidence({ row, spec }: { row: ReplayWindowRow; spec: ModelSpec }) {
  const { locale } = useExperience();
  if (spec.recovery_family === "none") return null;
  const actual = finiteNumber(row.active_actual_rate);
  const expected = finiteNumber(row.active_expected_rate);
  const deficit = finiteNumber(row.active_recovery_deficit);
  const valid = row.known !== false && row.detection_status !== "unknown" &&
    row.active_recovery_family === spec.recovery_family &&
    typeof row.active_supported_pairs === "number" && row.active_supported_pairs > 0 &&
    actual !== null && expected !== null && deficit !== null;
  return <section className="interaction-panel recovery-evidence" data-testid="recovery-rate-comparison" data-supported={valid}>
    <h3>{tr(locale, "Actual vs reference at this observation", "Aktual vs referensi pada observasi ini")}</h3>
    {!valid || actual === null || expected === null || deficit === null ?
      <p className="interaction-caption">{tr(locale, "Comparable reference evidence unavailable for this observation.", "Bukti referensi yang dapat dibandingkan tidak tersedia pada observasi ini.")}</p> :
      <>
        <p className="interaction-caption">{tr(locale, "Signed rates · shared zero-centered scale · bar/min. Deficit is the mean of max(0, expected − actual) across supported reference pairs.", "Laju bertanda · skala bersama berpusat di nol · bar/menit. Defisit adalah rata-rata max(0, ekspektasi − aktual) pada pasangan referensi yang didukung.")}</p>
        {[{label: tr(locale,"Actual","Aktual"), value:actual, color:"var(--ui-cyan)"},{label:tr(locale,"Reference","Referensi"),value:expected,color:"var(--ui-accent-text)"}].map(item=>{
          const half = Math.abs(item.value) / Math.max(Math.abs(actual), Math.abs(expected), 0.001) * 50;
          return <div key={item.label} className="recovery-rate-row"><span>{item.label}</span><span className="correlation-track" aria-label={`${item.label} ${displayNumber(item.value, locale, 4)} bar/min`}><i style={{left:item.value<0?`${50-half}%`:"50%",width:`${half}%`,background:item.color}} /></span><strong className="font-mono-num">{displayNumber(item.value, locale, 4)} bar/min</strong></div>;
        })}
        <p>{tr(locale,"Recorded recovery deficit","Defisit pemulihan tercatat")}: <strong className="font-mono-num">{displayNumber(deficit, locale, 4)} bar/min</strong></p>
        <p className="interaction-caption">{tr(locale,"Actual-rate aggregation may include all qualifying pairs; reference rate and deficit use supported pairs only. This is evidence, not a diagnosis or probability.","Agregat laju aktual dapat mencakup semua pasangan yang memenuhi syarat; laju referensi dan defisit hanya memakai pasangan yang didukung. Ini bukti, bukan diagnosis atau probabilitas.")}</p>
      </>}
  </section>;
}
