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
        <p className="interaction-caption">{tr(locale, "Signed rates on a shared zero-centered scale (bar/min). Deficit measures positive gap below reference on supported pairs.", "Laju bertanda pada skala nol bersama (bar/menit). Defisit mengukur selisih kurang dari referensi pada pasangan terdukung.")}</p>
        {[{label: tr(locale,"Actual","Aktual"), value:actual, color:"var(--ui-cyan)"},{label:tr(locale,"Reference","Referensi"),value:expected,color:"var(--ui-accent-text)"}].map(item=>{
          const half = Math.abs(item.value) / Math.max(Math.abs(actual), Math.abs(expected), 0.001) * 50;
          return <div key={item.label} className="recovery-rate-row"><span>{item.label}</span><span className="correlation-track" aria-label={`${item.label} ${displayNumber(item.value, locale, 4)} bar/min`}><i style={{left:item.value<0?`${50-half}%`:"50%",width:`${half}%`,background:item.color}} /></span><strong className="font-mono-num">{displayNumber(item.value, locale, 4)} bar/min</strong></div>;
        })}
        <p>{tr(locale,"Recorded recovery deficit","Defisit pemulihan tercatat")}: <strong className="font-mono-num">{displayNumber(deficit, locale, 4)} bar/min</strong></p>
        <p className="interaction-caption">{tr(locale, "This compares measured rates against reference expectations and is not a probability or failure diagnosis.", "Ini membandingkan laju terukur terhadap ekspektasi referensi, bukan probabilitas atau diagnosis kerusakan.")}</p>
      </>}
  </section>;
}
