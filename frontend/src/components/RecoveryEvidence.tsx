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
    <h3>{tr(locale, "Pressure recovery comparison", "Perbandingan pemulihan tekanan")}</h3>
    {!valid || actual === null || expected === null || deficit === null ?
      <p className="interaction-caption">{tr(locale, "Comparable reference evidence unavailable for this observation.", "Bukti referensi yang dapat dibandingkan tidak tersedia pada observasi ini.")}</p> :
      <>
        <p className="interaction-caption">{tr(locale, "Signed rates · shared zero-centered scale · bar/min", "Laju bertanda · skala bersama berpusat di nol · bar/menit")}</p>
        {[{label: tr(locale,"Actual","Aktual"), value:actual, color:"var(--ui-cyan)"},{label:tr(locale,"Reference","Referensi"),value:expected,color:"var(--ui-accent-text)"}].map(item=>{
          const half = Math.abs(item.value) / Math.max(Math.abs(actual), Math.abs(expected), 0.001) * 50;
          return <div key={item.label} className="recovery-rate-row"><span>{item.label}</span><span className="correlation-track"><i style={{left:item.value<0?`${50-half}%`:"50%",width:`${half}%`,background:item.color}} /></span><strong className="font-mono-num">{displayNumber(item.value, locale, 4)}</strong></div>;
        })}
        <p>{tr(locale,"Recorded recovery deficit","Defisit pemulihan tercatat")}: <strong className="font-mono-num">{displayNumber(deficit, locale, 4)} bar/min</strong></p>
        <p className="interaction-caption">{tr(locale,"This compares the active model's recovery evidence, not a diagnosis or probability.","Ini membandingkan bukti pemulihan model aktif, bukan diagnosis atau probabilitas.")}</p>
      </>}
  </section>;
}
