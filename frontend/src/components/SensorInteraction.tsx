import { useExperience } from "../experience";
import { displayNumber, finiteNumber, SENSORS, sensorLabel, tr } from "../display";
import type { ReplayWindowRow } from "../types";

function reading(row: ReplayWindowRow | undefined, key: string) {
  return row ? finiteNumber((row as unknown as Record<string, unknown>)[key]) : null;
}
export function SensorReadings({ row, keys }: { row?: ReplayWindowRow; keys: string[] }) {
  const { locale, role } = useExperience();
  return <div className="interaction-readings" data-testid="confirmed-sensor-readings" data-confirmed-cursor={row?.idx ?? ""}>
    {[...new Set(keys)].map(key => {
      const sensor = SENSORS.find(s => s.key === key);
      const value = reading(row, key);
      return <div className="interaction-reading" key={key}>
        <span>{sensorLabel(key, locale, role === "researcher")}</span>
        <strong className="font-mono-num">{displayNumber(value, locale)} {value !== null && sensor?.unit}</strong>
        <small>{row?.window_end ?? tr(locale, "Waiting for confirmed data", "Menunggu data terkonfirmasi")}</small>
      </div>;
    })}
  </div>;
}
export function SensorRelationships({ primary, secondary, corr, onSelect }: {
  primary: string; secondary: string; corr: Array<Record<string, unknown>>; onSelect: (key: string) => void;
}) {
  const { locale, role } = useExperience();
  const raw = SENSORS.find(s => s.key === primary)?.raw;
  const row = corr.find(item => item.sensor === raw);
  const ranked = SENSORS.filter(s => s.key !== primary).flatMap(sensor => {
    const r = finiteNumber(row?.[sensor.raw]);
    return r !== null && Math.abs(r) <= 1 ? [{ sensor, r }] : [];
  }).sort((a,b) => Math.abs(b.r) - Math.abs(a.r));
  return <section className="card interaction-panel" data-testid="sensor-relationship-explorer">
    <h3>{tr(locale, "Relationships with", "Hubungan dengan")} {sensorLabel(primary, locale, role === "researcher")}</h3>
    <p className="interaction-caption">{tr(locale, "Training-only Pearson correlation. Select a sensor to compare its recorded history. Correlation is not causation.", "Korelasi Pearson hanya dari data training. Pilih sensor untuk membandingkan riwayatnya. Korelasi bukan sebab-akibat.")}</p>
    {ranked.length ? <div className="relationship-list">{ranked.map(({sensor,r}) => <button type="button" key={sensor.key} className="relationship-row" aria-pressed={secondary === sensor.key} onClick={() => onSelect(sensor.key)}>
      <span>{sensorLabel(sensor.key, locale, role === "researcher")}</span>
      <span className="correlation-track" aria-hidden="true"><i style={{ left: r < 0 ? `${50 - Math.abs(r)*50}%` : "50%", width: `${Math.abs(r)*50}%`, background: r < 0 ? "var(--ui-cyan)" : "var(--ui-status-anomaly)" }} /></span>
      <strong className="font-mono-num">{displayNumber(r, locale, 3)}</strong>
    </button>)}</div> : <p className="interaction-caption">{tr(locale, "Reference data unavailable", "Data referensi tidak tersedia")}</p>}
  </section>;
}
