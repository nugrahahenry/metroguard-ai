import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  Cpu,
  Gauge,
  GitCompare,
  Pause,
  Play,
  Radar,
  Search,
  SkipBack,
  SkipForward,
  TrainFront,
} from "lucide-react";
import { api } from "./api";
import { ApuComponentId, MODEL_META, TOKENS } from "./tokens";
import { EventSummary, OverviewResponse, ReplaySliceResponse } from "./types";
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
  { id: "replay", label: "Historical Replay", icon: Play },
  { id: "sensors", label: "Sensor Explorer", icon: Activity },
  { id: "state", label: "Operating State", icon: Cpu },
  { id: "recovery", label: "Recovery Analysis", icon: Gauge },
  { id: "comparison", label: "Model Comparison", icon: GitCompare },
  { id: "events", label: "Event Investigation", icon: Search },
];

export function App() {
  const [page, setPage] = useState<PageId>("overview");
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [model, setModel] = useState<string>("E06_STRL");
  const [cursorIdx, setCursorIdx] = useState<number>(60440);
  const [maxIdx, setMaxIdx] = useState<number>(158851);
  const [lookback, setLookback] = useState<number>(240);
  const [playing, setPlaying] = useState<boolean>(false);
  const [speed, setSpeed] = useState<number>(5);
  const [replay, setReplay] = useState<ReplaySliceResponse | undefined>(undefined);
  const [selectedComponent, setSelectedComponent] = useState<ApuComponentId>("train_body");
  const [error, setError] = useState<string | null>(null);

  // Initial load of frozen benchmark overview & events
  useEffect(() => {
    Promise.all([api.overview(), api.events(), api.seek({ event_id: "event_2", offset_minutes: 15 })])
      .then(([ov, evRes, seekRes]) => {
        setOverview(ov);
        setEvents(evRes.events);
        setCursorIdx(seekRes.cursor_idx);
      })
      .catch((err) => setError(String(err)));
  }, []);

  // Load causal replay slice whenever shared clock cursor or model changes
  useEffect(() => {
    let alive = true;
    api
      .replaySlice(model, cursorIdx, lookback)
      .then((res) => {
        if (!alive) return;
        setReplay(res);
        setMaxIdx(res.max_idx);
      })
      .catch((err) => {
        if (alive) setError(String(err));
      });
    return () => {
      alive = false;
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

  const handleJumpToEvent = useCallback(async (eventId: string) => {
    setPlaying(false);
    const res = await api.seek({ event_id: eventId, offset_minutes: -10 });
    setCursorIdx(res.cursor_idx);
    setPage("replay");
  }, []);

  // Selecting an APU component NEVER alters cursorIdx!
  const handleSelectComponent = useCallback((id: ApuComponentId) => {
    setSelectedComponent(id);
  }, []);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand-mark">
          <div className="brand-badge">MG</div>
          <div>
            <div className="font-display" style={{ fontSize: 18, fontWeight: 700, color: TOKENS.brand.station_white }}>
              METROGUARD AI
            </div>
            <div style={{ fontSize: 10, color: "#9FB3C8" }}>Porto Rail Intelligence V1.0</div>
          </div>
        </div>

        <nav className="nav-list">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                data-testid={`nav-${item.id}`}
                className={`nav-btn ${page === item.id ? "active" : ""}`}
                onClick={() => setPage(item.id)}
              >
                <Icon size={16} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div style={{ marginTop: "auto", padding: "10px 8px", borderTop: "1px solid rgba(220,228,234,0.12)", fontSize: 11, color: "#8BA1B6" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, color: TOKENS.brand.telemetry_cyan, fontWeight: 600 }}>
            <Radar size={13} /> Frozen Benchmark Replay
          </div>
          <div style={{ marginTop: 4 }}>Source: phase1_4/run_001</div>
          <div>UCI MetroPT-3 · 158,852 review windows</div>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div>
            <div className="font-heading" style={{ fontSize: 16, fontWeight: 700 }}>
              Railway Condition Monitoring Workstation
            </div>
            <div style={{ fontSize: 11, color: "#9FB3C8" }}>
              Air Production Unit (APU) Temporal Anomaly &amp; Pressure Recovery Diagnostics
            </div>
          </div>
          <div className="provenance-pill">
            <BarChart3 size={13} />
            HISTORICAL REPLAY MODE · FROZEN PHASE 1.4 · NOT LIVE TELEMETRY
          </div>
        </header>

        {/* Shared Synchronized Playback Clock Bar */}
        <div className="clock-bar" data-testid="shared-clock-bar">
          <button
            className={`btn ${playing ? "btn-primary" : ""}`}
            data-testid="play-pause-btn"
            onClick={() => setPlaying((p) => !p)}
          >
            {playing ? <Pause size={14} /> : <Play size={14} />}
            {playing ? "Pause" : "Play"}
          </button>

          <button
            className="btn"
            onClick={() => setCursorIdx((c) => Math.max(0, c - 15))}
            title="Step back 15 windows"
          >
            <SkipBack size={14} /> -15m
          </button>
          <button
            className="btn"
            data-testid="step-forward-btn"
            onClick={() => setCursorIdx((c) => Math.min(maxIdx, c + 15))}
            title="Step forward 15 windows"
          >
            +15m <SkipForward size={14} />
          </button>

          <div style={{ display: "flex", alignItems: "center", gap: 8, flex: "1 1 260px" }}>
            <input
              data-testid="timeline-scrubber"
              type="range"
              min={0}
              max={maxIdx}
              value={cursorIdx}
              onChange={(e) => {
                setPlaying(false);
                setCursorIdx(Number(e.target.value));
              }}
              style={{ width: "100%", accentColor: TOKENS.brand.metro_yellow }}
            />
          </div>

          <div className="font-mono-num" style={{ fontSize: 12, color: TOKENS.brand.metro_yellow }} data-testid="clock-timestamp">
            {replay?.cursor_window_end ?? "—"} (idx {cursorIdx})
          </div>

          <select
            className="ctrl-select"
            data-testid="speed-select"
            value={speed}
            onChange={(e) => setSpeed(Number(e.target.value))}
          >
            <option value={1}>1x (1m/tick)</option>
            <option value={5}>5x (5m/tick)</option>
            <option value={20}>20x (20m/tick)</option>
            <option value={60}>60x (1h/tick)</option>
          </select>

          <select
            className="ctrl-select"
            data-testid="model-select"
            value={model}
            onChange={(e) => setModel(e.target.value)}
          >
            {Object.entries(MODEL_META).map(([id, m]) => (
              <option key={id} value={id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        <main className="content-body">
          {error && (
            <div className="card" style={{ borderColor: TOKENS.status.anomaly, color: TOKENS.status.anomaly }}>
              API Error: {error}
            </div>
          )}

          {!overview ? (
            <div className="card">Connecting to MetroGuard Replay Engine...</div>
          ) : (
            <>
              {page === "overview" && (
                <OverviewView
                  overview={overview}
                  events={events}
                  replay={replay}
                  selectedComponent={selectedComponent}
                  onSelectComponent={handleSelectComponent}
                  onJumpToEvent={handleJumpToEvent}
                />
              )}
              {page === "replay" && (
                <ReplayView
                  replay={replay}
                  events={events}
                  lookback={lookback}
                  onChangeLookback={setLookback}
                  selectedComponent={selectedComponent}
                  onSelectComponent={handleSelectComponent}
                  onJumpToEvent={handleJumpToEvent}
                />
              )}
              {page === "sensors" && <SensorExplorerView cursorIdx={cursorIdx} />}
              {page === "state" && <OperatingStateView overview={overview} replay={replay} />}
              {page === "recovery" && <RecoveryAnalysisView />}
              {page === "comparison" && <ModelComparisonView />}
              {page === "events" && (
                <EventInvestigationView events={events} onLoadInReplay={handleJumpToEvent} />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
export default App;
