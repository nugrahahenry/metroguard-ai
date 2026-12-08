import { ArrowLeft, BookOpenText, Check, Palette, RotateCcw, SlidersHorizontal, Sparkles } from "lucide-react";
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
  const { locale, role, setRole, setLocale } = useExperience();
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
              "Adjust viewing perspective, interface language, theme, detail level, and 3D rendering preferences. These options never alter dataset records or model scores.",
              "Sesuaikan perspektif peran, bahasa tampilan, tema warna, kedalaman informasi, dan performa visual 3D. Pengaturan ini tidak mengubah dataset maupun skor model.",
            )}
          </p>
        </div>
        <div className="view-header-context">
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
            <span>{tr(locale, "Perspective & language", "Perspektif & bahasa")}</span>
            <SlidersHorizontal size={15} />
          </div>
          <p className="product-note" style={{ marginBottom: 12 }}>
            {tr(
              locale,
              "Choose the workstation focus (Supervisor, Engineer, or Researcher) and switch seamlessly between English and Bahasa Indonesia.",
              "Pilih sudut pandang workstation (Supervisor, Engineer, atau Peneliti) dan ubah bahasa antara Bahasa Indonesia dan English.",
            )}
          </p>
          <RoleSwitcher />
          <div className="settings-inline-note" style={{ marginTop: 10 }}>
            {tr(locale, "Active perspective", "Perspektif aktif")}: <strong>{role}</strong> ·{" "}
            {tr(locale, "Language", "Bahasa")}: <strong>{locale.toUpperCase()}</strong>
          </div>
        </section>

        <section className="card settings-section-card">
          <div className="card-title">
            <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
              <Palette size={15} color="var(--ui-accent-text)" />
              {tr(locale, "Theme appearance", "Tema tampilan")}
            </span>
          </div>
          <p className="product-note" style={{ marginBottom: 12 }}>
            {tr(
              locale,
              "Choose light mode, dark mode, or follow your operating system preference.",
              "Pilih tema terang, tema gelap, atau ikuti preferensi sistem perangkat Anda.",
            )}
          </p>
          <div className="settings-control-row">
            <span>{tr(locale, "Color theme", "Tema warna")}</span>
            <ThemeSwitcher />
          </div>
          <div className="settings-inline-note" style={{ marginTop: 10 }}>
            {tr(locale, "Selected theme", "Tema dipilih")}: <strong>{theme}</strong>
          </div>
        </section>

        <section className="card settings-section-card">
          <div className="card-title">
            <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
              <BookOpenText size={15} color="var(--ui-cyan)" />
              {tr(locale, "Explanation depth", "Kedalaman penjelasan")}
            </span>
          </div>
          <p className="product-note" style={{ marginBottom: 12 }}>
            {tr(
              locale,
              "Switch between concise operational summaries and full engineering diagnostics.",
              "Pilih antara ringkasan operasional yang padat atau rincian teknis engineering.",
            )}
          </p>
          <label className="settings-select-label" htmlFor="settings-detail-mode">
            {tr(locale, "Detail mode", "Mode detail")}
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
              <Sparkles size={15} color="var(--ui-accent-text)" />
              {tr(locale, "Motion & 3D graphics", "Animasi & grafis 3D")}
            </span>
          </div>
          <p className="product-note" style={{ marginBottom: 12 }}>
            {tr(
              locale,
              "Control viewport animation intensity and 3D asset rendering quality for smooth performance on your device.",
              "Atur intensitas animasi serta kualitas render 3D agar aplikasi tetap ringan dan nyaman digunakan.",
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
            "All settings apply immediately and are saved automatically in this browser.",
            "Seluruh perubahan diterapkan langsung dan tersimpan otomatis di browser ini.",
          )}
        </span>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <button type="button" className="btn" data-testid="settings-reset" onClick={reset}>
            <RotateCcw size={14} /> {tr(locale, "Reset defaults", "Kembalikan bawaan")}
          </button>
          <button type="button" className="btn btn-primary" onClick={onBackToOverview}>
            <Check size={14} /> {tr(locale, "Done", "Selesai")}
          </button>
        </div>
      </div>
    </div>
  );
}
