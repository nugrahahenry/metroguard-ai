import { useState } from "react";
import { ArrowLeft, ArrowRight, BarChart3, Bookmark, BookOpen, CircleHelp, Compass, Layers, ShieldAlert, Workflow } from "lucide-react";
import { useExperience } from "../experience";
import { tr } from "../display";
import type { AppMetadata } from "../types";

declare const __APP_VERSION__: string;
declare const __DESIGN_SYSTEM__: string;

interface HelpViewProps {
  appMetadata?: AppMetadata;
  onStartEvent4Walkthrough?: (action: "m01_first_alarm" | "e06_comparison") => void;
  onBackToOverview: () => void;
}

export function HelpView({ appMetadata, onStartEvent4Walkthrough, onBackToOverview }: HelpViewProps) {
  const { locale } = useExperience();
  const [activeTopic, setActiveTopic] = useState<string>("all");

  const versionStr = appMetadata?.app_version ?? (typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "2.0.0");
  const designSystem = appMetadata?.design_system ?? (typeof __DESIGN_SYSTEM__ !== "undefined" ? __DESIGN_SYSTEM__ : "Porto Rail Intelligence V2.0");
  const buildCommit = appMetadata?.build_commit ?? "local";
  const freezeCommit = appMetadata?.scientific_freeze_commit ?? "d721d17c486b94ea9ce791da7ceb5fa9c204a836";
  const freezeTag = appMetadata?.scientific_freeze_tag ?? "release-scientific-freeze";
  const selectedCandidate = appMetadata?.selected_candidate ?? "M01_R2_residual_k3";

  const sections: Array<{ id: string; group: "workflow" | "semantics" | "about"; title: string; body: string }> = [
    {
      id: "quick-start",
      group: "workflow",
      title: tr(locale, "1. Quick start", "1. Mulai cepat"),
      body: tr(
        locale,
        "Begin on Overview to inspect the underfloor Air Production Unit (APU) and synchronized AI decision evidence. Use Event Investigation or the timeline bar to jump to documented intervals, then trace sensor dynamics in Historical Replay, Sensor Explorer, and Recovery Analysis.",
        "Mulai dari Ringkasan untuk memeriksa Air Production Unit (APU) di bawah lantai kereta serta bukti keputusan AI yang tersinkronisasi. Gunakan Investigasi Kejadian atau bilah lini masa untuk melompat ke interval terdokumentasi, lalu telusuri dinamika sensor di Replay Historis, Eksplorasi Sensor, dan Analisis Recovery.",
      ),
    },
    {
      id: "navigation",
      group: "workflow",
      title: tr(locale, "2. Workstation navigation", "2. Navigasi workstation"),
      body: tr(
        locale,
        "Seven analysis views share a single confirmed observation cursor: Overview / Asset Intelligence, Historical Replay, Sensor Explorer, Operating State, Recovery Analysis, Model Comparison, and Event Investigation. Selecting an APU component never alters the timeline cursor.",
        "Tujuh halaman analisis berbagi satu posisi observasi terkonfirmasi: Ringkasan / Intelijen Aset, Replay Historis, Eksplorasi Sensor, Kondisi Operasi, Analisis Recovery, Perbandingan Model, dan Investigasi Kejadian. Memilih komponen APU tidak pernah mengubah posisi waktu replay.",
      ),
    },
    {
      id: "persona-detail",
      group: "workflow",
      title: tr(locale, "3. Persona and detail mode", "3. Persona dan mode detail"),
      body: tr(
        locale,
        "Supervisor highlights priority action cues; Engineer highlights physical telemetry and asset states; Researcher unlocks raw model identifiers, aggregate benchmark cards, and scope scatter plots. Detail Mode (Simple vs Engineering view) adjusts technical explanation depth independently and persists across persona switches.",
        "Supervisor menyorot prioritas pemeriksaan; Engineer menyorot telemetri fisik dan kondisi aset; Peneliti membuka identitas model mentah, kartu benchmark agregat, dan scatter cakupan. Mode Detail (Ringkas vs Engineering) mengatur kedalaman penjelasan secara independen dan tersimpan saat persona berganti.",
      ),
    },
    {
      id: "replay-controls",
      group: "workflow",
      title: tr(locale, "4. Historical replay controls", "4. Kontrol replay historis"),
      body: tr(
        locale,
        "Play/Pause advances under bounded request backpressure so slow responses never starve confirmed snapshots. Manual −15/+15 obs steps, timeline scrubbing, lookback switches, and event jumps abort obsolete requests and keep requested vs last-confirmed state distinct until confirmed.",
        "Putar/Jeda berjalan dengan mekanisme backpressure terukur sehingga respons lambat tidak membuat pembaruan snapshot terhenti. Langkah manual −15/+15 obs, penggeser lini masa, penggantian lookback, dan lompatan kejadian membatalkan permintaan usang serta membedakan status diminta dan terkonfirmasi terakhir.",
      ),
    },
    {
      id: "windows",
      group: "semantics",
      title: tr(locale, "5. Observation and window definitions", "5. Definisi observasi dan window"),
      body: tr(
        locale,
        "One observation (obs) is one usable non-overlapping 60-second window (requires balanced ~0.1 Hz sampling continuity). Empty calendar intervals or rejected intervals create explicit continuity breaks; values are never interpolated across gaps.",
        "Satu observasi (obs) adalah satu window 60 detik non-tumpang-tindih yang layak (memerlukan kontinuitas sampel ~0,1 Hz yang utuh). Interval kalender kosong atau yang ditolak memunculkan pemutusan kontinuitas eksplisit; nilai tidak pernah diinterpolasi melintasi gap.",
      ),
    },
    {
      id: "speed-calendar",
      group: "semantics",
      title: tr(locale, "6. Replay speed and calendar-time distinction", "6. Kecepatan replay vs waktu kalender"),
      body: tr(
        locale,
        "Replay speed (1x, 5x, 20x, 60x) advances N observed windows per tick—not calendar minutes per second. Because multi-hour telemetry gaps exist in UCI MetroPT-3, consecutive obs indices may jump forward across calendar time.",
        "Kecepatan replay (1x, 5x, 20x, 60x) memajukan N window teramati per tick—bukan menit kalender per detik. Karena dataset UCI MetroPT-3 memiliki gap multi-jam, indeks obs berurutan dapat melompati selang waktu kalender.",
      ),
    },
    {
      id: "operating-states",
      group: "semantics",
      title: tr(locale, "7. Operating state definitions", "7. Definisi kondisi operasi"),
      body: tr(
        locale,
        "Operating states are deterministic rules on raw Motor_current (~0.1 Hz): OFF (<1.0 A), OFFLOADED (1.0–<5.5 A), LOADED (5.5–<8.5 A), STARTING (>=8.5 A). Each 60 s window uses the modal sample state inside that minute. Operating state provides operational context and is not a PLC failure label.",
        "Kondisi operasi diturunkan secara deterministik dari arus motor mentah (~0,1 Hz): OFF (<1,0 A), OFFLOADED (1,0–<5,5 A), LOADED (5,5–<8,5 A), STARTING (>=8,5 A). Setiap window 60 detik memakai modus kondisi sampel pada menit tersebut. Kondisi operasi adalah konteks operasional, bukan label kerusakan PLC.",
      ),
    },
    {
      id: "recovery-math",
      group: "semantics",
      title: tr(locale, "8. Actual recovery rate, reference rate and pair-level deficit", "8. Laju recovery aktual, referensi, dan defisit per pasangan"),
      body: tr(
        locale,
        "Actual rate (dReservoirs/dt in bar/min) measures 60 s pressure change across continuous sample pairs. Expected reference rate comes strictly from model-matched training tables (R2 uses state + pressure_bin + age_bin; frozen E06/E03 use R0 state-only). Pair-level deficit is max(0, expected − actual) evaluated only on supported pairs.",
        "Laju aktual (dReservoirs/dt dalam bar/menit) mengukur perubahan tekanan 60 detik pada pasangan sampel kontinu. Laju referensi berasal ketat dari tabel training sesuai famili model (R2 memakai state + bin tekanan + usia; E06/E03 terdahulu memakai R0 berbasis state). Defisit dihitung sebagai max(0, ekspektasi − aktual) hanya pada pasangan yang didukung.",
      ),
    },
    {
      id: "unknown-handling",
      group: "semantics",
      title: tr(locale, "9. Data support and unknown handling", "9. Dukungan data dan penanganan status unknown"),
      body: tr(
        locale,
        "When 0 supported reference pairs exist (e.g., unsupported regime in review), detection_status stays explicitly UNKNOWN, score remains null (never zero-filled), and temporal persistence streaks reset to 0. Unknown never degenerates into No Alarm.",
        "Bila terdapat 0 pasangan referensi pendukung, detection_status dipertahankan sebagai UNKNOWN, skor tetap null (tidak diisi nol), dan penghitung persistensi direset ke 0. Status Unknown tidak pernah dianggap sebagai Tidak Ada Alarm.",
      ),
    },
    {
      id: "model-comparison",
      group: "semantics",
      title: tr(locale, "10. Model Comparison interpretation", "10. Interpretasi Perbandingan Model"),
      body: tr(
        locale,
        "Model Comparison strictly isolates three provenance scopes: Exploratory historical evaluation (retrospective global P99.5, native support), Previously reviewed benchmark (frozen E00–E06, all eligible), and Development diagnostics (pre-event Fold A / Fold B common support). Lower fold MAE does not automatically imply higher leak recall.",
        "Perbandingan Model memisahkan tiga cakupan pembuktian: Evaluasi historis eksploratif (P99.5 global retrospektif, dukungan native), Benchmark yang telah ditinjau (E00–E06 beku, all eligible), dan Diagnostik pengembangan (Fold A/B pra-kejadian). MAE fold yang lebih kecil tidak otomatis menjamin recall kebocoran lebih tinggi.",
      ),
    },
    {
      id: "event-walkthrough",
      group: "workflow",
      title: tr(locale, "11. Event Investigation walkthrough (Event 4)", "11. Panduan investigasi kejadian (Event 4)"),
      body: tr(
        locale,
        "Event 4 (2020-07-15 14:30:00–19:00:00) illustrates why contextual R2 recovery helps when pressure fails to recover steadily under load: M01_R2_residual_k3 triggers its first confirmed alarm at 2020-07-15 15:02:00 (+32 min delay), whereas legacy E06_STRL (k=3) records at most 2 consecutive raw hits and misses the interval. Use the guided walkthrough buttons below to jump straight to verified evidence—this reveals historical anomaly timing, not diagnosed physical component damage.",
        "Event 4 (2020-07-15 14:30:00–19:00:00) menunjukkan peran recovery kontekstual R2 saat tekanan gagal pulih normal: M01_R2_residual_k3 mencatat alarm terkonfirmasi pertama pada 2020-07-15 15:02:00 (jeda +32 menit), sedangkan model terdahulu E06_STRL (k=3) hanya mencapai streak 2 dan melewatkan interval. Gunakan tombol panduan di bawah untuk langsung meninjau bukti terverifikasi—ini menunjukkan waktu anomali historis, bukan diagnosis kerusakan komponen fisik.",
      ),
    },
    {
      id: "limitations",
      group: "about",
      title: tr(locale, "12. Scientific limitations", "12. Keterbatasan ilmiah"),
      body: tr(
        locale,
        "All results come from historical UCI MetroPT-3 evaluation where four failure intervals were previously inspected (not an untouched prospective test set). Non-event alarms are not verified false positives, No Active Alarm never guarantees asset health, and the workstation is a research & inspection demonstrator rather than a live safety system.",
        "Seluruh hasil berasal dari evaluasi historis dataset UCI MetroPT-3 di mana empat interval kejadian telah ditinjau sebelumnya (bukan set uji prospektif baru). Alarm di luar kejadian bukan false positive terverifikasi, status Tanpa Alarm tidak menjamin aset sehat, dan workstation ini adalah alat riset/inspeksi, bukan sistem keselamatan langsung.",
      ),
    },
    {
      id: "about",
      group: "about",
      title: tr(locale, "13. Application version and About", "13. Versi aplikasi dan Tentang"),
      body: tr(
        locale,
        `Application: MetroGuard AI Workstation v${versionStr} (${designSystem}) · Build commit: ${buildCommit} · Scientific configuration: ${freezeTag} (${freezeCommit.slice(0, 7)}), candidate ${selectedCandidate} (Global P99.5 = 0.96134 bar/min, persistence k=3).`,
        `Aplikasi: MetroGuard AI Workstation v${versionStr} (${designSystem}) · Commit build: ${buildCommit} · Konfigurasi ilmiah: ${freezeTag} (${freezeCommit.slice(0, 7)}), kandidat terpilih ${selectedCandidate} (P99.5 Global = 0.96134 bar/menit, persistensi k=3).`,
      ),
    },
  ];

  const visibleSections = activeTopic === "all" ? sections : sections.filter((s) => s.group === activeTopic);

  return (
    <div className="workspace-page" data-testid="help-page">
      <div className="view-header">
        <div className="view-header-copy">
          <h1>{tr(locale, "Help Center & Guided Walkthrough", "Pusat Bantuan & Panduan Terarah")}</h1>
          <p>
            {tr(
              locale,
              "Usage guide, dataset definitions, model interpretation, scientific limitations, and interactive Event 4 walkthrough.",
              "Panduan penggunaan, definisi data historis, interpretasi model, batasan ilmiah, dan tur interaktif studi kasus Event 4.",
            )}
          </p>
        </div>
        <div className="view-header-context">
          <button
            type="button"
            className="btn"
            data-testid="help-back-overview"
            onClick={onBackToOverview}
          >
            <ArrowLeft size={14} />
            {tr(locale, "Back to Overview", "Kembali ke Ringkasan")}
          </button>
        </div>
      </div>

      {/* Guided Event 4 Walkthrough Action Box */}
      <section className="help-walkthrough-box" data-testid="help-event4-walkthrough">
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700, fontSize: 13 }}>
          <Compass size={16} color="var(--ui-accent-text)" />
          <span>{tr(locale, "Interactive Event 4 Guided Walkthrough", "Panduan Interaktif Studi Kasus Event 4")}</span>
        </div>
        <p>
          {tr(
            locale,
            "Verify the historical comparison on Event 4 directly: M01_R2_residual_k3 triggers first alarm at 2020-07-15 15:02:00 (+32 min delay), while E06_STRL misses the interval (historical anomaly evidence, not physical component damage diagnosis).",
            "Tinjau perbandingan historis pada Event 4 secara langsung: M01_R2_residual_k3 memicu alarm pertama pada 2020-07-15 15:02:00 (jeda +32 menit), sedangkan E06_STRL melewatkan interval (bukti anomali historis, bukan diagnosis kerusakan komponen fisik).",
          )}
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <button
            type="button"
            className="btn btn-primary"
            data-testid="help-walkthrough-m01"
            onClick={() => onStartEvent4Walkthrough?.("m01_first_alarm")}
          >
            <BookOpen size={14} />
            {tr(locale, "Inspect M01+k3 First Alarm (15:02:00, +32m)", "Periksa Alarm Pertama M01+k3 (15:02:00, +32m)")}
            <ArrowRight size={13} />
          </button>
          <button
            type="button"
            className="btn"
            data-testid="help-walkthrough-e06"
            onClick={() => onStartEvent4Walkthrough?.("e06_comparison")}
          >
            {tr(locale, "Compare with E06_STRL Missed Event", "Bandingkan dengan E06_STRL (Terlewat)")}
            <ArrowRight size={13} />
          </button>
        </div>
      </section>

      <div className="help-topic-tabs" role="tablist" aria-label={tr(locale, "Help topics", "Topik bantuan")}>
        {([
          ["all", tr(locale, "All 13 sections", "Semua 13 bagian"), Layers],
          ["workflow", tr(locale, "Workflow & guides", "Alur kerja & panduan"), Workflow],
          ["semantics", tr(locale, "Metrics & data semantics", "Metrik & semantik data"), BarChart3],
          ["about", tr(locale, "Limitations & version", "Batasan & versi"), ShieldAlert],
        ] as const).map(([key, label, TabIcon]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={activeTopic === key}
            className={`btn ${activeTopic === key ? "btn-primary" : ""}`}
            onClick={() => setActiveTopic(key)}
          >
            <TabIcon size={14} />
            {label}
          </button>
        ))}
      </div>

      <div className="help-sections-grid">
        {visibleSections.map((sec) => (
          <article key={sec.id} className="help-section-card" data-testid={`help-section-${sec.id}`}>
            <h3 style={{ display: "flex", alignItems: "center", gap: 7 }}>
              <Bookmark size={14} color="var(--ui-cyan)" style={{ flexShrink: 0 }} />
              <span>{sec.title}</span>
            </h3>
            <p>{sec.body}</p>
          </article>
        ))}
      </div>

      <div className="card settings-footer-bar">
        <div className="settings-inline-note" data-testid="help-version-footer">
          <CircleHelp size={12} style={{ display: "inline", marginRight: 5 }} />
          App v{versionStr} ({buildCommit}) · Scientific Freeze {freezeCommit.slice(0, 7)} ({selectedCandidate})
        </div>
        <button type="button" className="btn btn-primary" onClick={onBackToOverview}>
          {tr(locale, "Return to Overview", "Kembali ke Ringkasan")}
        </button>
      </div>
    </div>
  );
}
