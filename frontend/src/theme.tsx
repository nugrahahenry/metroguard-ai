import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from "react";

export type ThemePreference = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

/** Concrete colors for Canvas/WebGL/Plotly. CSS surfaces are defined in theme.css. */
export const RENDER_PALETTES = {
  light: {
    text: "#102537", muted: "#526374", plot: "#F8FAFC", grid: "#DCE4EA", zero: "#9DABB9",
    hover: "#FFFFFF", scene: "#E7EDF2", floor: "#D6DFE6", gridMajor: "#899AA9", gridMinor: "#B9C6D1", ambientIntensity: 0.85, keyIntensity: 1.1, rimIntensity: 0.16,
    normal: "#087654", warning: "#9C4800", anomaly: "#B42332", unknown: "#526374",
    cyan: "#00758E", yellow: "#8A6500", off: "#536575", offloaded: "#64748B",
  },
  dark: {
    text: "#F5F8FA", muted: "#AEBCC8", plot: "#171E25", grid: "#35414D", zero: "#657585",
    hover: "#25313C", scene: "#161C22", floor: "#29333D", gridMajor: "#536575", gridMinor: "#384550", ambientIntensity: 0.75, keyIntensity: 1.15, rimIntensity: 0.30,
    normal: "#46D3A0", warning: "#FFB66B", anomaly: "#FF8088", unknown: "#B5C1CF",
    cyan: "#45CBEA", yellow: "#F5C400", off: "#DCE4EA", offloaded: "#A1B0C0",
  },
} as const;
export type RenderPalette = (typeof RENDER_PALETTES)[ResolvedTheme];

const STORAGE_KEY = "metroguard-theme";
const MEDIA_QUERY = "(prefers-color-scheme: dark)";

function initialPreference(): ThemePreference {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    if (value === "dark" || value === "system" || value === "light") return value;
  } catch { /* Private browsing or blocked storage: keep a usable default. */ }
  return "light";
}
function systemIsDark(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(MEDIA_QUERY).matches;
}
export function resolveTheme(preference: ThemePreference, prefersDark: boolean): ResolvedTheme {
  return preference === "system" ? (prefersDark ? "dark" : "light") : preference;
}
interface ThemeContextValue {
  preference: ThemePreference;
  resolved: ResolvedTheme;
  palette: RenderPalette;
  setPreference: (preference: ThemePreference) => void;
}
const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreference] = useState<ThemePreference>(initialPreference);
  const [prefersDark, setPrefersDark] = useState(systemIsDark);
  const resolved = resolveTheme(preference, prefersDark);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const query = window.matchMedia(MEDIA_QUERY);
    const update = () => setPrefersDark(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = resolved;
    document.documentElement.style.colorScheme = resolved;
  }, [resolved]);
  useEffect(() => {
    try { window.localStorage.setItem(STORAGE_KEY, preference); } catch { /* Session preference is still valid. */ }
  }, [preference]);
  const value = useMemo(() => ({ preference, resolved, palette: RENDER_PALETTES[resolved], setPreference }), [preference, resolved]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error("useTheme must be used inside ThemeProvider");
  return value;
}

/** Contrast-adjusted rendering variants; raw model identity colors remain in tokens.ts. */
export function chartInk(color: string, palette: RenderPalette): string {
  const key = color.toUpperCase();
  const map: Record<string, string> = {
    "#00A9D6": palette.cyan, "#38BDF8": palette.cyan, "#F5C400": palette.yellow,
    "#D9A600": palette.yellow, "#16A879": palette.normal, "#F28C28": palette.warning,
    "#E5484D": palette.anomaly, "#94A3B8": palette.unknown, "#DCE4EA": palette.off,
    "#64748B": palette.offloaded, "#173046": palette.plot,
    "#FFFFFF": palette.text,
  };
  return map[key] ?? color;
}
