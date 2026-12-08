import { PlaybackMotionContext } from "./motion";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  BarChart3,
  CircleHelp,
  Cpu,
  Gauge,
  GitCompare,
  History,
  Menu,
  Pause,
  Play,
  Search,
  Settings2,
  SkipBack,
  SkipForward,
  Tag,
  TrainFront,
  X,
} from "lucide-react";
import { api } from "./api";
import { createBoundedReplayController } from "./replayScheduler";
import { ApuComponentId, TOKENS, ViewDetailMode } from "./tokens";
import { EventSummary, ModelSpec, OverviewResponse, ReplaySliceResponse, ReplaySyncState } from "./types";
import { useExperience } from "./experience";
import { modelLabel, tr } from "./display";
import { OverviewView } from "./views/OverviewView";
import { ReplayView } from "./views/ReplayView";
import { SensorExplorerView } from "./views/SensorExplorerView";
import { OperatingStateView } from "./views/OperatingStateView";
import { RecoveryAnalysisView } from "./views/RecoveryAnalysisView";
import { ModelComparisonView } from "./views/ModelComparisonView";
import { EventInvestigationView } from "./views/EventInvestigationView";
import { SettingsView } from "./views/SettingsView";
import { HelpView } from "./views/HelpView";

type PageId =
  | "overview"
  | "replay"
  | "sensors"
  | "state"
  | "recovery"
  | "comparison"
  | "events"
  | "settings"
  | "help";

const NAV_ITEMS: Array<{ id: PageId; icon: typeof TrainFront }> = [
  { id: "overview", icon: TrainFront },
  { id: "replay", icon: History },
  { id: "sensors", icon: Activity },
  { id: "state", icon: Cpu },
  { id: "recovery", icon: Gauge },
  { id: "comparison", icon: GitCompare },
  { id: "events", icon: Search },
];

const UTILITY_NAV_ITEMS: Array<{ id: PageId; icon: typeof Settings2 }> = [
  { id: "settings", icon: Settings2 },
  { id: "help", icon: CircleHelp },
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
    settings: "Settings",
    help: "Help Center",
  },
  id: {
    overview: "Ringkasan / Intelijen Aset",
    replay: "Replay Historis",
    sensors: "Eksplorasi Sensor",
    state: "Kondisi Operasi",
    recovery: "Analisis Recovery",
    comparison: "Perbandingan Model",
    events: "Investigasi Kejadian",
    settings: "Pengaturan",
    help: "Bantuan",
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
  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);
  const [delayedPending, setDelayedPending] = useState<boolean>(false);

  // Preserved investigation, sensor, and comparison context across view navigation
  const [investigationEvent, setInvestigationEvent] = useState<string>("event_4");
  const [investigationCompareMode, setInvestigationCompareMode] = useState<"m01" | "e05_e06">("m01");
  const [comparisonTab, setComparisonTab] = useState<"frozen14" | "retro16" | "dev16">("retro16");
  const [comparisonSelectedModel, setComparisonSelectedModel] = useState<string>("M01_R2_residual_k3");
  const [sensorTab, setSensorTab] = useState<"history" | "relationships" | "reference">("history");
  const [sensorA, setSensorA] = useState<string>("Reservoirs_mean");
  const [sensorB, setSensorB] = useState<string>("Motor_current_mean");

  const reqSeqRef = useRef<number>(0);
  const fetchControllerRef = useRef<AbortController | null>(null);
  const seekSeqRef = useRef<number>(0);
  const seekControllerRef = useRef<AbortController | null>(null);
  const navigationSeqRef = useRef<number>(0);
  const playbackAdvancePendingRef = useRef<boolean>(false);
  const speedRef = useRef<number>(speed);
  const maxIdxRef = useRef<number>(maxIdx);
  speedRef.current = speed;
  maxIdxRef.current = maxIdx;

  const cancelPendingSeek = useCallback(() => {
    seekSeqRef.current += 1;
    seekControllerRef.current?.abort();
    seekControllerRef.current = null;
  }, []);

  const navigateToPage = useCallback((nextPage: PageId) => {
    navigationSeqRef.current += 1;
    cancelPendingSeek();
    setPage(nextPage);
    setMobileNavOpen(false);
  }, [cancelPendingSeek]);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileNavOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [mobileNavOpen]);

  const replayController = useMemo(
    () =>
      createBoundedReplayController({
        targetIntervalMs: 650,
        debounceMs: 80,
        minFrameGapMs: 80,
        onDispatch: (req, seq) => {
          reqSeqRef.current = seq;
          fetchControllerRef.current?.abort();
          const controller = new AbortController();
          fetchControllerRef.current = controller;
          api
            .replaySlice(req.model, req.cursorIdx, req.lookback, controller.signal)
            .then((res) => {
              if (controller.signal.aborted || seq !== reqSeqRef.current) return;
              const expectedCursor = Math.min(req.cursorIdx, res.max_idx);
              const responseLookback = res.requested_lookback_windows ?? req.lookback;
              if (res.model !== req.model || res.cursor_idx !== expectedCursor || responseLookback !== req.lookback) {
                throw new Error("Replay response did not match the requested model, cursor, or lookback.");
              }
              setReplay(res);
              setMaxIdx(res.max_idx);
              if (req.cursorIdx !== expectedCursor) setCursorIdx(expectedCursor);
              setSyncing(false);
              setReplaySyncState("confirmed");
              setError(null);
            })
            .catch((err) => {
              if (controller.signal.aborted || err?.name === "AbortError") return;
              if (seq === reqSeqRef.current) {
                setError(String(err));
                setSyncing(false);
                setReplaySyncState("failed");
              }
            })
            .finally(() => {
              if (fetchControllerRef.current === controller) {
                fetchControllerRef.current = null;
              }
              replayController.notifySettled(seq);
            });
        },
        onAdvancePlayback: () => {
          playbackAdvancePendingRef.current = true;
          setCursorIdx((prev) => {
            const next = prev + speedRef.current;
            if (next >= maxIdxRef.current) {
              setPlaying(false);
              return maxIdxRef.current;
            }
            return next;
          });
        },
      }),
    [],
  );

  useEffect(() => {
    return () => {
      fetchControllerRef.current?.abort();
      replayController.dispose();
    };
  }, [replayController]);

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

  // Coordinate bounded causal replay requests (manual coalesce vs backpressured playback)
  useEffect(() => {
    const isPlaybackStep = playbackAdvancePendingRef.current;
    playbackAdvancePendingRef.current = false;
    setSyncing(true);
    setReplaySyncState("pending");
    replayController.requestSlice({ model, cursorIdx, lookback }, isPlaybackStep);
  }, [model, cursorIdx, lookback, replayController]);

  // Synchronize active playback state with backpressure controller
  useEffect(() => {
    replayController.setPlaying(playing);
  }, [playing, replayController]);

  const handleJumpToEvent = useCallback(async (eventId: string) => {
    setPlaying(false);
    navigationSeqRef.current += 1;
    cancelPendingSeek();
    setInvestigationEvent(eventId);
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

  const handleEvent4Walkthrough = useCallback(
    (action: "m01_first_alarm" | "e06_comparison") => {
      setPlaying(false);
      navigationSeqRef.current += 1;
      cancelPendingSeek();
      setInvestigationEvent("event_4");
      const ev4 = events.find((e) => e.id === "event_4");
      const m01Row = ev4?.per_model_phase1_6.find((r) => String(r.model) === "M01_R2_residual_k3");
      const m01Idx = typeof m01Row?.first_alarm_idx === "number" ? m01Row.first_alarm_idx : 101673;
      if (action === "m01_first_alarm") {
        setInvestigationCompareMode("m01");
        setModel("M01_R2_residual_k3");
        setCursorIdx(m01Idx);
        setPage("events");
      } else {
        setInvestigationCompareMode("e05_e06");
        setModel("E06_STRL");
        if (typeof ev4?.start_idx === "number") setCursorIdx(ev4.start_idx);
        setPage("events");
      }
      setMobileNavOpen(false);
    },
    [cancelPendingSeek, events],
  );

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
  const isEvidenceUnavailable = Boolean(
    confirmedReplay &&
      (confirmedReplay.current.known === false || confirmedReplay.current.detection_status === "unknown"),
  );
  useEffect(() => {
    if (isReplayConfirmed || replaySyncState !== "pending") {
      setDelayedPending(false);
      return;
    }
    const timer = window.setTimeout(() => setDelayedPending(true), 450);
    return () => window.clearTimeout(timer);
  }, [isReplayConfirmed, replaySyncState]);

  const showPendingUi = Boolean(
    confirmedReplay && (!isReplayConfirmed || syncing) && replaySyncState !== "failed" && (!playing || delayedPending),
  );
  const uiSyncing = (!isReplayConfirmed || syncing) && (!playing || delayedPending);
  const scrubProgressPct = maxIdx > 0 ? Math.max(0, Math.min(100, (cursorIdx / maxIdx) * 100)) : 0;

  const registry: ModelSpec[] = overview?.registry ?? [];
  const requestedSpec = registry.find((m) => m.model_id === model);
  const phase16Models = registry.filter((m) => m.scope === "retrospective_exploratory");
  const phase14Models = registry.filter((m) => m.scope === "reviewed_benchmark");

  return (
    <div
      className={`app-shell experience-${role} ${mobileNavOpen ? "sidebar-open" : ""}`}
      data-testid="workstation-experience"
      data-role={role}
      data-locale={locale}
    >
      {mobileNavOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}
      <aside className={`sidebar ${mobileNavOpen ? "open" : ""}`} aria-label={tr(locale, "Main navigation", "Navigasi utama")}>
        <div className="brand-mark">
          <div className="brand-badge">MG</div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="font-display brand-title">
              METROGUARD AI
            </div>
            <div className="brand-subtitle">{tr(locale, "Railway Asset Intelligence", "Intelijen Aset Perkeretaapian")}</div>
          </div>
          <button
            type="button"
            className="sidebar-close-btn"
            onClick={() => setMobileNavOpen(false)}
            aria-label={tr(locale, "Close menu", "Tutup menu")}
          >
            <X size={16} />
          </button>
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
                onClick={() => navigateToPage(item.id)}
                aria-current={page === item.id ? "page" : undefined}
              >
                <Icon size={16} />
                <span>{NAV_LABELS[locale][item.id]}</span>
              </button>
            );
          })}
        </nav>

        <nav className="nav-list nav-list-utility" aria-label={tr(locale, "Preferences and help", "Preferensi dan bantuan")}>
          <div className="nav-section-label">{tr(locale, "Workspace & Help", "Preferensi & Bantuan")}</div>
          {UTILITY_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                data-testid={`nav-${item.id}`}
                className={`nav-btn ${page === item.id ? "active" : ""}`}
                onClick={() => navigateToPage(item.id)}
                aria-current={page === item.id ? "page" : undefined}
              >
                <Icon size={16} />
                <span>{NAV_LABELS[locale][item.id]}</span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-app-version" data-testid="sidebar-app-version">
          <Tag size={12} />
          <span>
            MetroGuard AI · {tr(locale, `Version ${overview?.app_metadata?.app_version ?? "2.0.0"}`, `Versi ${overview?.app_metadata?.app_version ?? "2.0.0"}`)}
          </span>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-heading">
            <button
              type="button"
              className="mobile-nav-toggle"
              data-testid="mobile-nav-toggle"
              aria-label={tr(locale, "Toggle navigation menu", "Buka menu navigasi")}
              aria-expanded={mobileNavOpen}
              onClick={() => setMobileNavOpen((prev) => !prev)}
            >
              <Menu size={18} />
            </button>
            <div className="topbar-page-wrap">
              <div className="topbar-section-kicker">
                {page === "settings" || page === "help"
                  ? tr(locale, "Preferences & Guide", "Preferensi & Panduan")
                  : terms.workstation}
              </div>
              <h1 className="topbar-page-title-main" data-testid="page-title">{NAV_LABELS[locale][page]}</h1>
            </div>
          </div>

          <div className="topbar-actions">
            <div
              className="provenance-pill"
              data-testid="active-provenance-pill"
              data-sync-state={replaySyncState}
              data-evidence-state={confirmedReplay ? (isEvidenceUnavailable ? "unavailable" : "available") : "initial"}
              data-snapshot-state={isReplayConfirmed ? "confirmed" : confirmedReplay ? replaySyncState : "initial"}
              data-experiment-id={confirmedReplay?.model_spec.experiment_id ?? ""}
              data-confirmed-model={confirmedReplay?.model ?? ""}
              data-confirmed-cursor={confirmedReplay?.cursor_idx ?? ""}
              data-confirmed-timestamp={confirmedReplay?.cursor_window_end ?? ""}
              data-confirmed-lookback={confirmedReplay?.requested_lookback_windows ?? ""}
              data-requested-model={model}
              data-requested-cursor={cursorIdx}
              data-requested-lookback={lookback}
            >
              <span
                className={`pill-status-dot ${
                  replaySyncState === "failed"
                    ? "is-failed"
                    : playing
                    ? "is-playing"
                    : showPendingUi || !confirmedReplay
                    ? "is-pending"
                    : "is-confirmed"
                }`}
                aria-hidden="true"
              />
              <BarChart3 size={13} style={{ flexShrink: 0 }} />
              {confirmedReplay && (isReplayConfirmed || (!showPendingUi && replaySyncState !== "failed"))
                ? tr(
                    locale,
                    `UCI MetroPT-3 · ${modelLabel(confirmedReplay.model_spec, role, locale)} · ${playing ? "Playing historical timeline" : "Historical data (non-live)"}`,
                    `UCI MetroPT-3 · ${modelLabel(confirmedReplay.model_spec, role, locale)} · ${playing ? "Memutar lini masa historis" : "Data historis (bukan live)"}`,
                  )
                : replaySyncState === "failed" && confirmedReplay
                ? tr(
                    locale,
                    `Showing last snapshot · Update failed · ${confirmedReplay.model} (obs ${confirmedReplay.cursor_idx})`,
                    `Menampilkan snapshot terakhir · Gagal memperbarui · ${confirmedReplay.model} (obs ${confirmedReplay.cursor_idx})`,
                  )
                : confirmedReplay
                ? tr(
                    locale,
                    `Showing ${confirmedReplay.model} (obs ${confirmedReplay.cursor_idx}) · Updating to ${model} (obs ${cursorIdx})`,
                    `Menampilkan ${confirmedReplay.model} (obs ${confirmedReplay.cursor_idx}) · Memuat ${model} (obs ${cursorIdx})`,
                  )
                : tr(
                    locale,
                    "UCI MetroPT-3 · Loading historical dataset…",
                    "UCI MetroPT-3 · Memuat data historis…",
                  )}
            </div>
          </div>
        </header>

        {/* Shared Synchronized Playback Clock Bar */}
        <div
          className={`clock-bar ${playing ? "is-playing" : ""} ${showPendingUi || !confirmedReplay ? "is-loading" : ""}`}
          data-testid="shared-clock-bar"
        >
          <div className="clock-context">
            <div className="clock-context-label">
              {tr(locale, "Observation Timeline", "Lini Masa Observasi")}
              {playing && (
                <span className="play-eq" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
              )}
            </div>
            <div className="clock-context-value">
              {playing
                ? tr(locale, "Active playback", "Sedang memutar")
                : showPendingUi
                ? tr(locale, "Loading slice…", "Memuat data…")
                : tr(locale, "Synced across views", "Sinkron antarhalaman")}
            </div>
          </div>
          <div className="clock-controls">
          <button
            className={`btn clock-btn ${playing ? "btn-primary clock-btn-playing" : ""}`}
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
              style={{
                width: "100%",
                accentColor: TOKENS.brand.metro_yellow,
                background: `linear-gradient(to right, ${TOKENS.brand.metro_yellow} ${scrubProgressPct}%, rgba(148, 163, 184, 0.28) ${scrubProgressPct}%)`,
              }}
            />
          </div>

          <div
            className={`font-mono-num clock-readout ${playing ? "is-playing" : ""}`}
            style={{ color: confirmedReplay ? "var(--ui-accent-text)" : "var(--ui-muted)" }}
            data-testid="clock-timestamp"
          >
            {confirmedReplay
              ? `${confirmedReplay.cursor_window_end} (obs ${confirmedReplay.cursor_idx})${showPendingUi ? ` · ${tr(locale, "pending", "menunggu")} obs ${cursorIdx}` : ""}`
              : tr(locale, `Loading snapshot (obs ${cursorIdx})…`, `Memuat snapshot (obs ${cursorIdx})…`)}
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
            <div className="card loading-skeleton-card" role="status">
              <div className="skeleton-line skeleton-title" />
              <div className="skeleton-line" />
              <div className="skeleton-line skeleton-short" />
              <span className="product-note">{tr(locale, "Connecting to MetroGuard replay engine…", "Menghubungkan ke mesin replay MetroGuard…")}</span>
            </div>
          ) : (
            <>
              {page === "overview" && (
                <OverviewView
                  overview={overview}
                  events={events}
                  replay={confirmedReplay}
                  syncing={uiSyncing}
                  syncState={replaySyncState}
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
                  syncing={uiSyncing}
                  syncState={replaySyncState}
                  requestedModel={model}
                  requestedCursorIdx={cursorIdx}
                  events={events}
                  lookback={lookback}
                  viewMode={viewMode}
                  onChangeLookback={(nextLookback) => { navigationSeqRef.current += 1; cancelPendingSeek(); setLookback(nextLookback); }}
                  selectedComponent={selectedComponent}
                  onSelectComponent={handleSelectComponent}
                  onJumpToEvent={handleJumpToEvent}
                />
              )}
              {page === "sensors" && (
                <SensorExplorerView
                  cursorIdx={cursorIdx}
                  activeModel={model}
                  activeSpec={requestedSpec}
                  replaySyncState={replaySyncState}
                  sensorTab={sensorTab}
                  onSensorTabChange={setSensorTab}
                  sensorA={sensorA}
                  onSensorAChange={setSensorA}
                  sensorB={sensorB}
                  onSensorBChange={setSensorB}
                />
              )}
              {page === "state" && (
                <OperatingStateView
                  overview={overview}
                  replay={confirmedReplay}
                  syncing={uiSyncing}
                  syncState={replaySyncState}
                  requestedCursorIdx={cursorIdx}
                  viewMode={viewMode}
                />
              )}
              {page === "recovery" && (
                <RecoveryAnalysisView
                  replay={confirmedReplay}
                  syncing={uiSyncing}
                  syncState={replaySyncState}
                  requestedModel={model}
                  requestedCursorIdx={cursorIdx}
                  viewMode={viewMode}
                  onOpenReplay={() => navigateToPage("replay")}
                />
              )}
              {page === "comparison" && (
                <ModelComparisonView
                  tab={comparisonTab}
                  onTabChange={setComparisonTab}
                  selectedModel={comparisonSelectedModel}
                  onSelectModel={setComparisonSelectedModel}
                />
              )}
              {page === "events" && (
                <EventInvestigationView
                  events={events}
                  activeModel={model}
                  selectedEvent={investigationEvent}
                  onSelectEvent={setInvestigationEvent}
                  compareMode={investigationCompareMode}
                  onCompareModeChange={setInvestigationCompareMode}
                  onLoadInReplay={handleJumpToEvent}
                  onJumpToFirstAlarm={handleJumpToFirstAlarm}
                  onOpenRecovery={(idx, targetModel) => handleInvestigationNavigate("recovery", idx, targetModel)}
                  onOpenSensors={(idx, targetModel) => handleInvestigationNavigate("sensors", idx, targetModel)}
                  onOpenAsset={(idx, targetModel) => handleInvestigationNavigate("overview", idx, targetModel)}
                />
              )}
              {page === "settings" && (
                <SettingsView
                  viewMode={viewMode}
                  onViewModeChange={setViewMode}
                  onResetDefaults={() => setViewMode("simple")}
                  onBackToOverview={() => navigateToPage("overview")}
                />
              )}
              {page === "help" && (
                <HelpView
                  onStartEvent4Walkthrough={handleEvent4Walkthrough}
                  onBackToOverview={() => navigateToPage("overview")}
                  onNavigate={(target) => navigateToPage(target)}
                />
              )}
            </>
          )}
        </main>
        </PlaybackMotionContext.Provider>
      </div>
    </div>
  );
}
export default App;
