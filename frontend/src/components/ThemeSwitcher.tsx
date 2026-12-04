import { Monitor, Moon, Sun } from "lucide-react";
import { useExperience } from "../experience";
import { useTheme, type ThemePreference } from "../theme";

const OPTIONS = [
  { id: "light", Icon: Sun, en: "Light", idLabel: "Terang" },
  { id: "dark", Icon: Moon, en: "Dark", idLabel: "Gelap" },
  { id: "system", Icon: Monitor, en: "System", idLabel: "Sistem" },
] as const;

export function ThemeSwitcher() {
  const { locale } = useExperience();
  const { preference, resolved, setPreference } = useTheme();
  const label = locale === "id" ? "Tema tampilan" : "Display theme";
  return <div className="theme-switcher" role="group" aria-label={label} data-testid="theme-switcher" data-theme-preference={preference} data-resolved-theme={resolved}>
    {OPTIONS.map(({ id, Icon, en, idLabel }) => {
      const text = locale === "id" ? idLabel : en;
      return <button key={id} type="button" className={`theme-btn${preference === id ? " active" : ""}`} data-testid={`theme-${id}`} aria-pressed={preference === id} title={text} onClick={() => setPreference(id as ThemePreference)}>
        <Icon size={14} aria-hidden="true" /><span>{text}</span>
      </button>;
    })}
  </div>;
}
