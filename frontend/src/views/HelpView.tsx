import { useState } from "react";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Bookmark,
  BookOpen,
  Compass,
  History,
  Layers,
  Search,
  ShieldAlert,
  TrainFront,
  Workflow,
} from "lucide-react";
import { useExperience } from "../experience";
import { tr } from "../display";

interface HelpViewProps {
  onStartEvent4Walkthrough?: (action: "m01_first_alarm" | "e06_comparison") => void;
  onBackToOverview: () => void;
  onNavigate?: (page: "overview" | "replay" | "sensors" | "state" | "recovery" | "comparison" | "events" | "settings") => void;
}

export function HelpView({ onStartEvent4Walkthrough, onBackToOverview, onNavigate }: HelpViewProps) {
  const { locale } = useExperience();
  const [activeTopic, setActiveTopic] = useState<string>("all");

  const flowSteps = [
    {
      step: "01",
      target: "overview" as const,
      icon: TrainFront,
      title: tr(locale, "Inspect 3D Asset & Status", "Periksa Aset 3D & Status"),
      desc: tr(
        locale,
        "Start at Overview to inspect the roof-mounted Air Production Unit (APU) and clear alarm indicators.",
        "Mulai di Ringkasan untuk memeriksa unit APU di atas atap kereta dan status alarm utama.",
      ),
    },
    {
      step: "02",
      target: "replay" as const,
      icon: History,
      title: tr(locale, "Play Historical Timeline", "Putar Lini Masa Historis"),
      desc: tr(
        locale,
        "Use Play or drag the timeline slider at the top to watch sensor pressure and alarms move over time.",
        "Tekan Putar atau geser bilah waktu di atas untuk memantau perubahan tekanan dan alarm secara historis.",
      ),
    },
    {
      step: "03",
      target: "sensors" as const,
      icon: Activity,
      title: tr(locale, "Check Sensors & Recovery", "Cek Sensor & Pemulihan"),
      desc: tr(
        locale,
        "Compare reservoir pressure against compressor current and verify whether recovery lags behind normal expectations.",
        "Bandingkan grafik tekanan dan arus motor serta lihat apakah pemulihan tekanan melambat dari batas normal.",
      ),
    },
    {
      step: "04",
      target: "events" as const,
      icon: Search,
      title: tr(locale, "Investigate Event Cases", "Investigasi Studi Kasus"),
      desc: tr(
        locale,
        "Inspect the four documented air-leak intervals directly and compare detection delays across models.",
        "Buka empat kejadian kebocoran udara terdokumentasi dan bandingkan kecepatan deteksi antar model.",
      ),
    },
  ];

  const sections: Array<{ id: string; group: "workflow" | "semantics" | "about"; title: string; body: string }> = [
    {
      id: "quick-start",
      group: "workflow",
      title: tr(locale, "1. Quick start", "1. Mulai cepat"),
      body: tr(
        locale,
        "Start on Overview to inspect the 3D trainset and alarm status, then press Play or jump to a documented event from Event Investigation.",
        "Buka Ringkasan untuk memeriksa kondisi kereta 3D dan status alarm, lalu tekan Putar di bilah waktu atas atau lompat ke kejadian dari menu Investigasi Kejadian.",
      ),
    },
    {
      id: "navigation",
      group: "workflow",
      title: tr(locale, "2. Shared workstation timeline", "2. Navigasi lini masa bersama"),
      body: tr(
        locale,
        "All seven analysis pages follow the exact same observation cursor at the top bar. Clicking 3D APU parts never alters your timeline position.",
        "Seluruh tujuh halaman analisis mengikuti satu posisi waktu yang sama di bilah atas. Memilih komponen APU 3D hanya menyorot komponen tanpa mengubah waktu replay.",
      ),
    },
    {
      id: "persona-detail",
      group: "workflow",
      title: tr(locale, "3. Simple vs Engineering view & Roles", "3. Mode Ringkas vs Engineering & Peran"),
      body: tr(
        locale,
        "Simple view hides formulas and dense text for fast review. Switch to Engineering view or Peneliti role in Settings whenever you need technical equations and calibration curves.",
        "Mode Ringkas (bawaan) menyembunyikan rumus dan penjelasan panjang agar cepat dibaca. Buka Pengaturan untuk berpindah ke Mode Engineering atau peran Peneliti bila membutuhkan rumus rinci.",
      ),
    },
    {
      id: "replay-controls",
      group: "workflow",
      title: tr(locale, "4. Replay controls", "4. Kontrol pemutaran historis"),
      body: tr(
        locale,
        "Play advances smoothly without request pileups. Manual steps (-15 / +15 obs), slider scrubbing, and event jumps cancel older requests automatically.",
        "Tombol Putar berjalan mulus tanpa penumpukan permintaan. Langkah manual (-15 / +15 obs), geser lini masa, dan lompat ke kejadian otomatis membatalkan permintaan lama.",
      ),
    },
    {
      id: "windows",
      group: "semantics",
      title: tr(locale, "5. What one observation means", "5. Arti satu observasi (obs)"),
      body: tr(
        locale,
        "One observation summarizes a continuous 60-second window of telemetry readings. Missing periods are kept explicit as gaps and are never filled with synthetic guesses.",
        "Satu observasi merangkum 60 detik data sensor yang kontinu. Jika ada selang waktu kosong pada rekaman asli, grafik menampilkannya sebagai jeda tanpa angka buatan.",
      ),
    },
    {
      id: "speed-calendar",
      group: "semantics",
      title: tr(locale, "6. Playback speed vs clock time", "6. Kecepatan putar vs jam kalender"),
      body: tr(
        locale,
        "Speed choices (1x, 5x, 20x, 60x) step forward by N recorded windows per tick. Multi-hour recording gaps in the dataset can advance the clock across several hours in one step.",
        "Pilihan kecepatan (1x, 5x, 20x, 60x) melompat N window rekaman per langkah. Karena dataset asli memiliki jeda antar-jam, waktu jam bisa melompat melewati jeda tersebut.",
      ),
    },
    {
      id: "operating-states",
      group: "semantics",
      title: tr(locale, "7. Compressor operating states", "7. Kategori kondisi operasi kompresor"),
      body: tr(
        locale,
        "Operating states reflect motor current activity: OFF (<1.0 A), OFFLOADED (1.0 to <5.5 A), LOADED (5.5 to <8.5 A), and STARTING (>=8.5 A). This shows workload context, not a failure label.",
        "Kondisi operasi membaca level arus motor: OFF (<1,0 A), OFFLOADED (1,0–<5,5 A), LOADED (5,5–<8,5 A), dan STARTING (>=8,5 A). Status ini menunjukkan konteks kerja mesin, bukan kerusakan.",
      ),
    },
    {
      id: "recovery-math",
      group: "semantics",
      title: tr(locale, "8. Pressure recovery deficit", "8. Cara kerja deteksi pemulihan tekanan"),
      body: tr(
        locale,
        "The model compares actual 1-minute pressure change against expected behavior for the active state, pressure band, and compressor age. Positive deficit means pressure climbed slower than normal.",
        "Model membandingkan perubahan tekanan aktual per menit dengan pola normal sesuai kondisi kerja, level tekanan, dan durasi operasi. Defisit muncul saat tekanan gagal pulih secepat kondisi normal.",
      ),
    },
    {
      id: "unknown-handling",
      group: "semantics",
      title: tr(locale, "9. Unknown status handling", "9. Penanganan data Unknown"),
      body: tr(
        locale,
        "When an operating condition has no valid reference history, detection status stays explicitly Unknown rather than pretending there is No Alarm.",
        "Jika sebuah kondisi kerja tidak memiliki cukup data pembanding, sistem menampilkan status Tidak Diketahui dan tidak menyamakannya dengan kondisi aman.",
      ),
    },
    {
      id: "model-comparison",
      group: "semantics",
      title: tr(locale, "10. Separated comparison scopes", "10. Pemisahan cakupan Perbandingan Model"),
      body: tr(
        locale,
        "Model Comparison keeps Exploratory evaluation, Previously reviewed benchmarks, and Pre-event diagnostics in separate tabs so different test rules are never mixed.",
        "Halaman Perbandingan Model memisahkan Evaluasi Eksploratif, Benchmark Terdahulu, dan Diagnostik Pra-Kejadian agar hasil dari protokol uji berbeda tidak tercampur.",
      ),
    },
    {
      id: "event-walkthrough",
      group: "workflow",
      title: tr(locale, "11. Event 4 guided case study", "11. Studi kasus Kejadian 4"),
      body: tr(
        locale,
        "During Event 4 (2020-07-15 14:30–19:00), Contextual Recovery Detection raises its confirmed alarm at 15:02 (+32 min delay) after 3 sustained minutes, while legacy E06 reaches only 2 consecutive hits and misses the interval.",
        "Pada Kejadian 4 (15 Jul 2020, 14:30–19:00), model Pemulihan Kontekstual mendeteksi anomali pada pukul 15:02 (jeda +32 mnt) setelah melewati 3 menit berturut-turut, sedangkan pembanding E06 terhenti di streak 2 sehingga terlewat.",
      ),
    },
    {
      id: "limitations",
      group: "about",
      title: tr(locale, "12. Scope & limitations", "12. Batasan ilmiah sistem"),
      body: tr(
        locale,
        "Metrics come from historical evaluation of UCI MetroPT-3 telemetry rather than a live train sensor stream. Alarms signal historical behavior anomalies and do not diagnose broken physical hardware.",
        "Seluruh angka berasal dari evaluasi data historis UCI MetroPT-3 dan bukan aliran sensor kereta langsung. Peringatan alarm menunjukkan penyimpangan pola historis, bukan diagnosis komponen fisik yang rusak.",
      ),
    },
    {
      id: "about",
      group: "about",
      title: tr(locale, "13. About MetroGuard AI", "13. Tentang MetroGuard AI"),
      body: tr(
        locale,
        "MetroGuard AI is a predictive-maintenance inspection demonstrator designed around Porto metro compressor telemetry and contextual pressure-recovery detection.",
        "MetroGuard AI adalah workstation demonstrator inspeksi prediktif berbasis telemetri kompresor kereta metro dan deteksi defisit pemulihan tekanan kontekstual.",
      ),
    },
  ];

  const visibleSections = activeTopic === "all" ? sections : sections.filter((s) => s.group === activeTopic);

  return (
    <div className="workspace-page" data-testid="help-page">
      <div className="view-header">
        <div className="view-header-copy">
          <h1>{tr(locale, "Help Center & Guided Flow", "Pusat Bantuan & Alur Penggunaan")}</h1>
          <p>
            {tr(
              locale,
              "Step-by-step interactive workflow, plain definitions, and case walkthroughs for using MetroGuard AI easily.",
              "Alur kerja interaktif, penjelasan konsep tanpa istilah berbelit, serta panduan tur studi kasus untuk memahami seluruh fitur dashboard.",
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

      {/* Animated Visual Workflow Diagram */}
      <section className="card help-flow-panel" data-testid="help-workflow-flow">
        <div className="card-title">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
            <Workflow size={16} color="var(--ui-cyan)" />
            {tr(locale, "Recommended Analysis Flow (Click any step to jump)", "Alur Penggunaan Dashboard (Klik langkah untuk langsung menuju halaman)")}
          </span>
        </div>
        <div className="help-flow-grid">
          {flowSteps.map((item, idx) => {
            const StepIcon = item.icon;
            return (
              <div key={item.step} className="help-flow-item-wrap">
                <button
                  type="button"
                  className="help-flow-card"
                  style={{ animationDelay: `${idx * 80}ms` }}
                  onClick={() => onNavigate?.(item.target)}
                >
                  <div className="help-flow-top">
                    <span className="help-flow-badge">{item.step}</span>
                    <StepIcon size={16} color="var(--ui-cyan)" />
                  </div>
                  <strong>{item.title}</strong>
                  <p>{item.desc}</p>
                </button>
                {idx < flowSteps.length - 1 && (
                  <div className="help-flow-connector" aria-hidden="true">
                    <ArrowRight size={16} className="help-flow-arrow-icon" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Guided Event 4 Walkthrough Action Box */}
      <section className="help-walkthrough-box" data-testid="help-event4-walkthrough">
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700, fontSize: 13.5 }}>
          <Compass size={16} color="var(--ui-accent-text)" />
          <span>{tr(locale, "Interactive Event 4 Case Walkthrough", "Tur Interaktif Studi Kasus Kejadian 4")}</span>
        </div>
        <p>
          {tr(
            locale,
            "Jump straight into Event 4 to verify how Contextual Recovery Detection catches the leak at 15:02 (+32 min delay), while the older E06 comparator misses it.",
            "Coba langsung pada Kejadian 4 untuk membandingkan bagaimana model Pemulihan Kontekstual mendeteksi anomali pukul 15:02 (+32 mnt), sementara pembanding terdahulu terlewat.",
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
            {tr(locale, "Inspect First Alarm (15:02:00, +32m)", "Periksa Alarm Pertama (15:02:00, +32m)")}
            <ArrowRight size={13} />
          </button>
          <button
            type="button"
            className="btn"
            data-testid="help-walkthrough-e06"
            onClick={() => onStartEvent4Walkthrough?.("e06_comparison")}
          >
            {tr(locale, "Compare with Missed E06 Baseline", "Bandingkan dengan Pembanding Terlewat (E06)")}
            <ArrowRight size={13} />
          </button>
        </div>
      </section>

      <div className="help-topic-tabs" role="tablist" aria-label={tr(locale, "Help topics", "Topik bantuan")}>
        {([
          ["all", tr(locale, "All 13 sections", "Semua 13 panduan"), Layers],
          ["workflow", tr(locale, "Workflow & usage", "Alur penggunaan"), Workflow],
          ["semantics", tr(locale, "Data & concepts", "Konsep & data"), BarChart3],
          ["about", tr(locale, "Scope & about", "Batasan & info"), ShieldAlert],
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
        {visibleSections.map((sec, idx) => (
          <article
            key={sec.id}
            className="help-section-card help-card-animated"
            style={{ animationDelay: `${Math.min(idx, 8) * 35}ms` }}
            data-testid={`help-section-${sec.id}`}
          >
            <h3 style={{ display: "flex", alignItems: "center", gap: 7 }}>
              <Bookmark size={14} color="var(--ui-cyan)" style={{ flexShrink: 0 }} />
              <span>{sec.title}</span>
            </h3>
            <p>{sec.body}</p>
          </article>
        ))}
      </div>

      <div className="card settings-footer-bar help-cta-footer" data-testid="help-next-actions">
        <div>
          <strong style={{ fontSize: 13.5, display: "block", color: "var(--ui-text)" }}>
            {tr(locale, "Ready to explore MetroGuard AI?", "Siap menjelajahi MetroGuard AI?")}
          </strong>
          <span className="product-note">
            {tr(
              locale,
              "Head back to the 3D Asset Overview to watch live historical playback or tailor views in Settings.",
              "Kembali ke Ringkasan Aset 3D untuk memutar lini masa historis, atau sesuaikan tampilan di Pengaturan.",
            )}
          </span>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <button type="button" className="btn" onClick={() => onNavigate?.("settings")}>
            {tr(locale, "Open Settings", "Buka Pengaturan")}
          </button>
          <button type="button" className="btn" onClick={() => onNavigate?.("replay")}>
            {tr(locale, "Open Replay", "Buka Replay")}
          </button>
          <button type="button" className="btn btn-primary" data-testid="help-cta-overview" onClick={onBackToOverview}>
            {tr(locale, "Back to Overview", "Kembali ke Ringkasan")}
            <ArrowRight size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
