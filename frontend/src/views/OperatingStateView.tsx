import { useExperience } from "../experience";
import { tr } from "../display";
import { useTheme, chartInk } from "../theme";
import { OverviewResponse, ReplaySliceResponse, ReplaySyncState } from "../types";
import { BarChart3, Clock, Cpu, Table2 } from "lucide-react";
import { PlotlyChart } from "../components/PlotlyChart";
import { TOKENS, ViewDetailMode } from "../tokens";
import { DetectionBadge, OperatingStateBadge } from "../components/StatusBadges";
import { formatNum } from "../utils";
import { ViewHeader } from "../components/ViewHeader";

export function OperatingStateView({
  overview,
  replay,
  syncing = false,
  syncState = "initial",
  requestedCursorIdx,
  viewMode,
}: {
  overview: OverviewResponse;
  replay?: ReplaySliceResponse;
  syncing?: boolean;
  syncState?: ReplaySyncState;
  requestedCursorIdx?: number;
  viewMode: ViewDetailMode;
}) {
  const { locale } = useExperience();
  const { palette } = useTheme();
  const counts = overview.state_counts;
  const totalRows = counts.reduce((acc, r) => acc + r.rows, 0);
  const rows = replay?.series ?? [];
  // Explicit state mapping; unknown operating states map to -1 (UNKNOWN), NEVER 0 (OFF).
  const stateMap: Record<string, number> = { off: 0, offloaded: 1, loaded: 2, starting: 3 };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <ViewHeader
        icon={Cpu}
        eyebrow={tr(locale, "OPERATING CONTEXT", "KONDISI OPERASI")}
        title={tr(locale, "Operating state", "Kondisi operasi")}
        description={tr(locale, "Read compressor activity as operational context for the anomaly detector, with explicit separation from alarm status.", "Pahami aktivitas kompresor sebagai konteks deteksi; kondisi operasi berbeda dari status alarm.")}
        context={replay ? `${replay.current.operating_state ?? replay.current.window_state} · obs ${replay.cursor_idx}` : tr(locale, "Awaiting confirmed replay", "Menunggu replay terkonfirmasi")}
      />
      <p className="product-note">{tr(locale, "Operating state is inferred from motor current, not a confirmed failure label.", "Kondisi operasi diestimasi dari arus motor, bukan label kerusakan terkonfirmasi.")}</p>
      <details className="product-method"><summary>{tr(locale, "How operating state is inferred", "Cara kondisi operasi ditentukan")}</summary><div>
        {locale === "id" ? (
          <>
            <strong>Kondisi Operasi != Status Alarm (Metode Agregasi):</strong> Setiap sampel telemetri mentah (~0.1 Hz)
            diklasifikasikan dengan aturan heuristik <code>Motor_current</code> (<code>&lt;1.0 A</code> off,{" "}
            <code>1.0–&lt;5.5 A</code> offloaded, <code>5.5–&lt;8.5 A</code> loaded, <code>&gt;=8.5 A</code> starting).
            Pada setiap window 60 detik, <code>window_state</code> diagregasikan secara deterministik menggunakan{" "}
            <strong>modus (mode)</strong> kondisi sampel mentah di dalam <code>[window_start, window_end)</code> (seri
            diputus ke sampel terakhir) — <strong>bukan</strong> ambang rata-rata <code>Motor_current_mean</code>. Ini
            adalah konteks operasi, bukan label kerusakan PLC.
          </>
        ) : (
          <>
            <strong>Operating State != Anomaly Status (Aggregation Method):</strong> Each raw telemetry sample
            (~0.1 Hz) is classified by <code>Motor_current</code> heuristics (<code>&lt;1.0 A</code> off,{" "}
            <code>1.0–&lt;5.5 A</code> offloaded, <code>5.5–&lt;8.5 A</code> loaded,{" "}
            <code>&gt;=8.5 A</code> starting). In Phase 1.6 &amp; Historical Replay, each 60 s{" "}
            <code>window_state</code> is aggregated as the deterministic <strong>mode</strong> of raw sample
            states inside <code>[window_start, window_end)</code> (breaking ties to the last sample&apos;s state) —{" "}
            <strong>not</strong> by thresholding <code>Motor_current_mean</code>. Operating state is context, not a
            PLC failure label.
          </>
        )}
      </div></details>

      {replay ? (
        <div
          className="card"
          data-testid="operating-state-confirmed-card"
          data-sync-state={syncState}
          style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10 }}
        >
          <div>
            <div className="kpi-label">
              {syncState === "failed"
                ? tr(locale, `Last Confirmed Window (${replay.cursor_window_end} · obs ${replay.cursor_idx}) · Request Failed`, `Window Terkonfirmasi Terakhir (${replay.cursor_window_end} · obs ${replay.cursor_idx}) · Permintaan Gagal`)
                : syncing
                ? tr(locale, `Last Confirmed Window (${replay.cursor_window_end} · obs ${replay.cursor_idx}) · Updating to obs ${requestedCursorIdx ?? "..."}`, `Window Terkonfirmasi Terakhir (${replay.cursor_window_end} · obs ${replay.cursor_idx}) · Menunggu obs ${requestedCursorIdx ?? "..."}`)
                : tr(locale, `Confirmed Replay Window (${replay.cursor_window_end} · obs ${replay.cursor_idx})`, `Window Replay Terkonfirmasi (${replay.cursor_window_end} · obs ${replay.cursor_idx})`)}
            </div>
            <div style={{ display: "flex", gap: 10, marginTop: 6 }}>
              <OperatingStateBadge state={replay.current.operating_state ?? replay.current.window_state} />
              <DetectionBadge status={replay.current.detection_status} simple={viewMode === "simple"} />
            </div>
          </div>
          <div className="font-mono-num" style={{ fontSize: 13 }}>
            {tr(locale, "Motor current mean", "Rata-rata arus motor")}: <strong>{formatNum(replay.current.Motor_current_mean, 3)} A</strong>
          </div>
        </div>
      ) : (
        <div className="card" style={{ color: "var(--ui-muted)", fontSize: 12 }}>
          {syncState === "failed"
            ? tr(locale, `Failed to synchronize initial operating-state snapshot for obs ${requestedCursorIdx ?? "..."}.`, `Gagal menyelaraskan snapshot kondisi operasi awal untuk obs ${requestedCursorIdx ?? "..."}.`)
            : tr(locale, `Synchronizing confirmed operating-state snapshot for obs ${requestedCursorIdx ?? "..."}...`, `Menyelaraskan snapshot kondisi operasi terkonfirmasi untuk obs ${requestedCursorIdx ?? "..."}...`)}
        </div>
      )}

      <div className="grid-2">
        <div className="card">
          <div className="card-title">
            <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
              <BarChart3 size={15} color="var(--ui-cyan)" />
              {tr(locale, "Operating state distribution (training only)", "Distribusi kondisi operasi (data training)")}
            </span>
          </div>
          <PlotlyChart
            height={280}
            data={[
              {
                x: counts.map((c) => c.state.toUpperCase()),
                y: counts.map((c) => (totalRows > 0 ? (c.rows / totalRows) * 100 : 0)),
                text: counts.map(
                  (c) => `${totalRows > 0 ? ((c.rows / totalRows) * 100).toFixed(2) : "0.00"}% (${c.rows.toLocaleString()})`
                ),
                textposition: "outside",
                type: "bar",
                marker: { color: counts.map((c) => TOKENS.state[c.state] ?? TOKENS.status.unknown) },
              },
            ]}
            layout={{
              yaxis: { title: "Share of Training Readings (%)", range: [0, 75] },
            }}
          />
        </div>

        <div className="card">
          <div className="card-title">
            <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
              <Table2 size={15} color="var(--ui-accent-text)" />
              {tr(locale, "State definitions and R0 reference", "Definisi kondisi dan referensi R0")}
            </span>
          </div>
          <table className="data-table">
            <thead>
              <tr>
                <th>{tr(locale, "State", "Kondisi")}</th>
                <th>{tr(locale, "Motor Current Rule", "Aturan Arus Motor")}</th>
                <th>{tr(locale, "Train Rows", "Baris Training")}</th>
                <th>{tr(locale, "R0 Median Rate (bar/min)", "Laju Median R0 (bar/mnt)")}</th>
                <th>{tr(locale, "Supported", "Didukung")}</th>
              </tr>
            </thead>
            <tbody>
              {[
                { st: "off", rule: "< 1.0 A" },
                { st: "offloaded", rule: "1.0 – < 5.5 A" },
                { st: "loaded", rule: "5.5 – < 8.5 A" },
                { st: "starting", rule: ">= 8.5 A" },
              ].map((spec) => {
                const cnt = counts.find((c) => c.state === spec.st)?.rows ?? 0;
                const ref = overview.recovery_reference.find((r) => r.state === spec.st);
                return (
                  <tr key={spec.st}>
                    <td style={{ fontWeight: 700, color: chartInk(TOKENS.state[spec.st] ?? TOKENS.status.unknown, palette) }}>
                      {spec.st.toUpperCase()}
                    </td>
                    <td className="font-mono-num">{spec.rule}</td>
                    <td className="font-mono-num">{cnt.toLocaleString()}</td>
                    <td className="font-mono-num">
                      {ref ? formatNum(ref.median, 4) : tr(locale, "Unsupported (<30)", "Tidak didukung (<30)")}
                    </td>
                    <td>{ref ? tr(locale, "Yes", "Ya") : tr(locale, "No (6 rows)", "Tidak (6 baris)")}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <div className="card-title">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
            <Clock size={15} color="var(--ui-cyan)" />
            {tr(locale, "Operating state history (up to selected time)", "Riwayat kondisi operasi (hingga waktu terpilih)")}
          </span>
        </div>
        <PlotlyChart
          height={240}
          data={[
            {
              x: rows.map((r) => r.window_end),
              y: rows.map((r) => (r.window_state in stateMap ? stateMap[r.window_state] : -1)),
              mode: "markers",
              type: "scatter",
              marker: {
                size: 6,
                color: rows.map((r) => TOKENS.state[r.window_state] ?? TOKENS.status.unknown),
              },
            },
          ]}
          layout={{
            yaxis: {
              tickvals: [-1, 0, 1, 2, 3],
              ticktext: ["UNKNOWN", "OFF", "OFFLOADED", "LOADED", "STARTING"],
            },
          }}
        />
      </div>
    </div>
  );
}
