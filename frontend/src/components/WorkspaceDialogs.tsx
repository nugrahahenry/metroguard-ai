import { useEffect, useRef, type ReactNode } from "react";
import { CircleHelp, RotateCcw, Settings2, X } from "lucide-react";
import { MotionControls } from "../motion";
import { useExperience, type WorkstationRole } from "../experience";
import { ThemeSwitcher } from "./ThemeSwitcher";
import { RoleSwitcher } from "./RoleSwitcher";
import { useTheme } from "../theme";
import { useMotion } from "../motion";
import { tr } from "../display";
import type { ViewDetailMode } from "../tokens";

interface DialogFrameProps {
  open: boolean;
  title: string;
  labelledBy: string;
  onClose: () => void;
  children: ReactNode;
  testId: string;
}

function DialogFrame({ open, title, labelledBy, onClose, children, testId }: DialogFrameProps) {
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLElement | null>(null);
  const restoreRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    restoreRef.current = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const dialog = dialogRef.current;
      if (!dialog) return;
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(
        "button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])",
      ));
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      restoreRef.current?.focus();
    };
  }, [open]);

  if (!open) return null;
  return (
    <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.currentTarget === event.target) onClose(); }}>
      <section ref={dialogRef} className="workspace-dialog" role="dialog" aria-modal="true" aria-labelledby={labelledBy} data-testid={testId}>
        <header className="workspace-dialog-header">
          <div>
            <div className="workspace-dialog-kicker">PORTO RAIL INTELLIGENCE</div>
            <h2 id={labelledBy}>{title}</h2>
          </div>
          <button ref={closeRef} type="button" className="icon-btn" onClick={onClose} aria-label="Close dialog" title="Close">
            <X size={17} />
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}

interface SettingsDialogProps {
  open: boolean;
  onClose: () => void;
  viewMode: ViewDetailMode;
  onViewModeChange: (mode: ViewDetailMode) => void;
  onResetDefaults: () => void;
}

export function SettingsDialog({ open, onClose, viewMode, onViewModeChange, onResetDefaults }: SettingsDialogProps) {
  const { locale, setRole, setLocale } = useExperience();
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
    <DialogFrame
      open={open}
      onClose={onClose}
      title={tr(locale, "Settings", "Pengaturan")}
      labelledBy="settings-dialog-title"
      testId="settings-dialog"
    >
      <div className="settings-dialog-body">
        <section className="settings-section">
          <h3>{tr(locale, "Workstation perspective", "Perspektif workstation")}</h3>
          <p>{tr(locale, "Choose the information priority for this session. It does not change access or model data.", "Pilih prioritas informasi untuk sesi ini. Pilihan ini tidak mengubah akses atau data model.")}</p>
          <RoleSwitcher />
        </section>
        <section className="settings-section">
          <h3>{tr(locale, "Display and language", "Tampilan dan bahasa")}</h3>
          <div className="settings-control-row"><span>{tr(locale, "Theme", "Tema")}</span><ThemeSwitcher /></div>
          <div className="settings-control-row"><span>{tr(locale, "Language", "Bahasa")}</span><div className="settings-inline-note">{locale === "id" ? "Indonesia" : "English"}</div></div>
        </section>
        <section className="settings-section">
          <h3>{tr(locale, "Explanation depth", "Kedalaman penjelasan")}</h3>
          <label className="settings-select-label" htmlFor="settings-detail-mode">{tr(locale, "Detail mode", "Mode detail")}</label>
          <select id="settings-detail-mode" className="ctrl-select settings-select" data-testid="settings-detail-mode" value={viewMode} onChange={(event) => onViewModeChange(event.target.value as ViewDetailMode)}>
            <option value="simple">{tr(locale, "Simple view", "Tampilan ringkas")}</option>
            <option value="engineering">{tr(locale, "Engineering view", "Tampilan engineering")}</option>
          </select>
        </section>
        <section className="settings-section">
          <h3>{tr(locale, "Motion and graphics", "Animasi dan grafis")}</h3>
          <MotionControls />
          <div className="settings-inline-note">{tr(locale, `Theme: ${theme} · Motion: ${motion} · Quality: ${quality}`, `Tema: ${theme} · Animasi: ${motion} · Kualitas: ${quality}`)}</div>
        </section>
      </div>
      <footer className="workspace-dialog-footer">
        <button type="button" className="btn" data-testid="settings-reset" onClick={reset}><RotateCcw size={14} /> {tr(locale, "Reset defaults", "Kembalikan bawaan")}</button>
        <button type="button" className="btn btn-primary" onClick={onClose}>{tr(locale, "Done", "Selesai")}</button>
      </footer>
    </DialogFrame>
  );
}

export function HelpDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { locale } = useExperience();
  return (
    <DialogFrame
      open={open}
      onClose={onClose}
      title={tr(locale, "Help", "Bantuan")}
      labelledBy="help-dialog-title"
      testId="help-dialog"
    >
      <div className="help-dialog-body">
        <CircleHelp size={24} color="var(--ui-cyan)" aria-hidden="true" />
        <div>
          <h3>{tr(locale, "Quick start", "Mulai cepat")}</h3>
          <p>{tr(locale, "Start on Overview, inspect the APU, then open Historical Replay to move through confirmed observed windows.", "Mulai dari Ringkasan, periksa APU, lalu buka Replay Historis untuk menelusuri window observasi yang terkonfirmasi.")}</p>
          <h3>{tr(locale, "Reading the workstation", "Membaca workstation")}</h3>
          <p>{tr(locale, "One observation is one 60-second window. Gaps show missing continuity; they are never interpolated. Recovery deficit is computed per supported pair as max(0, expected − actual), then averaged across supported pairs. Actual-rate summaries may use all qualifying pairs.", "Satu observasi adalah satu window 60 detik. Gap menunjukkan kontinuitas yang hilang dan tidak diinterpolasi. Defisit recovery dihitung per pasangan yang didukung sebagai max(0, ekspektasi − aktual), lalu dirata-ratakan pada pasangan yang didukung. Ringkasan laju aktual dapat memakai semua pasangan yang memenuhi syarat.")}</p>
          <h3>{tr(locale, "Scientific limits", "Batas ilmiah")}</h3>
          <p>{tr(locale, "This is historical replay evidence, not live monitoring, a diagnosis, a failure prediction, or an operational safety instruction.", "Ini adalah bukti replay historis, bukan pemantauan langsung, diagnosis, prediksi kegagalan, atau instruksi keselamatan operasional.")}</p>
        </div>
      </div>
    </DialogFrame>
  );
}

export function SettingsButton({ onClick }: { onClick: () => void }) {
  const { locale } = useExperience();
  return <button type="button" className="shell-action" data-testid="settings-open" onClick={onClick} aria-label={tr(locale, "Open settings", "Buka pengaturan")} title={tr(locale, "Settings", "Pengaturan")}><Settings2 size={15} /><span>{tr(locale, "Settings", "Pengaturan")}</span></button>;
}
