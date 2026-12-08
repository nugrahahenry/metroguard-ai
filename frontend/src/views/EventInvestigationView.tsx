import { useExperience } from "../experience";
import { eventDisplayName, modelDisplayById, tr } from "../display";
import { useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Gauge,
  History,
  LineChart,
  Play,
  RotateCcw,
  Search,
  Table2,
  TrainFront,
  XCircle,
} from "lucide-react";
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
  const { role, locale } = useExperience();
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
  const eventDisplay = eventDisplayName(selectedEvent, locale);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <ViewHeader
        icon={Search}
        eyebrow={tr(locale, "EVENT REVIEW", "INVESTIGASI KEJADIAN")}
        title={tr(locale, "Event investigation", "Investigasi kejadian")}
        description={tr(locale, "Inspect documented air-leak intervals, pressure traces, and verified model detection timing for focused case review.", "Telusuri riwayat kejadian kebocoran udara, respons tekanan reservoir, dan waktu deteksi tiap model secara langsung.")}
        context={`${tr(locale, "Selected interval", "Kejadian dipilih")}: ${eventDisplay} · ${tr(locale, "Active model", "Model aktif")}: ${modelDisplayById(activeModel, role, locale)}`}
      />

      <div
        className="card"
        style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10 }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 12, color: "var(--ui-muted)", display: "inline-flex", alignItems: "center", gap: 5 }}>
            <CalendarClock size={14} /> {tr(locale, "Documented Events:", "Pilih Kejadian:")}
          </span>
          {events.map((ev) => (
            <button
              key={ev.id}
              data-testid={`event-select-${ev.id}`}
              className={`btn ${selectedEvent === ev.id ? "btn-primary" : ""}`}
              onClick={() => setSelectedEvent(ev.id)}
            >
              {eventDisplayName(ev.id, locale)}
            </button>
          ))}
          <select
            className="ctrl-select"
            data-testid="event-compare-mode-select"
            value={compareMode}
            onChange={(e) => setCompareMode(e.target.value as "m01" | "e05_e06")}
          >
            <option value="m01">{tr(locale, "Contextual Recovery (M01+k3 Demo)", "Deteksi Pemulihan Kontekstual (Kandidat Utama)")}</option>
            <option value="e05_e06">{tr(locale, "Previously Reviewed Comparator (E05 vs E06)", "Pembanding Benchmark Terdahulu (E05 vs E06)")}</option>
          </select>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          <button className="btn" onClick={() => onLoadInReplay(selectedEvent)}>
            <RotateCcw size={14} /> {tr(locale, `Replay ${eventDisplay} (-10m)`, `Putar Ulang ${eventDisplay} (-10m)`)}
          </button>
          <button type="button" className="btn" data-testid="event-jump-onset-btn"
            disabled={typeof onsetIdx !== "number" || onsetIdx < 0 || !Number.isInteger(onsetIdx)}
            onClick={() => { if (typeof onsetIdx === "number" && onsetIdx >= 0 && Number.isInteger(onsetIdx)) onJumpToFirstAlarm(onsetIdx, targetInspectionModel); }}>
            <Clock size={14} /> {tr(locale, "Event onset", "Awal kejadian")}
          </button>
          {!confirmedDetail || !inspectedRow ? (
            <span className="motion-note" role="status">{tr(locale, "Loading confirmed event details…", "Memuat detail kejadian terkonfirmasi…")}</span>
          ) : inspectedDetected && typeof inspectedFirstAlarmIdx === "number" ? (
            <button
              className="btn btn-primary"
              data-testid="event-jump-first-alarm-btn"
              onClick={() => onJumpToFirstAlarm(inspectedFirstAlarmIdx, targetInspectionModel)}
              title={`${tr(locale, "Jump to verified first alarm at", "Lompat ke alarm pertama terverifikasi pada")} ${String(inspectedRow?.first_alarm ?? "")}`}
            >
              <Play size={14} /> {tr(locale, "First Alarm", "Alarm Pertama")} (+{formatNum(inspectedDelay, 0)}m)
            </button>
          ) : inspectedRow?.detected === false ? (
            <span
              className="badge"
              data-testid="event-missed-no-alarm-notice"
              style={{ color: "var(--ui-status-anomaly)", backgroundColor: "rgba(229,72,77,0.16)", border: "1px solid rgba(229,72,77,0.45)" }}
              title={`${targetInspectionModel} missed ${selectedEvent}; no first-alarm timestamp exists.`}
            >
              <XCircle size={13} /> {tr(locale, "Not detected", "Tidak terdeteksi")} — {tr(locale, "No Alarm", "Tanpa Alarm")}
            </span>
          ) : <span className="motion-note" role="status">{tr(locale, "First-alarm position unavailable", "Posisi alarm pertama tidak tersedia")}</span>}

          <button type="button" className="btn" data-testid="event-open-recovery-btn" disabled={typeof investigationCursor !== "number"} onClick={() => { if (typeof investigationCursor === "number") onOpenRecovery(investigationCursor, targetInspectionModel); }}>
            <Gauge size={14} /> {tr(locale, "Recovery view", "Analisis Recovery")}
          </button>
          <button type="button" className="btn" data-testid="event-open-sensors-btn" disabled={typeof investigationCursor !== "number"} onClick={() => { if (typeof investigationCursor === "number") onOpenSensors(investigationCursor, targetInspectionModel); }}>
            <Activity size={14} /> {tr(locale, "Sensors", "Eksplorasi Sensor")}
          </button>
          <button type="button" className="btn" data-testid="event-open-asset-btn" disabled={typeof investigationCursor !== "number"} onClick={() => { if (typeof investigationCursor === "number") onOpenAsset(investigationCursor, targetInspectionModel); }}>
            <TrainFront size={14} /> {tr(locale, "3D Asset", "Kondisi Aset 3D")}
          </button>
        </div>
      </div>

      {selectedEvent === "event_4" && (
        <div className="notice-box" data-testid="event4-case-study-note">
          {locale === "id" ? (
            <>
              <strong>Studi Kasus Kejadian 4 (Perbandingan Model Terdahulu vs Pemulihan Kontekstual):</strong> Pada benchmark terdahulu,{" "}
              model <code>E05</code> mencatat <strong>7 sinyal mentah</strong> di dalam Kejadian 4, tetapi hanya bertahan maksimal <strong>2 menit</strong> berturut-turut sehingga <code>E06</code> (syarat 3 menit) gagal memicu alarm. Dengan pendekatan pemulihan kontekstual (<code>M01+k3</code>), alarm terkonfirmasi terpicu pada jeda <strong>+32 menit</strong> (<code>2020-07-15 15:02:00</code>, 45 window alarm, cakupan 16.79%). Catatan: ini merupakan temuan pola historis sistem, bukan diagnosis kerusakan komponen fisik.
            </>
          ) : (
            <>
              <strong>Event 4 Case Study (Frozen E06 vs M01+k3):</strong> In the previously reviewed benchmark,{" "}
              <code>E05</code> records <strong>7 raw hits</strong> inside Event 4, but the longest contiguous streak is <strong>2</strong>, causing <code>E06 (k=3)</code> to miss the interval. Using contextual recovery (<code>M01+k3</code>), confirmed detection triggers at <strong>+32 min</strong> delay (<code>2020-07-15 15:02:00</code>, 45 alarm windows, 16.79% coverage). This reflects historical system behavior, not physical component damage diagnosis.
            </>
          )}
        </div>
      )}

      <div className="grid-2">
        <div className="card">
          <div className="card-title">
            <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
              <Activity size={15} color="var(--ui-cyan)" />
              {tr(locale, `${eventDisplay} · Reservoir Pressure Context (±60 min)`, `${eventDisplay} · Tekanan Reservoir (±60 menit)`)}
            </span>
          </div>
          {!confirmedDetail ? (
            <div className="loading-skeleton-box" style={{ height: 280 }} />
          ) : (
            <PlotlyChart
              height={280}
              data={[
                {
                  x: resSeries.x,
                  y: resSeries.y,
                  name: tr(locale, "Reservoir pressure (bar)", "Tekanan reservoir (bar)"),
                  type: "scatter",
                  mode: "lines",
                  connectgaps: false,
                  line: { color: TOKENS.brand.telemetry_cyan, width: 2 },
                },
              ]}
              layout={
                evObj
                  ? {
                      yaxis: { title: tr(locale, "Pressure (bar)", "Tekanan (bar)") },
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
          )}
        </div>

        <div className="card">
          <div className="card-title">
            <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
              <LineChart size={15} color="var(--ui-accent-text)" />
              {compareMode === "m01"
                ? tr(locale, "Contextual Recovery Score, Threshold & Alarms", "Skor Pemulihan Kontekstual, Ambang Batas & Alarm")
                : tr(locale, "Comparator Raw Hits (E05) vs Persistent Alarms (E06)", "Hit Mentah (E05) vs Alarm Persisten (E06)")}
            </span>
          </div>
          {!confirmedDetail ? (
            <div className="loading-skeleton-box" style={{ height: 280 }} />
          ) : compareMode === "m01" ? (
            <PlotlyChart
              height={280}
              data={[
                {
                  x: windows.map((w) => w.window_end),
                  y: m01.map((x) => x.score),
                  name: tr(locale, "Deficit Score", "Skor Defisit"),
                  type: "scatter",
                  mode: "lines",
                  line: { color: FALLBACK_MODEL_META.M01_R2_residual_k3.color, width: 1.8 },
                },
                {
                  x: windows.length ? [windows[0].window_end, windows[windows.length - 1].window_end] : [],
                  y: [thresholds.M01_R2_residual_k3 ?? 0.9613, thresholds.M01_R2_residual_k3 ?? 0.9613],
                  name: tr(locale, "Global P99.5 Threshold", "Ambang Batas P99.5"),
                  type: "scatter",
                  mode: "lines",
                  line: { color: TOKENS.status.anomaly, width: 1.3, dash: "dash" },
                },
                {
                  x: windows.filter((_, i) => m01[i]?.raw_alarm).map((w) => w.window_end),
                  y: m01.filter((x) => x.raw_alarm).map((x) => x.score),
                  name: tr(locale, "Single-Minute Exceedance", "Lewat Ambang (1 mnt)"),
                  type: "scatter",
                  mode: "markers",
                  marker: { color: TOKENS.status.warning, size: 6, symbol: "circle-open" },
                },
                {
                  x: windows.filter((_, i) => m01[i]?.alarm).map((w) => w.window_end),
                  y: m01.filter((x) => x.alarm).map((x) => x.score),
                  name: tr(locale, "Confirmed Alarm (k=3)", "Alarm Terkonfirmasi (k=3)"),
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
                  name: tr(locale, "Shared E05/E06 Score", "Skor Bersama E05/E06"),
                  type: "scatter",
                  mode: "lines",
                  line: { color: FALLBACK_MODEL_META.E05_IF_LOF_residual.color, width: 1.8 },
                },
                {
                  x: windows.length ? [windows[0].window_end, windows[windows.length - 1].window_end] : [],
                  y: [thresholds.E05_IF_LOF_residual ?? 17.66, thresholds.E05_IF_LOF_residual ?? 17.66],
                  name: tr(locale, "Shared P99.5 Threshold", "Ambang P99.5 Bersama"),
                  type: "scatter",
                  mode: "lines",
                  line: { color: TOKENS.status.anomaly, width: 1.3, dash: "dash" },
                },
                {
                  x: windows.filter((_, i) => e5[i]?.raw_alarm).map((w) => w.window_end),
                  y: e5.filter((x) => x.raw_alarm).map((x) => x.score),
                  name: tr(locale, "E05 Raw Hit", "Hit Mentah E05"),
                  type: "scatter",
                  mode: "markers",
                  marker: { color: TOKENS.status.warning, size: 7, symbol: "circle-open" },
                },
                {
                  x: windows.filter((_, i) => e6[i]?.alarm).map((w) => w.window_end),
                  y: e6.filter((x) => x.alarm).map((x) => x.score),
                  name: tr(locale, "E06 Final (k=3)", "Alarm Final E06 (k=3)"),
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
            <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
              <Table2 size={15} color="var(--ui-cyan)" />
              {tr(locale, `Exploratory Model Results on ${eventDisplay}`, `Hasil Model Eksploratif pada ${eventDisplay}`)}
            </span>
          </div>
          <table className="data-table">
            <thead>
              <tr>
                <th>{tr(locale, "Model", "Model")}</th>
                <th>{tr(locale, "Status", "Status")}</th>
                <th>{tr(locale, "Alarms", "Window Alarm")}</th>
                <th>{tr(locale, "Coverage", "Cakupan")}</th>
                <th>{tr(locale, "Delay (m)", "Jeda (mnt)")}</th>
                <th>{tr(locale, "First Alarm Action", "Tinjau Alarm Pertama")}</th>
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
                        {modelDisplayById(mId, role, locale)}
                      </td>
                      <td>
                        {r.detected ? (
                          <span style={{ color: "var(--ui-status-normal)", display: "inline-flex", alignItems: "center", gap: 4 }}>
                            <CheckCircle2 size={13} /> {tr(locale, "Detected", "Terdeteksi")}
                          </span>
                        ) : (
                          <span style={{ color: "var(--ui-status-anomaly)", display: "inline-flex", alignItems: "center", gap: 4 }}>
                            <AlertTriangle size={13} /> {tr(locale, "Missed", "Terlewat")}
                          </span>
                        )}
                      </td>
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
                            <History size={13} /> {tr(locale, "Inspect", "Buka")} (+{formatNum(r.detection_delay_minutes as number | null, 0)}m)
                          </button>
                        ) : r.detected ? (
                          <span className="font-mono-num" style={{ fontSize: 11, color: "var(--ui-muted)" }}>
                            {String(r.first_alarm ?? "—")} ({tr(locale, "CSV summary", "Ringkasan CSV")})
                          </span>
                        ) : (
                          <span style={{ fontSize: 11, color: "var(--ui-status-anomaly)" }}>{tr(locale, "Missed — No Alarm", "Terlewat — Tanpa Alarm")}</span>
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
            <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
              <Table2 size={15} color="var(--ui-muted)" />
              {tr(locale, `Previously Reviewed Benchmark Results on ${eventDisplay}`, `Hasil Benchmark Terdahulu pada ${eventDisplay}`)}
            </span>
          </div>
          <table className="data-table">
            <thead>
              <tr>
                <th>{tr(locale, "Model", "Model")}</th>
                <th>{tr(locale, "Status", "Status")}</th>
                <th>{tr(locale, "Alarms", "Window Alarm")}</th>
                <th>{tr(locale, "Coverage", "Cakupan")}</th>
                <th>{tr(locale, "Delay (m)", "Jeda (mnt)")}</th>
                <th>{tr(locale, "First Alarm Action", "Tinjau Alarm Pertama")}</th>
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
                      {modelDisplayById(mId, role, locale)}
                    </td>
                    <td>
                      {r.detected ? (
                        <span style={{ color: "var(--ui-status-normal)", display: "inline-flex", alignItems: "center", gap: 4 }}>
                          <CheckCircle2 size={13} /> {tr(locale, "Detected", "Terdeteksi")}
                        </span>
                      ) : (
                        <span style={{ color: "var(--ui-status-anomaly)", display: "inline-flex", alignItems: "center", gap: 4 }}>
                          <AlertTriangle size={13} /> {tr(locale, "Missed", "Terlewat")}
                        </span>
                      )}
                    </td>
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
                          <History size={13} /> {tr(locale, "Inspect", "Buka")} (+{formatNum(r.detection_delay_minutes as number | null, 0)}m)
                        </button>
                      ) : (
                        <span style={{ fontSize: 11, color: "var(--ui-status-anomaly)" }}>{tr(locale, "Missed — No Alarm", "Terlewat — Tanpa Alarm")}</span>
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
