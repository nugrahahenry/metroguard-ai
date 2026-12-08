import {
  ArrowLeft,
  BookOpenText,
  Check,
  CheckCircle2,
  Eye,
  Palette,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Wrench,
} from "lucide-react";
import { MotionControls, useMotion } from "../motion";
import { useExperience, type WorkstationRole } from "../experience";
import { useTheme } from "../theme";
import { tr } from "../display";
import { ThemeSwitcher } from "../components/ThemeSwitcher";
import { RoleSwitcher } from "../components/RoleSwitcher";
import type { ViewDetailMode } from "../tokens";

interface SettingsViewProps {
  viewMode: ViewDetailMode;
  onViewModeChange: (mode: ViewDetailMode) => void;
  onResetDefaults: () => void;
  onBackToOverview: () => void;
}

export function SettingsView({
  viewMode,
  onViewModeChange,
  onResetDefaults,
  onBackToOverview,
}: SettingsViewProps) {
  const { locale, role, roleCopy, setRole, setLocale } = useExperience();
  const { preference: theme, setPreference: setTheme } = useTheme();
  const { preference: motion, quality, setPreference: setMotion, setQuality } = useMotion();

  const reset = () => {
    setRole("supervisor" as WorkstationRole);
    setLocale("en");
    setTheme("light");
    setMotion("system");
    setQuality("low");
    onResetDefaults();
  };

  return (
    <div className="workspace-page" data-testid="settings-page">
      <div className="view-header">
        <div className="view-header-copy">
          <h1>{tr(locale, "Workspace Settings", "Pengaturan Workspace")}</h1>
          <p>
            {tr(
              locale,
              "Tailor workstation focus, language, color theme, explanation depth, and 3D performance to fit how you work. Dataset values and AI scores remain unchanged.",
              "Sesuaikan fokus tampilan, bahasa, tema warna, kedalaman penjelasan, dan performa visual 3D sesuai kebutuhan Anda tanpa memengaruhi data maupun skor model.",
            )}
          </p>
        </div>
        <div className="view-header-context" style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span className="badge" style={{ color: "var(--ui-status-normal)", background: "rgba(31,157,104,0.14)" }}>
            <CheckCircle2 size={13} />
            {tr(locale, "Saved automatically", "Tersimpan otomatis")}
          </span>
          <button
            type="button"
            className="btn"
            data-testid="settings-back-overview"
            onClick={onBackToOverview}
          >
            <ArrowLeft size={14} />
            {tr(locale, "Back to Overview", "Kembali ke Ringkasan")}
          </button>
        </div>
      </div>

      <div className="grid-2 settings-page-grid">
        <section className="card settings-section-card">
          <div className="card-title">
            <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
              <SlidersHorizontal size={15} color="var(--ui-cyan)" />
              {tr(locale, "1. Role perspective & language", "1. Perspektif peran & bahasa")}
            </span>
          </div>
          <p className="product-note" style={{ marginBottom: 12 }}>
            {tr(
              locale,
              "Switch between Supervisor (action-oriented), Engineer (sensor diagnostics), or Researcher (full metrics), plus English / Bahasa Indonesia.",
              "Pilih fokus tampilan antara Supervisor (ringkasan tindakan), Engineer (diagnostik teknis), atau Peneliti (metrik lengkap), serta Bahasa Indonesia / English.",
            )}
          </p>
          <RoleSwitcher />
          <div className="settings-role-focus-note">
            <strong>{roleCopy.label}:</strong> {roleCopy.description}
          </div>
          <div className="settings-inline-note" style={{ marginTop: 8 }}>
            {tr(locale, "Active perspective", "Perspektif aktif")}: <strong>{role}</strong> ·{" "}
            {tr(locale, "Language", "Bahasa")}: <strong>{locale.toUpperCase()}</strong>
          </div>
        </section>

        <section className="card settings-section-card">
          <div className="card-title">
            <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
              <BookOpenText size={15} color="var(--ui-cyan)" />
              {tr(locale, "2. Explanation depth (Default: Simple view)", "2. Kedalaman penjelasan (Bawaan: Ringkas)")}
            </span>
          </div>
          <p className="product-note" style={{ marginBottom: 12 }}>
            {tr(
              locale,
              "Simple view keeps cards short and formula-free for fast daily monitoring. Engineering view reveals formulas, calibration curves, and technical IDs.",
              "Tampilan Ringkas menjaga kartu tetap padat tanpa rumus maupun kalimat teknis panjang. Tampilan Engineering menampilkan rumus, kurva kalibrasi, dan detail teknis.",
            )}
          </p>

          <div className="settings-mode-cards">
            <button
              type="button"
              className={`settings-mode-card ${viewMode === "simple" ? "active" : ""}`}
              onClick={() => onViewModeChange("simple")}
            >
              <div className="settings-mode-head">
                <Eye size={14} />
                <span>{tr(locale, "Simple view", "Tampilan ringkas")}</span>
              </div>
              <p>
                {tr(
                  locale,
                  "Clear status cues, plain summaries, and clean visuals with zero math formulas.",
                  "Ringkasan padat berbahasa lugas, tanpa rumus matematika maupun istilah rumit.",
                )}
              </p>
            </button>

            <button
              type="button"
              className={`settings-mode-card ${viewMode === "engineering" ? "active" : ""}`}
              onClick={() => onViewModeChange("engineering")}
            >
              <div className="settings-mode-head">
                <Wrench size={14} />
                <span>{tr(locale, "Engineering view", "Tampilan engineering")}</span>
              </div>
              <p>
                {tr(
                  locale,
                  "Full deficit equations, 4-decimal scores, methodology notes, and fold charts.",
                  "Menampilkan rumus defisit, skor 4 desimal, catatan metodologi, dan grafik kalibrasi.",
                )}
              </p>
            </button>
          </div>

          <label className="settings-select-label" htmlFor="settings-detail-mode" style={{ marginTop: 10 }}>
            {tr(locale, "Quick detail selector", "Pemilih cepat mode detail")}
          </label>
          <select
            id="settings-detail-mode"
            className="ctrl-select settings-select"
            data-testid="settings-detail-mode"
            value={viewMode}
            onChange={(event) => onViewModeChange(event.target.value as ViewDetailMode)}
          >
            <option value="simple">{tr(locale, "Simple view", "Tampilan ringkas")}</option>
            <option value="engineering">{tr(locale, "Engineering view", "Tampilan engineering")}</option>
          </select>
        </section>

        <section className="card settings-section-card">
          <div className="card-title">
            <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
              <Palette size={15} color="var(--ui-accent-text)" />
              {tr(locale, "3. Theme appearance", "3. Tema tampilan")}
            </span>
          </div>
          <p className="product-note" style={{ marginBottom: 12 }}>
            {tr(
              locale,
              "Choose bright Light mode for office lighting, Dark mode for control rooms, or match your OS.",
              "Pilih mode Terang untuk ruangan cerah, mode Gelap untuk kenyamanan mata, atau ikuti tema perangkat.",
            )}
          </p>
          <div className="settings-control-row">
            <span>{tr(locale, "Color theme", "Tema warna")}</span>
            <ThemeSwitcher />
          </div>
          <div className="settings-inline-note" style={{ marginTop: 10 }}>
            {tr(locale, "Selected theme", "Tema aktif")}: <strong>{theme}</strong>
          </div>
        </section>

        <section className="card settings-section-card">
          <div className="card-title">
            <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
              <Sparkles size={15} color="var(--ui-accent-text)" />
              {tr(locale, "4. Motion & 3D graphics", "4. Animasi & grafis 3D")}
            </span>
          </div>
          <p className="product-note" style={{ marginBottom: 12 }}>
            {tr(
              locale,
              "Low 3D quality gives smooth battery-friendly performance on laptops. Standard sharpens shadows and pixel density.",
              "Kualitas 3D Low direkomendasikan agar ringan dan responsif di laptop. Standard meningkatkan ketajaman detail visual 3D.",
            )}
          </p>
          <MotionControls />
          <div className="settings-inline-note" style={{ marginTop: 10 }}>
            {tr(
              locale,
              `Motion: ${motion} · Quality: ${quality}`,
              `Animasi: ${motion} · Kualitas: ${quality}`,
            )}
          </div>
        </section>
      </div>

      <div className="card settings-footer-bar">
        <span className="product-note">
          {tr(
            locale,
            "All changes take effect right away across every module.",
            "Seluruh perubahan langsung aktif di setiap halaman workstation.",
          )}
        </span>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <button type="button" className="btn" data-testid="settings-reset" onClick={reset}>
            <RotateCcw size={14} /> {tr(locale, "Reset defaults", "Kembalikan bawaan")}
          </button>
          <button type="button" className="btn btn-primary" onClick={onBackToOverview}>
            <Check size={14} /> {tr(locale, "Save & Return to Overview", "Simpan & Kembali ke Ringkasan")}
          </button>
        </div>
      </div>
    </div>
  );
}
