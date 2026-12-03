import { useEffect, useRef, useState } from "react";
import { Activity } from "lucide-react";
import { api } from "../api";
import { ReplayWindowRow } from "../types";
import { PlotlyChart, buildGapAwareSeries } from "../components/PlotlyChart";
import { TOKENS } from "../tokens";
import { formatNum } from "../utils";
import { ViewHeader } from "../components/ViewHeader";

const SENSOR_OPTIONS = [
  { key: "Reservoirs_mean", label: "Reservoirs (bar)" },
  { key: "TP2_mean", label: "TP2 Compressor Pressure (bar)" },
  { key: "TP3_mean", label: "TP3 Panel Pressure (bar)" },
  { key: "H1_mean", label: "H1 Separator Drop (bar)" },
  { key: "DV_pressure_mean", label: "DV_pressure (bar)" },
  { key: "Oil_temperature_mean", label: "Oil_temperature (°C)" },
  { key: "Motor_current_mean", label: "Motor_current (A)" },
  { key: "COMP_mean", label: "COMP (digital mean)" },
  { key: "DV_eletric_mean", label: "DV_eletric (digital mean)" },
  { key: "Towers_mean", label: "Towers (digital mean)" },
  { key: "MPG_mean", label: "MPG (digital mean)" },
  { key: "LPS_max", label: "LPS_max (<7 bar)" },
  { key: "Pressure_switch_mean", label: "Pressure_switch (digital mean)" },
  { key: "Oil_level_mean", label: "Oil_level (digital mean)" },
  { key: "Caudal_impulses_mean", label: "Caudal_impulses (digital mean)" },
];

export function SensorExplorerView({ cursorIdx }: { cursorIdx: number }) {
  const [sensorA, setSensorA] = useState("Reservoirs_mean");
  const [sensorB, setSensorB] = useState("Motor_current_mean");
  const [confirmedPayload, setConfirmedPayload] = useState<{
    cursorIdx: number;
    series: ReplayWindowRow[];
    describe: Array<Record<string, unknown>>;
    corr: Array<Record<string, unknown>>;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const seqRef = useRef<number>(0);

  useEffect(() => {
    const controller = new AbortController();
    const mySeq = ++seqRef.current;
    setLoading(true);
    api
      .sensorsSlice(cursorIdx, 360, controller.signal)
      .then((res) => {
        if (mySeq !== seqRef.current) return;
        setConfirmedPayload({
          cursorIdx: res.cursor_idx,
          series: res.series,
          describe: res.sensor_describe,
          corr: res.sensor_correlation,
        });
        setLoading(false);
      })
      .catch((err) => {
        if (err?.name === "AbortError") return;
        if (mySeq === seqRef.current) setLoading(false);
      });
    return () => controller.abort();
  }, [cursorIdx]);

  const isSynced = Boolean(confirmedPayload && confirmedPayload.cursorIdx === cursorIdx);
  const series = isSynced && confirmedPayload ? confirmedPayload.series : [];
  const describe = confirmedPayload?.describe ?? [];
  const corr = confirmedPayload?.corr ?? [];

  const extractSensor = (r: ReplayWindowRow, key: string): number | null => {
    const v = (r as unknown as Record<string, unknown>)[key];
    return typeof v === "number" && Number.isFinite(v) ? v : null;
  };

  const sA = buildGapAwareSeries(series, (r) => extractSensor(r, sensorA));
  const sB = buildGapAwareSeries(series, (r) => extractSensor(r, sensorB));

  const corrNames = corr.map((r) => String(r.sensor));
  const corrZ = corr.map((r) => corrNames.map((col) => Number(r[col] ?? 0)));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <ViewHeader
        icon={Activity}
        eyebrow="05 / SENSOR EVIDENCE"
        title="Sensor explorer"
        description="Compare causal telemetry signals around the active replay cursor without interpolating across observed-data gaps."
        context="Trailing 360 observed windows · gap-aware plots"
      />
      <div className="card">
        <div className="card-title">
          <span>
            Causal Sensor Explorer (Trailing 360 obs windows up to Replay Cursor){" "}
            {loading ? "· Syncing..." : ""}
          </span>
          <div style={{ display: "flex", gap: 8 }}>
            <select className="ctrl-select" value={sensorA} onChange={(e) => setSensorA(e.target.value)}>
              {SENSOR_OPTIONS.map((o) => (
                <option key={o.key} value={o.key}>
                  Primary: {o.label}
                </option>
              ))}
            </select>
            <select className="ctrl-select" value={sensorB} onChange={(e) => setSensorB(e.target.value)}>
              {SENSOR_OPTIONS.map((o) => (
                <option key={o.key} value={o.key}>
                  Secondary: {o.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <PlotlyChart
          height={330}
          data={[
            {
              x: sA.x,
              y: sA.y,
              name: sensorA,
              type: "scatter",
              mode: "lines",
              connectgaps: false,
              line: { color: TOKENS.brand.telemetry_cyan, width: 2 },
            },
            {
              x: sB.x,
              y: sB.y,
              name: sensorB,
              yaxis: "y2",
              type: "scatter",
              mode: "lines",
              connectgaps: false,
              line: { color: TOKENS.brand.metro_yellow, width: 1.6 },
            },
          ]}
          layout={{
            yaxis: { title: sensorA },
            yaxis2: { title: sensorB, overlaying: "y", side: "right", gridcolor: "rgba(0,0,0,0)" },
          }}
        />
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-title">
            <span>Training-Only 15-Sensor Pearson Correlation (Phase 1.4)</span>
          </div>
          <PlotlyChart
            height={380}
            data={[
              {
                z: corrZ,
                x: corrNames,
                y: corrNames,
                type: "heatmap",
                zmin: -1,
                zmax: 1,
                colorscale: [
                  [0, "#2166AC"],
                  [0.5, "#173046"],
                  [1, "#E5484D"],
                ],
              },
            ]}
            layout={{ margin: { t: 16, r: 16, b: 90, l: 100 } }}
          />
        </div>

        <div className="card" style={{ overflowX: "auto" }}>
          <div className="card-title">
            <span>Training-Only Sensor Summary (450,279 Raw Readings)</span>
          </div>
          <table className="data-table">
            <thead>
              <tr>
                <th>Stat</th>
                <th>TP2</th>
                <th>TP3</th>
                <th>H1</th>
                <th>DV_pres</th>
                <th>Reservoirs</th>
                <th>Oil_temp</th>
                <th>Motor_I</th>
              </tr>
            </thead>
            <tbody>
              {describe.map((r, i) => (
                <tr key={i}>
                  <td style={{ fontWeight: 600 }}>{String(r.stat)}</td>
                  {["TP2", "TP3", "H1", "DV_pressure", "Reservoirs", "Oil_temperature", "Motor_current"].map((col) => (
                    <td key={col} className="font-mono-num">
                      {formatNum(r[col] as number | null, 2)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
