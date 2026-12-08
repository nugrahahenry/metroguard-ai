import { useExperience } from "../experience";
import { tr } from "../display";
import { useEffect, useRef, useState } from "react";
import { Play, Search } from "lucide-react";
import { api } from "../api";
import { EventSummary, ReplayWindowRow } from "../types";
import { FALLBACK_MODEL_META, TOKENS } from "../tokens";
import { PlotlyChart, buildGapAwareSeries } from "../components/PlotlyChart";
import { formatNum, formatPct } from "../utils";
import { ViewHeader } from "../components/ViewHeader";

export function EventInvestigationView({
  events,
  activeModel,
  selectedEvent: controlledEvent,
  onSelectEvent,
  compareMode: controlledCompareMode,
  onCompareModeChange,
  onLoadInReplay,
  onJumpToFirstAlarm,
  onOpenRecovery,
  onOpenSensors,
  onOpenAsset,
}: {
  events: EventSummary[];
  activeModel: string;
  selectedEvent?: string;
  onSelectEvent?: (eventId: string) => void;
  compareMode?: "m01" | "e05_e06";
  onCompareModeChange?: (mode: "m01" | "e05_e06") => void;
  onLoadInReplay: (eventId: string) => void;
  onJumpToFirstAlarm: (cursorIdx: number, targetModel?: string) => void;
  onOpenRecovery: (cursorIdx: number, targetModel?: string) => void;
  onOpenSensors: (cursorIdx: number, targetModel?: string) => void;
  onOpenAsset: (cursorIdx: number, targetModel?: string) => void;
}) {
  const { locale } = useExperience();
  const [localSelectedEvent, setLocalSelectedEvent] = useState("event_4");
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);
  const [localCompareMode, setLocalCompareMode] = useState<"m01" | "e05_e06">("m01");
  const selectedEvent = controlledEvent ?? localSelectedEvent;
  const setSelectedEvent = onSelectEvent ?? setLocalSelectedEvent;
  const compareMode = controlledCompareMode ?? localCompareMode;
  const setCompareMode = onCompareModeChange ?? setLocalCompareMode;
  const seqRef = useRef<number>(0);

  useEffect(() => {
    const controller = new AbortController();
    const mySeq = ++seqRef.current;
    api
      .eventDetail(selectedEvent, controller.signal)
      .then((d) => {
        if (mySeq !== seqRef.current) return;
        setDetail(d);
      })
      .catch((err) => {
        if (err?.name === "AbortError") return;
        if (mySeq === seqRef.current) setDetail(null);
      });
    return () => controller.abort();
  }, [selectedEvent]);

  const rawEvObj = detail?.event as { id: string; start: string; end: string } | undefined;
  const confirmedDetail = rawEvObj?.id === selectedEvent ? detail : null;
  const evObj = confirmedDetail?.event as { id: string; start: string; end: string } | undefined;
  const windows = (confirmedDetail?.windows as ReplayWindowRow[]) ?? [];
  const modelScores =
    (confirmedDetail?.model_scores as Record<
      string,
      Array<{ score: number | null; raw_alarm: boolean; alarm: boolean; known: boolean }>
    >) ?? {};
  const frozenRows = (confirmedDetail?.frozen_per_model as Array<Record<string, unknown>>) ?? [];
  const retro16Rows = (confirmedDetail?.phase1_6_retrospective_per_model as Array<Record<string, unknown>>) ?? [];
  const thresholds = (confirmedDetail?.thresholds as Record<string, number>) ?? {};

  const resSeries = buildGapAwareSeries(windows, (r) => r.Reservoirs_mean);
  const m01 = modelScores["M01_R2_residual_k3"] ?? [];
  const e5 = modelScores["E05_IF_LOF_residual"] ?? [];
  const e6 = modelScores["E06_STRL"] ?? [];

  const targetInspectionModel = compareMode === "m01" ? "M01_R2_residual_k3" : "E06_STRL";
  const inspectedRow =
    compareMode === "m01"
      ? retro16Rows.find((r) => String(r.model) === "M01_R2_residual_k3")
      : frozenRows.find((r) => String(r.model) === "E06_STRL");
  const inspectedDetected = inspectedRow?.detected === true;
  const inspectedFirstAlarmIdx = inspectedRow?.first_alarm_idx as number | null | undefined;
  const inspectedDelay = inspectedRow?.detection_delay_minutes as number | null | undefined;
  const replayableModels = new Set(Object.keys(modelScores));
  const eventSummary = events.find(ev => ev.id === selectedEvent);
  const onsetIdx = eventSummary?.start_idx;
  const investigationCursor = typeof inspectedFirstAlarmIdx === "number" ? inspectedFirstAlarmIdx : onsetIdx;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <ViewHeader
        icon={Search}
        eyebrow={tr(locale, "EVENT REVIEW", "INVESTIGASI KEJADIAN")}
        title={tr(locale, "Event investigation", "Investigasi kejadian")}
        description={tr(locale, "Use the documented air-leak intervals to inspect sensor context, model traces, and detection timing for a focused case study.", "Telusuri interval kebocoran yang dilaporkan, data sensor, jejak model, dan waktu deteksi.")}
        context={`${tr(locale, "Recommended demo path", "Jalur demo yang disarankan")} · ${tr(locale, "Active global model", "Model global aktif")}: ${activeModel}`}
      />
      <div
        className="card"
        style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10 }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 12, color: "var(--ui-muted)" }}>{tr(locale, "Inspect Event:", "Periksa Kejadian:")}</span>
          {events.map((ev) => (
            <button
              key={ev.id}
              data-testid={`event-select-${ev.id}`}
              className={`btn ${selectedEvent === ev.id ? "btn-primary" : ""}`}
              onClick={() => setSelectedEvent(ev.id)}
            >
              {ev.id}
            </button>
          ))}
          <select
            className="ctrl-select"
            data-testid="event-compare-mode-select"
            value={compareMode}
            onChange={(e) => setCompareMode(e.target.value as "m01" | "e05_e06")}
          >
            <option value="m01">{tr(locale, "Show M01+k3 (Phase 1.6 Selected Demo)", "Tampilkan M01+k3 (Kandidat Demo Terpilih)")}</option>
            <option value="e05_e06">{tr(locale, "Show Frozen E05 vs E06 (Phase 1.4)", "Tampilkan Benchmark E05 vs E06 (Terdahulu)")}</option>
          </select>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          <button className="btn" onClick={() => onLoadInReplay(selectedEvent)}>
            <Play size={14} /> {tr(locale, `Replay ${selectedEvent} (-10m)`, `Putar ulang ${selectedEvent} (-10m)`)}
          </button>
          <button type="button" className="btn" data-testid="event-jump-onset-btn"
            disabled={typeof onsetIdx !== "number" || onsetIdx < 0 || !Number.isInteger(onsetIdx)}
            onClick={() => { if (typeof onsetIdx === "number" && onsetIdx >= 0 && Number.isInteger(onsetIdx)) onJumpToFirstAlarm(onsetIdx, targetInspectionModel); }}>
            <Play size={14} /> {tr(locale, "First observed event window", "Window kejadian teramati pertama")}
          </button>
          {!confirmedDetail || !inspectedRow ? (
            <span className="motion-note" role="status">{tr(locale, "Awaiting confirmed event evidence", "Menunggu bukti kejadian terkonfirmasi")}</span>
          ) : inspectedDetected && typeof inspectedFirstAlarmIdx === "number" ? (
            <button
              className="btn btn-primary"
              data-testid="event-jump-first-alarm-btn"
              onClick={() => onJumpToFirstAlarm(inspectedFirstAlarmIdx, targetInspectionModel)}
              title={`Jump to verified first alarm for ${targetInspectionModel} at ${String(inspectedRow?.first_alarm ?? "")}`}
            >
              <Play size={14} /> {tr(locale, "Jump to", "Lompat ke")} {targetInspectionModel === "M01_R2_residual_k3" ? "M01+k3" : "E06"} {tr(locale, "First Alarm", "Alarm Pertama")} (+
              {formatNum(inspectedDelay, 0)}m)
            </button>
          ) : inspectedRow?.detected === false ? (
            <span
              className="badge"
              data-testid="event-missed-no-alarm-notice"
              style={{ color: "var(--ui-status-anomaly)", backgroundColor: "rgba(229,72,77,0.16)", border: "1px solid rgba(229,72,77,0.45)" }}
              title={`${targetInspectionModel} missed ${selectedEvent}; no first-alarm timestamp exists.`}
            >
              {tr(locale, "Missed", "Tidak terdeteksi")} ({targetInspectionModel === "E06_STRL" ? "E06_STRL" : targetInspectionModel}) — {tr(locale, "No First Alarm", "Tanpa Alarm Pertama")}
            </span>
          ) : <span className="motion-note" role="status">{tr(locale, "Verified first-alarm index unavailable", "Indeks alarm pertama terverifikasi tidak tersedia")}</span>}
          <button type="button" className="btn" data-testid="event-open-recovery-btn" disabled={typeof investigationCursor !== "number"} onClick={() => { if (typeof investigationCursor === "number") onOpenRecovery(investigationCursor, targetInspectionModel); }}>
            {tr(locale, "Recovery at cursor", "Recovery pada cursor")}
          </button>
          <button type="button" className="btn" data-testid="event-open-sensors-btn" disabled={typeof investigationCursor !== "number"} onClick={() => { if (typeof investigationCursor === "number") onOpenSensors(investigationCursor, targetInspectionModel); }}>
            {tr(locale, "Sensor context", "Konteks sensor")}
          </button>
          <button type="button" className="btn" data-testid="event-open-asset-btn" disabled={typeof investigationCursor !== "number"} onClick={() => { if (typeof investigationCursor === "number") onOpenAsset(investigationCursor, targetInspectionModel); }}>
            {tr(locale, "Asset context", "Konteks aset")}
          </button>
        </div>
      </div>

      {selectedEvent === "event_4" && (
        <div className="notice-box" data-testid="event4-case-study-note">
          {locale === "id" ? (
            <>
              <strong>Studi Kasus Event 4 (Benchmark E06 vs M01+k3):</strong> Pada benchmark beku terdahulu,{" "}
              <code>E05_IF_LOF_residual</code> mencatat <strong>7 hit mentah</strong> di dalam Event 4, tetapi streak
              berurutan terpanjangnya hanya <strong>2</strong>, sehingga <code>E06_STRL (k=3)</code> gagal mendeteksi
              Event 4. Dengan pemulihan kontekstual <code>R2</code>, kandidat terpilih <code>M01_R2_residual_k3</code>{" "}
              mendeteksi Event 4 pada jeda <strong>+32 menit</strong> (<code>2020-07-15 15:02:00</code>, 45 window
              alarm, cakupan eligible 16.79%). Ini bukti penyimpangan sistem historis, bukan diagnosis kerusakan
              komponen fisik.
            </>
          ) : (
            <>
              <strong>Event 4 Case Study (Frozen E06 vs M01+k3):</strong> In the frozen benchmark,{" "}
              <code>E05_IF_LOF_residual</code> records <strong>7 raw hits</strong> inside Event 4, but the longest
              contiguous streak is <strong>2</strong>, causing <code>E06_STRL (k=3)</code> to miss Event 4. Using{" "}
              <code>R2</code> contextual recovery, <code>M01_R2_residual_k3</code> detects Event 4 at{" "}
              <strong>+32 min</strong> delay (<code>2020-07-15 15:02:00</code>, 45 alarm windows, 16.79% eligible
              coverage). This indicates historical system anomaly evidence, not diagnosis of a damaged physical
              component.
            </>
          )}
        </div>
      )}

      <div className="grid-2">
        <div className="card">
          <div className="card-title">
            <span>{evObj?.id ?? selectedEvent} · Reservoir Pressure Context (±60 min)</span>
          </div>
          <PlotlyChart
            height={280}
            data={[
              {
                x: resSeries.x,
                y: resSeries.y,
                name: "Reservoirs (bar)",
                type: "scatter",
                mode: "lines",
                connectgaps: false,
                line: { color: TOKENS.brand.telemetry_cyan, width: 2 },
              },
            ]}
            layout={
              evObj
                ? {
                    shapes: [
                      {
                        type: "rect",
                        xref: "x",
                        yref: "paper",
                        x0: evObj.start,
                        x1: evObj.end,
                        y0: 0,
                        y1: 1,
                        fillcolor: "rgba(245, 196, 0, 0.14)",
                        line: { width: 1, color: TOKENS.brand.metro_yellow, dash: "dot" },
                      },
                    ],
                  }
                : undefined
            }
          />
        </div>

        <div className="card">
          <div className="card-title">
            <span>
              {compareMode === "m01"
                ? "M01_R2_residual_k3 Score, Threshold & Alarms"
                : "Frozen E05 Raw Hits vs E06 Persistent Alarms"}
            </span>
          </div>
          {compareMode === "m01" ? (
            <PlotlyChart
              height={280}
              data={[
                {
                  x: windows.map((w) => w.window_end),
                  y: m01.map((x) => x.score),
                  name: "M01+k3 Deficit Score",
                  type: "scatter",
                  mode: "lines",
                  line: { color: FALLBACK_MODEL_META.M01_R2_residual_k3.color, width: 1.8 },
                },
                {
                  x: windows.length ? [windows[0].window_end, windows[windows.length - 1].window_end] : [],
                  y: [thresholds.M01_R2_residual_k3 ?? 0.9613, thresholds.M01_R2_residual_k3 ?? 0.9613],
                  name: "Global P99.5 Threshold",
                  type: "scatter",
                  mode: "lines",
                  line: { color: TOKENS.status.anomaly, width: 1.3, dash: "dash" },
                },
                {
                  x: windows.filter((_, i) => m01[i]?.raw_alarm).map((w) => w.window_end),
                  y: m01.filter((x) => x.raw_alarm).map((x) => x.score),
                  name: "Raw Exceedance",
                  type: "scatter",
                  mode: "markers",
                  marker: { color: TOKENS.status.warning, size: 6, symbol: "circle-open" },
                },
                {
                  x: windows.filter((_, i) => m01[i]?.alarm).map((w) => w.window_end),
                  y: m01.filter((x) => x.alarm).map((x) => x.score),
                  name: "Persistent Alarm (k=3)",
                  type: "scatter",
                  mode: "markers",
                  marker: { color: TOKENS.status.anomaly, size: 8, symbol: "diamond" },
                },
              ]}
            />
          ) : (
            <PlotlyChart
              height={280}
              data={[
                {
                  x: windows.map((w) => w.window_end),
                  y: e5.map((x) => x.score),
                  name: "Shared E05/E06 Score",
                  type: "scatter",
                  mode: "lines",
                  line: { color: FALLBACK_MODEL_META.E05_IF_LOF_residual.color, width: 1.8 },
                },
                {
                  x: windows.length ? [windows[0].window_end, windows[windows.length - 1].window_end] : [],
                  y: [thresholds.E05_IF_LOF_residual ?? 17.66, thresholds.E05_IF_LOF_residual ?? 17.66],
                  name: "Shared P99.5 Threshold",
                  type: "scatter",
                  mode: "lines",
                  line: { color: TOKENS.status.anomaly, width: 1.3, dash: "dash" },
                },
                {
                  x: windows.filter((_, i) => e5[i]?.raw_alarm).map((w) => w.window_end),
                  y: e5.filter((x) => x.raw_alarm).map((x) => x.score),
                  name: "E05 Raw Hit",
                  type: "scatter",
                  mode: "markers",
                  marker: { color: TOKENS.status.warning, size: 7, symbol: "circle-open" },
                },
                {
                  x: windows.filter((_, i) => e6[i]?.alarm).map((w) => w.window_end),
                  y: e6.filter((x) => x.alarm).map((x) => x.score),
                  name: "E06 Final (k=3)",
                  type: "scatter",
                  mode: "markers",
                  marker: { color: TOKENS.brand.metro_yellow, size: 8, symbol: "diamond" },
                },
              ]}
            />
          )}
        </div>
      </div>

      <div className="grid-2">
        <div className="card" style={{ overflowX: "auto" }}>
          <div className="card-title">
            <span>Phase 1.6 Retrospective Results on {selectedEvent} (Global P99.5)</span>
          </div>
          <table className="data-table">
            <thead>
              <tr>
                <th>Model</th>
                <th>Detected</th>
                <th>Alarms</th>
                <th>Cov (Elig)</th>
                <th>Delay (m)</th>
                <th>First Alarm Action</th>
              </tr>
            </thead>
            <tbody>
              {retro16Rows
                .filter((r) => ["M01_R2_residual_k3", "M04_IF_R2_k3", "M07_M06_k3", "M01_R2_residual", "M02_IF_k3", "M03_LOF_k3"].includes(String(r.model)))
                .map((r) => {
                  const mId = String(r.model);
                  const faIdx = r.first_alarm_idx as number | null | undefined;
                  const canReplayJump = r.detected === true && typeof faIdx === "number" && replayableModels.has(mId);
                  return (
                    <tr key={mId}>
                      <td style={{ fontWeight: 600, color: FALLBACK_MODEL_META[mId]?.color }}>
                        {mId}
                      </td>
                      <td>{r.detected ? "Yes" : "No"}</td>
                      <td className="font-mono-num">{String(r.alarm_windows)}</td>
                      <td className="font-mono-num">{formatPct(r.event_coverage_eligible as number | null)}</td>
                      <td className="font-mono-num">{formatNum(r.detection_delay_minutes as number | null, 1, "—")}</td>
                      <td>
                        {canReplayJump ? (
                          <button
                            className="btn"
                            onClick={() => onJumpToFirstAlarm(faIdx, mId)}
                            title={String(r.first_alarm ?? "")}
                          >
                            Jump (+{formatNum(r.detection_delay_minutes as number | null, 0)}m)
                          </button>
                        ) : r.detected ? (
                          <span className="font-mono-num" style={{ fontSize: 11, color: "var(--ui-muted)" }}>
                            {String(r.first_alarm ?? "—")} (CSV comparator)
                          </span>
                        ) : (
                          <span style={{ fontSize: 11, color: "var(--ui-status-anomaly)" }}>Missed — No Alarm</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>

        <div className="card" style={{ overflowX: "auto" }}>
          <div className="card-title">
            <span>Frozen Phase 1.4 Results on {selectedEvent}</span>
          </div>
          <table className="data-table">
            <thead>
              <tr>
                <th>Model</th>
                <th>Detected</th>
                <th>Alarms</th>
                <th>Coverage</th>
                <th>Delay (m)</th>
                <th>First Alarm Action</th>
              </tr>
            </thead>
            <tbody>
              {frozenRows.map((r) => {
                const mId = String(r.model);
                const faIdx = r.first_alarm_idx as number | null | undefined;
                const canReplayJump = r.detected === true && typeof faIdx === "number" && replayableModels.has(mId);
                return (
                  <tr key={mId}>
                    <td style={{ fontWeight: 600, color: FALLBACK_MODEL_META[mId]?.color }}>
                      {mId === "E00_rule" ? "E00_rule (Rule-Based Detection)" : mId}
                    </td>
                    <td>{r.detected ? "Yes" : "No"}</td>
                    <td className="font-mono-num">{String(r.alarm_windows)}</td>
                    <td className="font-mono-num">{formatPct(r.event_coverage as number | null)}</td>
                    <td className="font-mono-num">{formatNum(r.detection_delay_minutes as number | null, 1, "—")}</td>
                    <td>
                      {canReplayJump ? (
                        <button
                          className="btn"
                          onClick={() => onJumpToFirstAlarm(faIdx, mId)}
                          title={String(r.first_alarm ?? "")}
                        >
                          Jump (+{formatNum(r.detection_delay_minutes as number | null, 0)}m)
                        </button>
                      ) : (
                        <span style={{ fontSize: 11, color: "var(--ui-status-anomaly)" }}>Missed — No Alarm</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
