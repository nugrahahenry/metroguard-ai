import { MotionControls, PlaybackMotionContext } from "./motion";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  BarChart3,
  CircleHelp,
  Cpu,
  Gauge,
  GitCompare,
  History,
  Pause,
  Play,
  Radar,
  Search,
  SkipBack,
  SkipForward,
  TrainFront,
  Wifi,
} from "lucide-react";
import { api } from "./api";
import { ApuComponentId, TOKENS, ViewDetailMode } from "./tokens";
import { EventSummary, ModelSpec, OverviewResponse, ReplaySliceResponse, ReplaySyncState } from "./types";
import { useExperience } from "./experience";
import { modelLabel, scopeLabel, tr } from "./display";
import { HelpDialog, SettingsButton, SettingsDialog } from "./components/WorkspaceDialogs";
import { OverviewView } from "./views/OverviewView";
import { ReplayView } from "./views/ReplayView";
import { SensorExplorerView } from "./views/SensorExplorerView";
import { OperatingStateView } from "./views/OperatingStateView";
import { RecoveryAnalysisView } from "./views/RecoveryAnalysisView";
import { ModelComparisonView } from "./views/ModelComparisonView";
import { EventInvestigationView } from "./views/EventInvestigationView";

type PageId =
  | "overview"
  | "replay"
  | "sensors"
  | "state"
  | "recovery"
  | "comparison"
  | "events";

const NAV_ITEMS: Array<{ id: PageId; label: string; icon: typeof TrainFront }> = [
  { id: "overview", label: "Overview / Asset Intelligence", icon: TrainFront },
  { id: "replay", label: "Historical Replay", icon: History },
  { id: "sensors", label: "Sensor Explorer", icon: Activity },
  { id: "state", label: "Operating State", icon: Cpu },
  { id: "recovery", label: "Recovery Analysis", icon: Gauge },
  { id: "comparison", label: "Model Comparison", icon: GitCompare },
  { id: "events", label: "Event Investigation", icon: Search },
];

const NAV_LABELS = {
  en: {
    overview: "Overview / Asset Intelligence",
    replay: "Historical Replay",
    sensors: "Sensor Explorer",
    state: "Operating State",
    recovery: "Recovery Analysis",
    comparison: "Model Comparison",
    events: "Event Investigation",
  },
  id: {
    overview: "Ringkasan / Intelijen Aset",
    replay: "Replay Historis",
    sensors: "Eksplorasi Sensor",
    state: "Kondisi Operasi",
    recovery: "Analisis Recovery",
    comparison: "Perbandingan Model",
    events: "Investigasi Kejadian",
  },
} as const;

export function App() {
  const { role, profile, locale, terms } = useExperience();
  const [page, setPage] = useState<PageId>("overview");
  const [viewMode, setViewMode] = useState<ViewDetailMode>(() => {
    try {
      const stored = window.localStorage.getItem("metroguard-view-mode");
      return stored === "engineering" || stored === "simple" ? stored : profile.defaultViewMode;
    } catch {
      return profile.defaultViewMode;
    }
  });
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [model, setModel] = useState<string>("M01_R2_residual_k3");
  const [cursorIdx, setCursorIdx] = useState<number>(60440);
  const [maxIdx, setMaxIdx] = useState<number>(158851);
  const [lookback, setLookback] = useState<number>(240);
  const [playing, setPlaying] = useState<boolean>(false);
  const [speed, setSpeed] = useState<number>(5);
  const [replay, setReplay] = useState<ReplaySliceResponse | undefined>(undefined);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [replaySyncState, setReplaySyncState] = useState<ReplaySyncState>("initial");
  const [selectedComponent, setSelectedComponent] = useState<ApuComponentId>("train_body");
  const [error, setError] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);
  const closeHelp = useCallback(() => setHelpOpen(false), []);

  const reqSeqRef = useRef<number>(0);
  const seekSeqRef = useRef<number>(0);
  const seekControllerRef = useRef<AbortController | null>(null);
  const navigationSeqRef = useRef<number>(0);

  useEffect(() => {
    try { window.localStorage.setItem("metroguard-view-mode", viewMode); } catch { /* session preference still applies */ }
  }, [viewMode]);

  // Initial load of overview, authoritative model registry, events, and initial event_4 cursor
  useEffect(() => {
    const initialNavigationSeq = navigationSeqRef.current;
    Promise.all([api.overview(), api.events(), api.seek({ event_id: "event_4", offset_minutes: 30 })])
      .then(([ov, evRes, seekRes]) => {
        setOverview(ov);
        setEvents(evRes.events);
        if (navigationSeqRef.current === initialNavigationSeq) {
          if (ov.default_model) setModel(ov.default_model);
          setCursorIdx(seekRes.cursor_idx);
        }
      })
      .catch((err) => setError(String(err)));
  }, []);

  // Load causal replay slice with AbortController + monotonic request ID to prevent stale responses
  useEffect(() => {
    const mySeq = ++reqSeqRef.current;
    setSyncing(true);
    setReplaySyncState("pending");
    let controller: AbortController | null = null;
    const timer = window.setTimeout(() => {
      controller = new AbortController();
      api
        .replaySlice(model, cursorIdx, lookback, controller.signal)
        .then((res) => {
          if (mySeq !== reqSeqRef.current) return;
          const expectedCursor = Math.min(cursorIdx, res.max_idx);
          const responseLookback = res.requested_lookback_windows ?? lookback;
          if (res.model !== model || res.cursor_idx !== expectedCursor || responseLookback !== lookback) {
            throw new Error("Replay response did not match the requested model, cursor, or lookback.");
          }
          setReplay(res);
          setMaxIdx(res.max_idx);
          // The API may clamp an out-of-range cursor. Keep the shared clock canonical.
          if (cursorIdx !== expectedCursor) setCursorIdx(expectedCursor);
          setSyncing(false);
          setReplaySyncState("confirmed");
          setError(null);
        })
        .catch((err) => {
          if (err?.name === "AbortError") return;
          if (mySeq === reqSeqRef.current) {
            setError(String(err));
            setSyncing(false);
            setReplaySyncState("failed");
          }
        });
    }, 80);
    return () => {
      window.clearTimeout(timer);
      controller?.abort();
    };
  }, [model, cursorIdx, lookback]);

  // Shared playback clock tick
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setCursorIdx((prev) => {
        const next = prev + speed;
        if (next >= maxIdx) {
          setPlaying(false);
          return maxIdx;
        }
        return next;
      });
    }, 650);
    return () => window.clearInterval(timer);
  }, [playing, speed, maxIdx]);

  const cancelPendingSeek = useCallback(() => {
    seekSeqRef.current += 1;
    seekControllerRef.current?.abort();
    seekControllerRef.current = null;
  }, []);

  const handleJumpToEvent = useCallback(async (eventId: string) => {
    setPlaying(false);
    navigationSeqRef.current += 1;
    cancelPendingSeek();
    const seq = ++seekSeqRef.current;
    const controller = new AbortController();
    seekControllerRef.current = controller;
    try {
      const res = await api.seek({ event_id: eventId, offset_minutes: -10 }, controller.signal);
      if (seq !== seekSeqRef.current) return;
      setCursorIdx(res.cursor_idx);
      setPage("replay");
    } catch (err) {
      if (controller.signal.aborted || (err as { name?: string })?.name === "AbortError") return;
      if (seq === seekSeqRef.current) setError(String(err));
    }
  }, [cancelPendingSeek]);

  const handleJumpToFirstAlarm = useCallback((cursorIdxTarget: number, targetModelId?: string) => {
    setPlaying(false);
    navigationSeqRef.current += 1;
    cancelPendingSeek();
    if (targetModelId) setModel(targetModelId);
    setCursorIdx(cursorIdxTarget);
    setPage("replay");
  }, [cancelPendingSeek]);

  const handleInvestigationNavigate = useCallback((nextPage: PageId, cursorIdxTarget: number, targetModelId?: string) => {
    setPlaying(false);
    navigationSeqRef.current += 1;
    cancelPendingSeek();
    if (targetModelId) setModel(targetModelId);
    setCursorIdx(cursorIdxTarget);
    setPage(nextPage);
  }, [cancelPendingSeek]);

  // Selecting an APU component NEVER alters cursorIdx
  const handleSelectComponent = useCallback((id: ApuComponentId) => {
    setSelectedComponent(id);
  }, []);

  // Keep the last response mounted while a newer request is pending. Its own model,
  // cursor and timestamp remain visible; syncing state prevents it being mistaken for
  // the newly requested snapshot.
  const expectedReplayCursor = replay ? Math.min(cursorIdx, replay.max_idx) : cursorIdx;
  const isReplayConfirmed = Boolean(
    replay &&
      replay.model === model &&
      replay.cursor_idx === expectedReplayCursor &&
      (replay.requested_lookback_windows ?? lookback) === lookback,
  );
  const confirmedReplay = replay;
  const registry: ModelSpec[] = overview?.registry ?? [];
  const requestedSpec = registry.find((m) => m.model_id === model);
  const confirmedSpec = confirmedReplay?.model_spec;
  const phase16Models = registry.filter((m) => m.scope === "retrospective_exploratory");
  const phase14Models = registry.filter((m) => m.scope === "reviewed_benchmark");

  return (
    <div
      className={`app-shell experience-${role}`}
      data-testid="workstation-experience"
      data-role={role}
      data-locale={locale}
    >
      <aside className="sidebar">
        <div className="brand-mark">
          <div className="brand-badge">MG</div>
          <div>
            <div className="font-display brand-title">
              METROGUARD AI
            </div>
            <div className="brand-subtitle">Railway Asset Intelligence</div>
          </div>
        </div>

        <nav className="nav-list">
          <div className="nav-section-label">{terms.workstation}</div>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                data-testid={`nav-${item.id}`}
                className={`nav-btn ${page === item.id ? "active" : ""}`}
                onClick={() => setPage(item.id)}
                aria-current={page === item.id ? "page" : undefined}
              >
                <Icon size={16} />
                <span>{NAV_LABELS[locale][item.id]}</span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-footer-label"><Wifi size={12} /> {tr(locale, "HISTORICAL DATA LINK", "TAUTAN DATA HISTORIS")}</div>
          <div className="sidebar-model-line">
            <Radar size={13} /> {modelLabel(confirmedSpec, role, locale)}
          </div>
          <div className="sidebar-footer-copy">{scopeLabel(confirmedSpec, locale)}</div>
          {role === "researcher" && <div className="sidebar-footer-copy">{tr(locale, "Experiment", "Eksperimen")}: {confirmedSpec?.experiment_id ?? "—"}</div>}
          <div className="sidebar-footer-copy">UCI MetroPT-3 · {tr(locale, "Historical dataset", "Dataset historis")}</div>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-heading">
            <div className="topbar-brandline">
              <div className="topbar-mark">MG</div>
              <div>
                <div className="topbar-title">METROGUARD AI</div>
                <div className="topbar-page-title" data-testid="page-title">{NAV_LABELS[locale][page]}</div>
              </div>
            </div>
          </div>

          <div className="topbar-actions">
            <div className="shell-utility-actions">
              <SettingsButton onClick={() => setSettingsOpen(true)} />
              <button type="button" className="shell-action" data-testid="help-open" onClick={() => setHelpOpen(true)} aria-label={tr(locale, "Open help", "Buka bantuan")} title={tr(locale, "Help", "Bantuan")}>
                <CircleHelp size={15} /><span>{tr(locale, "Help", "Bantuan")}</span>
              </button>
            </div>

            <div
              className="provenance-pill"
              data-testid="active-provenance-pill"
              data-sync-state={replaySyncState}
              data-snapshot-state={isReplayConfirmed ? "confirmed" : confirmedReplay ? replaySyncState : "initial"}
              data-confirmed-model={confirmedReplay?.model ?? ""}
              data-confirmed-cursor={confirmedReplay?.cursor_idx ?? ""}
              data-requested-model={model}
              data-requested-cursor={cursorIdx}
            >
              <BarChart3 size={13} />
              {confirmedReplay && isReplayConfirmed
                ? `${terms.historicalReplay.toUpperCase()} · ${role === "researcher" ? confirmedReplay.model_spec.experiment_id : scopeLabel(confirmedReplay.model_spec, locale)} · ${terms.notLiveTelemetry}`
                : replaySyncState === "failed" && confirmedReplay
                ? `${terms.historicalReplay.toUpperCase()} · ${tr(locale, "Last confirmed snapshot", "Snapshot terakhir terkonfirmasi")} · ${tr(locale, "request failed", "permintaan gagal")} · ${confirmedReplay.model} / obs ${confirmedReplay.cursor_idx}`
                : confirmedReplay
                ? `${terms.historicalReplay.toUpperCase()} · ${tr(locale, "Last confirmed snapshot", "Snapshot terakhir terkonfirmasi")} · ${confirmedReplay.model} · obs ${confirmedReplay.cursor_idx} · ${tr(locale, "pending", "menunggu")}: ${model} / obs ${cursorIdx}`
                : `${terms.historicalReplay.toUpperCase()} · ${tr(locale, "Synchronizing", "Menyelaraskan")} · ${terms.notLiveTelemetry}`}
            </div>
          </div>
        </header>

        {/* Shared Synchronized Playback Clock Bar */}
        <div className="clock-bar" data-testid="shared-clock-bar">
          <div className="clock-context">
            <div className="clock-context-label">{terms.historicalReplay}</div>
            <div className="clock-context-value">{terms.sharedObservationClock}</div>
          </div>
          <div className="clock-controls">
          <button
            className={`btn clock-btn ${playing ? "btn-primary" : ""}`}
            data-testid="play-pause-btn"
            onClick={() => { navigationSeqRef.current += 1; cancelPendingSeek(); setPlaying((p) => !p); }}
          >
            {playing ? <Pause size={14} /> : <Play size={14} />}
            {playing ? tr(locale, "Pause", "Jeda") : tr(locale, "Play", "Putar")}
          </button>

          <button
            className="btn clock-btn"
            onClick={() => { navigationSeqRef.current += 1; cancelPendingSeek(); setCursorIdx((c) => Math.max(0, c - 15)); }}
            title={tr(locale, "Step back 15 observed 60-second windows", "Mundur 15 window observasi 60 detik")}
          >
            <SkipBack size={14} /> {tr(locale, "−15 obs", "−15 obs")}
          </button>
          <button
            className="btn clock-btn"
            data-testid="step-forward-btn"
            onClick={() => { navigationSeqRef.current += 1; cancelPendingSeek(); setCursorIdx((c) => Math.min(maxIdx, c + 15)); }}
            title={tr(locale, "Step forward 15 observed 60-second windows", "Maju 15 window observasi 60 detik")}
          >
            {tr(locale, "+15 obs", "+15 obs")} <SkipForward size={14} />
          </button>

          <div className="clock-scrubber">
            <input
              data-testid="timeline-scrubber"
              type="range"
              min={0}
              max={maxIdx}
              value={cursorIdx}
              onChange={(e) => {
                setPlaying(false);
                navigationSeqRef.current += 1;
                cancelPendingSeek();
                setCursorIdx(Number(e.target.value));
              }}
              style={{ width: "100%", accentColor: TOKENS.brand.metro_yellow }}
            />
          </div>

          <div
            className="font-mono-num clock-readout"
            style={{ color: confirmedReplay ? "var(--ui-accent-text)" : "var(--ui-muted)" }}
            data-testid="clock-timestamp"
          >
            {confirmedReplay
              ? `${confirmedReplay.cursor_window_end} (obs ${confirmedReplay.cursor_idx})${isReplayConfirmed ? "" : ` · ${tr(locale, "pending", "menunggu")} obs ${cursorIdx}`}`
              : `Syncing snapshot (obs ${cursorIdx})...`}
          </div>

          <select
            className="ctrl-select clock-select"
            data-testid="speed-select"
            value={speed}
            onChange={(e) => setSpeed(Number(e.target.value))}
          >
            <option value={1}>1x ({tr(locale, "1 obs/tick", "1 obs/tick")})</option>
            <option value={5}>5x ({tr(locale, "5 obs/tick", "5 obs/tick")})</option>
            <option value={20}>20x ({tr(locale, "20 obs/tick", "20 obs/tick")})</option>
            <option value={60}>60x ({tr(locale, "60 obs/tick", "60 obs/tick")})</option>
          </select>

          <select
            className="ctrl-select clock-select model-select"
            data-testid="model-select"
            value={model}
            onChange={(e) => { navigationSeqRef.current += 1; cancelPendingSeek(); setModel(e.target.value); }}
          >
            {phase16Models.length > 0 && (
              <optgroup label={tr(locale, "Exploratory historical models", "Model evaluasi historis eksploratif")}>
                {phase16Models.map((m) => (
                  <option key={m.model_id} value={m.model_id}>
                    {modelLabel(m, role, locale)}
                  </option>
                ))}
              </optgroup>
            )}
            {phase14Models.length > 0 && (
              <optgroup label={tr(locale, "Previously reviewed comparators", "Pembanding historis terdahulu")}>
                {phase14Models.map((m) => (
                  <option key={m.model_id} value={m.model_id}>
                    {modelLabel(m, role, locale)}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
          </div>
        </div>

        <PlaybackMotionContext.Provider value={playing}>
        <main className="content-body">
          {error && (
            <div className="card" style={{ borderColor: "var(--ui-status-anomaly)", color: "var(--ui-status-anomaly)" }}>
              <strong>{tr(locale, "API / sync notice", "Pemberitahuan API / sinkronisasi")}:</strong> {error}
            </div>
          )}

          {!overview ? (
            <div className="card">{tr(locale, "Connecting to MetroGuard replay engine…", "Menghubungkan ke mesin replay MetroGuard…")}</div>
          ) : (
            <>
              {page === "overview" && (
                <OverviewView
                  overview={overview}
                  events={events}
                  replay={confirmedReplay}
                  syncing={!isReplayConfirmed || syncing}
                  activeModel={model}
                  activeSpec={requestedSpec}
                  viewMode={viewMode}
                  selectedComponent={selectedComponent}
                  onSelectComponent={handleSelectComponent}
                  onJumpToEvent={handleJumpToEvent}
                  onJumpToFirstAlarm={(idx) => handleJumpToFirstAlarm(idx)}
                />
              )}
              {page === "replay" && (
                <ReplayView
                  replay={confirmedReplay}
                  syncing={!isReplayConfirmed || syncing}
                  syncState={replaySyncState}
                  requestedModel={model}
                  requestedCursorIdx={cursorIdx}
                  events={events}
                  lookback={lookback}
                  viewMode={viewMode}
                  onChangeLookback={setLookback}
                  selectedComponent={selectedComponent}
                  onSelectComponent={handleSelectComponent}
                  onJumpToEvent={handleJumpToEvent}
                />
              )}
              {page === "sensors" && <SensorExplorerView cursorIdx={cursorIdx} />}
              {page === "state" && (
                <OperatingStateView
                  overview={overview}
                  replay={confirmedReplay}
                  syncing={!isReplayConfirmed || syncing}
                  requestedCursorIdx={cursorIdx}
                  viewMode={viewMode}
                />
              )}
              {page === "recovery" && (
                <RecoveryAnalysisView
                  replay={confirmedReplay}
                  syncing={!isReplayConfirmed || syncing}
                  requestedModel={model}
                  requestedCursorIdx={cursorIdx}
                  viewMode={viewMode}
                  onOpenReplay={() => setPage("replay")}
                />
              )}
              {page === "comparison" && <ModelComparisonView />}
              {page === "events" && (
                <EventInvestigationView
                  events={events}
                  activeModel={model}
                  onLoadInReplay={handleJumpToEvent}
                  onJumpToFirstAlarm={handleJumpToFirstAlarm}
                  onOpenRecovery={(idx, targetModel) => handleInvestigationNavigate("recovery", idx, targetModel)}
                  onOpenSensors={(idx) => handleInvestigationNavigate("sensors", idx)}
                  onOpenAsset={(idx, targetModel) => handleInvestigationNavigate("overview", idx, targetModel)}
                />
              )}
            </>
          )}
        </main>
        </PlaybackMotionContext.Provider>
      </div>
      <SettingsDialog
        open={settingsOpen}
        onClose={closeSettings}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        onResetDefaults={() => setViewMode("simple")}
      />
      <HelpDialog open={helpOpen} onClose={closeHelp} />
    </div>
  );
}
export default App;
