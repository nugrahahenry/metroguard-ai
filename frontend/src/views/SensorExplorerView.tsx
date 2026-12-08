import { SensorReadings, SensorRelationships } from "../components/SensorInteraction";
import { useEffect, useMemo, useRef, useState } from "react";
import { Activity, BarChart2, Flame, LineChart, SlidersHorizontal, Waypoints } from "lucide-react";
import { api } from "../api";
import type { ReplayWindowRow } from "../types";
import { PlotlyChart, buildGapAwareSeries } from "../components/PlotlyChart";
import { ViewHeader } from "../components/ViewHeader";
import { TOKENS } from "../tokens";
import { useExperience } from "../experience";
import { modelLabel, displayNumber, finiteNumber, sensorLabel, SENSORS, tr } from "../display";
import type { ModelSpec, ReplaySyncState } from "../types";

interface SensorSnapshot {
  cursorIdx: number;
  maxIdx: number;
  series: ReplayWindowRow[];
  describe: Array<Record<string, unknown>>;
  corr: Array<Record<string, unknown>>;
}

const ANALOG_SENSORS = SENSORS.filter((sensor) => sensor.unit !== "0–1");
type SensorTab = "history" | "relationships" | "reference";

/** Read the actual aggregated field; never fabricate a value for missing telemetry. */
function extractSensor(row: ReplayWindowRow, key: string): number | null {
  return finiteNumber((row as unknown as Record<string, unknown>)[key]);
}

interface SensorExplorerViewProps {
  cursorIdx: number;
  activeModel?: string;
  activeSpec?: ModelSpec;
  replaySyncState?: ReplaySyncState;
  sensorTab?: SensorTab;
  onSensorTabChange?: (tab: SensorTab) => void;
  sensorA?: string;
  onSensorAChange?: (sensorKey: string) => void;
  sensorB?: string;
  onSensorBChange?: (sensorKey: string) => void;
}

export function SensorExplorerView({
  cursorIdx,
  activeModel,
  activeSpec,
  replaySyncState,
  sensorTab: controlledTab,
  onSensorTabChange,
  sensorA: controlledA,
  onSensorAChange,
  sensorB: controlledB,
  onSensorBChange,
}: SensorExplorerViewProps) {
  const { role, locale } = useExperience();
  const technical = role === "researcher";
  const [localTab, setLocalTab] = useState<SensorTab>("history");
  const [localA, setLocalA] = useState("Reservoirs_mean");
  const [localB, setLocalB] = useState("Motor_current_mean");
  const sensorTab = controlledTab ?? localTab;
  const setSensorTab = onSensorTabChange ?? setLocalTab;
  const sensorA = controlledA ?? localA;
  const setSensorA = onSensorAChange ?? setLocalA;
  const sensorB = controlledB ?? localB;
  const setSensorB = onSensorBChange ?? setLocalB;
  const [snapshot, setSnapshot] = useState<SensorSnapshot | null>(null);
  const [reference, setReference] = useState<{ describe: Array<Record<string, unknown>>; corr: Array<Record<string, unknown>> } | null>(null);
  const referenceLoaded = useRef(false);
  const [loading, setLoading] = useState(false);
  const [failedCursor, setFailedCursor] = useState<number | null>(null);
  const sequence = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    const request = ++sequence.current;
    setLoading(true);
    setFailedCursor(null);
    api.sensorsSlice(cursorIdx, 360, controller.signal)
      .then((response) => {
        if (controller.signal.aborted || request !== sequence.current) return;
        const responseMaxIdx = response.max_idx ?? response.cursor_idx;
        const expectedCursor = Math.min(cursorIdx, responseMaxIdx);
        if (response.cursor_idx !== expectedCursor) {
          setFailedCursor(cursorIdx);
          setLoading(false);
          return;
        }
        if (!referenceLoaded.current) {
          referenceLoaded.current = true;
          setReference({ describe: response.sensor_describe, corr: response.sensor_correlation });
        }
        setSnapshot({ cursorIdx: response.cursor_idx, maxIdx: responseMaxIdx, series: response.series,
          describe: response.sensor_describe, corr: response.sensor_correlation });
        setLoading(false);
      })
      .catch((error) => {
        if (controller.signal.aborted || error?.name === "AbortError" || request !== sequence.current) return;
        setFailedCursor(cursorIdx);
        setLoading(false);
      });
    return () => controller.abort();
  }, [cursorIdx]);

  const isConfirmed = Boolean(snapshot && snapshot.cursorIdx === Math.min(cursorIdx, snapshot.maxIdx) && failedCursor !== cursorIdx);
  // Keep the last confirmed telemetry slice mounted while a newer cursor is pending.
  // Only the confirmed cursor may populate the current-readout card.
  const series = snapshot?.series ?? [];
  // These summaries are training-only, independent of the replay cursor.
  const describe = reference?.describe ?? snapshot?.describe ?? [];
  const corr = reference?.corr ?? snapshot?.corr ?? [];
  const corrNames = corr.map((row) => String(row.sensor));
  const corrZ = corr.map((row) => corrNames.map((key) => finiteNumber(row[key])));
  const a = SENSORS.find((sensor) => sensor.key === sensorA)!;
  const b = SENSORS.find((sensor) => sensor.key === sensorB)!;
  const labelA = `${sensorLabel(a.key, locale, technical)} (${a.unit})`;
  const labelB = `${sensorLabel(b.key, locale, technical)} (${b.unit})`;
  const sA = useMemo(() => buildGapAwareSeries(series, (row) => extractSensor(row, sensorA)), [series, sensorA]);
  const sB = useMemo(() => buildGapAwareSeries(series, (row) => extractSensor(row, sensorB)), [series, sensorB]);
  // Only the last row of the confirmed causal slice may identify the current observation.
  const currentRow = isConfirmed && series.length && series[series.length - 1].idx === cursorIdx
    ? series[series.length - 1] : undefined;
  const status = failedCursor === cursorIdx
    ? tr(locale, "Sensor observations unavailable", "Observasi sensor tidak tersedia")
    : loading && snapshot
      ? `${tr(locale, "Last confirmed observations", "Observasi terakhir terkonfirmasi")}: obs ${snapshot.cursorIdx} · ${tr(locale, "refresh pending", "menunggu pembaruan")}`
      : loading || !isConfirmed
      ? tr(locale, "Synchronizing observations…", "Menyelaraskan observasi…")
      : series.length ? tr(locale, "Confirmed historical observations", "Observasi historis terkonfirmasi")
        : tr(locale, "No observations available", "Tidak ada observasi tersedia");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <ViewHeader
        icon={Activity}
        eyebrow={tr(locale, "SENSOR EVIDENCE", "BUKTI SENSOR")}
        title={tr(locale, "Sensor explorer", "Eksplorasi sensor")}
        description={tr(locale, "Compare recorded measurements up to the selected time. Breaks in the lines indicate missing observation continuity.", "Bandingkan pengukuran tercatat hingga waktu terpilih. Garis terputus menandakan kontinuitas observasi yang terputus.")}
        context={
          activeSpec || activeModel
            ? `${modelLabel(activeSpec, role, locale)} · obs ${cursorIdx} · ${tr(locale, "Up to 360 observed windows", "Hingga 360 window observasi")}`
            : tr(locale, "Up to 360 observed windows · historical replay", "Hingga 360 window observasi · replay historis")
        }
      />
      <div className="sensor-investigation-context" data-testid="sensor-investigation-context" data-active-model={activeModel ?? ""} data-cursor-idx={cursorIdx} data-replay-sync={replaySyncState ?? ""} style={{ display: "none" }} />
      <nav className="card sensor-subview-nav" aria-label={tr(locale, "Sensor evidence views", "Tampilan bukti sensor")}>
        {([
          ["history", tr(locale, "Sensor history", "Riwayat sensor"), LineChart],
          ["relationships", tr(locale, "Sensor relationships", "Hubungan sensor"), Waypoints],
          ["reference", tr(locale, "Reference statistics", "Statistik referensi"), SlidersHorizontal],
        ] as Array<[SensorTab, string, typeof LineChart]>).map(([id, label, TabIcon]) => (
          <button key={id} type="button" className={`btn ${sensorTab === id ? "btn-primary" : ""}`} aria-pressed={sensorTab === id} onClick={() => setSensorTab(id)}>
            <TabIcon size={14} />
            {label}
          </button>
        ))}
      </nav>

      {sensorTab === "history" && <section className="card" data-testid="sensor-history" data-sync-state={failedCursor === cursorIdx ? "failed" : isConfirmed ? (series.length ? "confirmed" : "unavailable") : snapshot ? "pending" : "initial"} data-confirmed-cursor={snapshot?.cursorIdx ?? ""} data-requested-cursor={cursorIdx}>
        <div className="card-title">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
            <LineChart size={15} color="var(--ui-cyan)" />
            {tr(locale, "Sensor history", "Riwayat sensor")}
          </span>
          <div className="sensor-selector-group">
            {[{ key: "primary", selected: sensorA, set: setSensorA }, { key: "secondary", selected: sensorB, set: setSensorB }].map(({ key, selected, set }) => (
              <select key={key} className="ctrl-select" value={selected}
                aria-label={key === "primary" ? tr(locale, "Primary sensor", "Sensor utama") : tr(locale, "Secondary sensor", "Sensor pembanding")}
                data-testid={`sensor-${key}-select`} onChange={(event) => set(event.target.value)}>
                {SENSORS.map((sensor) => <option key={sensor.key} value={sensor.key}>
                  {sensorLabel(sensor.key, locale, technical)} ({sensor.unit})
                </option>)}
              </select>
            ))}
          </div>
        </div>
        <p className="sensor-method-note" role="status">{status}</p>
        <p className="sensor-method-note">{tr(locale,
          "Values summarize 60-second windows. Digital means show the fraction of samples in state 1; the low-pressure maximum indicates whether state 1 occurred. Different axes have different units and scales.",
          "Nilai merangkum window 60 detik. Rata-rata sinyal digital menunjukkan proporsi sampel bernilai 1; maksimum sinyal tekanan rendah menunjukkan apakah nilai 1 pernah muncul. Kedua sumbu memiliki satuan dan skala berbeda.")}</p>
        <SensorReadings row={currentRow} keys={[sensorA, sensorB]} />
        <PlotlyChart height={330} config={{ scrollZoom: true }} data={[
          { x: sA.x, y: sA.y, name: labelA, type: "scatter", mode: "lines", connectgaps: false, line: { color: TOKENS.brand.telemetry_cyan, width: 2 } },
          { x: sB.x, y: sB.y, name: labelB, yaxis: "y2", type: "scatter", mode: "lines", connectgaps: false, line: { color: TOKENS.brand.metro_yellow, width: 1.6 } },
        ]} layout={{ hovermode: "x unified", uirevision: `${sensorA}:${sensorB}`,
          shapes: currentRow ? [{ type: "line", x0: currentRow.window_end, x1: currentRow.window_end, y0: 0, y1: 1, xref: "x", yref: "paper", line: { color: TOKENS.brand.metro_yellow, width: 1.5, dash: "dot" } }] : [],
          xaxis: { showspikes: true, spikemode: "across", spikesnap: "cursor" },
          yaxis: { title: labelA }, yaxis2: { title: labelB, overlaying: "y", side: "right", gridcolor: "rgba(0,0,0,0)" }, margin: { t: 36, r: 76, b: 42, l: 76 } }} />
      </section>}

      {sensorTab === "relationships" && <section className="grid-2" data-testid="sensor-relationships-view">
          <section className="card">
            <div className="card-title">
              <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                <Waypoints size={15} color="var(--ui-cyan)" />
                {tr(locale, "Sensor relationships", "Hubungan antar sensor")}
              </span>
            </div>
            <p className="sensor-method-note">{tr(locale, "Computed from training observations only. Correlation is a relationship signal, not causation or current replay telemetry.", "Dihitung hanya dari observasi training. Korelasi adalah sinyal hubungan, bukan sebab-akibat atau telemetri replay saat ini.")}</p>
            <SensorRelationships primary={sensorA} secondary={sensorB} corr={corr} onSelect={setSensorB} />
          </section>
          <section className="card">
            <div className="card-title">
              <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                <Flame size={15} color="var(--ui-accent-text)" />
                {tr(locale, "Correlation heatmap", "Heatmap korelasi")}
              </span>
            </div>
            {technical && <p className="sensor-method-note">Pearson · Phase 1.4 · training only · 15 sensors</p>}
            {corr.length ? <PlotlyChart height={470} data={[{
              z: corrZ, x: corrNames.map((key) => sensorLabel(key, locale, technical)), y: corrNames.map((key) => sensorLabel(key, locale, technical)),
              type: "heatmap", zmin: -1, zmax: 1, hoverongaps: false,
              colorscale: [[0, "#2166AC"], [0.5, "#173046"], [1, "#E5484D"]],
              colorbar: { title: { text: "r" } },
            }]} layout={{ margin: { t: 16, r: 24, b: 150, l: 170 }, xaxis: { tickangle: -55, automargin: true }, yaxis: { automargin: true } }} />
            : <p className="sensor-method-note">{tr(locale, "Reference correlations unavailable", "Korelasi referensi tidak tersedia")}</p>}
          </section>
      </section>}

      {sensorTab === "reference" && <section className="card" style={{ overflowX: "auto" }} data-testid="sensor-reference-view">
        <div className="card-title"><span>{tr(locale, "Reference sensor statistics", "Statistik sensor referensi")}</span></div>
        <p className="sensor-method-note">{tr(locale, "Static training-only statistics. These tables are independent of the confirmed replay cursor and do not fabricate a current distribution.", "Statistik statis dari data training. Tabel ini tidak bergantung pada cursor replay terkonfirmasi dan tidak membuat distribusi saat ini.")}</p>
        {technical && <p className="sensor-method-note">Phase 1.4 · 450,279 training raw readings</p>}
        <table className="data-table">
          <thead><tr><th>{tr(locale, "Statistic", "Statistik")}</th>{ANALOG_SENSORS.map((sensor) => <th key={sensor.raw} title={sensorLabel(sensor.raw, locale, true)}>{technical ? sensor.raw : sensor.label[locale]}</th>)}</tr></thead>
          <tbody>{describe.map((row, i) => <tr key={i}>
            <td>{String(row.stat)}</td>{ANALOG_SENSORS.map((sensor) => <td key={sensor.raw} className="font-mono-num">{displayNumber(row[sensor.raw], locale)}</td>)}
          </tr>)}</tbody>
        </table>
      </section>}
    </div>
  );
}
