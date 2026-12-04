import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { useExperience } from "./experience";
import { tr } from "./display";

type MotionPreference = "system" | "reduced" | "full";
type GraphicsQuality = "low" | "standard";
interface MotionSettings {
  reduced: boolean;
  preference: MotionPreference;
  quality: GraphicsQuality;
  setPreference: (value: MotionPreference) => void;
  setQuality: (value: GraphicsQuality) => void;
}
const MotionContext = createContext<MotionSettings | null>(null);
export const PlaybackMotionContext = createContext(false);
const QUERY = "(prefers-reduced-motion: reduce)";

function stored(key: string): string | null {
  try { return window.localStorage.getItem(key); } catch { return null; }
}
function systemReduced() {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(QUERY).matches;
}
export function MotionProvider({ children }: { children: ReactNode }) {
  const [preference, setPreference] = useState<MotionPreference>(() => {
    const value = stored("metroguard-motion");
    return value === "full" || value === "reduced" ? value : "system";
  });
  const [quality, setQuality] = useState<GraphicsQuality>(() => stored("metroguard-graphics") === "standard" ? "standard" : "low");
  const [system, setSystem] = useState(systemReduced);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const media = window.matchMedia(QUERY);
    const update = () => setSystem(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const reduced = preference === "reduced" || (preference === "system" && system);
  useLayoutEffect(() => {
    document.documentElement.dataset.motion = reduced ? "reduced" : "full";
    document.documentElement.dataset.graphics = quality;
  }, [reduced, quality]);
  useEffect(() => {
    try {
      window.localStorage.setItem("metroguard-motion", preference);
      window.localStorage.setItem("metroguard-graphics", quality);
    } catch { /* In-memory preference still applies. */ }
  }, [preference, quality]);
  const value = useMemo(() => ({ reduced, preference, quality, setPreference, setQuality }), [reduced, preference, quality]);
  return <MotionContext.Provider value={value}>{children}</MotionContext.Provider>;
}
export function useMotion() {
  const value = useContext(MotionContext);
  if (!value) throw new Error("MotionProvider is required");
  return value;
}
export function usePlaybackMotion() { return useContext(PlaybackMotionContext); }

export function MotionControls() {
  const { locale } = useExperience();
  const { preference, quality, setPreference, setQuality } = useMotion();
  return <div className="motion-controls" aria-label={tr(locale, "Display performance", "Performa tampilan")}>
    <label><span>{tr(locale, "Motion", "Animasi")}</span>
      <select className="ctrl-select" data-testid="motion-preference" value={preference} onChange={e => setPreference(e.target.value as MotionPreference)}>
        <option value="system">{tr(locale, "System", "Sistem")}</option>
        <option value="full">{tr(locale, "Full", "Penuh")}</option>
        <option value="reduced">{tr(locale, "Reduced", "Minimal")}</option>
      </select>
    </label>
    <label><span>{tr(locale, "3D quality", "Kualitas 3D")}</span>
      <select className="ctrl-select" data-testid="graphics-quality" value={quality} onChange={e => setQuality(e.target.value as GraphicsQuality)}>
        <option value="low">{tr(locale, "Low", "Ringan")}</option>
        <option value="standard">{tr(locale, "Standard", "Standar")}</option>
      </select>
    </label>
  </div>;
}
