import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type WorkstationRole = "supervisor" | "engineer" | "researcher";
export type Locale = "en" | "id";

export interface RoleProfile {
  id: WorkstationRole;
  label: string;
  shortLabel: string;
  description: string;
  focus: string;
  defaultViewMode: "simple" | "engineering";
}

export const ROLE_COPY = {
  en: {
    supervisor: {
      label: "Maintenance Supervisor",
      shortLabel: "Supervisor",
      description: "Prioritize inspection from asset status, concise evidence, and next investigation steps.",
      focus: "Decision support",
    },
    engineer: {
      label: "Condition Monitoring Engineer",
      shortLabel: "Engineer",
      description: "Trace telemetry, operating state, pressure recovery, sensors, and APU components.",
      focus: "Asset evidence",
    },
    researcher: {
      label: "Research Analyst",
      shortLabel: "Researcher",
      description: "Review models, benchmark scope, thresholds, calibration, ablation, and limitations.",
      focus: "Research evidence",
    },
  },
  id: {
    supervisor: {
      label: "Supervisor Pemeliharaan",
      shortLabel: "Supervisor",
      description: "Menentukan prioritas pemeriksaan dari status aset, bukti ringkas, dan langkah investigasi berikutnya.",
      focus: "Dukungan keputusan",
    },
    engineer: {
      label: "Engineer Pemantauan Kondisi",
      shortLabel: "Engineer",
      description: "Menelusuri telemetri, kondisi operasi, recovery tekanan, sensor, dan komponen APU.",
      focus: "Bukti kondisi aset",
    },
    researcher: {
      label: "Analis Riset",
      shortLabel: "Peneliti",
      description: "Meninjau model, cakupan benchmark, threshold, kalibrasi, ablation, dan keterbatasan.",
      focus: "Bukti penelitian",
    },
  },
} as const;

export const ROLE_PROFILES: Record<WorkstationRole, RoleProfile> = {
  supervisor: {
    id: "supervisor",
    label: "Maintenance Supervisor",
    shortLabel: "Supervisor",
    description: "Prioritize inspection from asset status, concise evidence, and next investigation steps.",
    focus: "Decision support",
    defaultViewMode: "simple",
  },
  engineer: {
    id: "engineer",
    label: "Condition Monitoring Engineer",
    shortLabel: "Engineer",
    description: "Trace telemetry, operating state, pressure recovery, sensors, and APU components.",
    focus: "Asset evidence",
    defaultViewMode: "engineering",
  },
  researcher: {
    id: "researcher",
    label: "Research Analyst",
    shortLabel: "Researcher",
    description: "Review models, benchmark scope, thresholds, calibration, ablation, and limitations.",
    focus: "Research evidence",
    defaultViewMode: "engineering",
  },
};

export const TERMINOLOGY = {
  en: {
    activeRole: "Viewing as",
    language: "Language",
    workstation: "Workstation",
    historicalReplay: "Historical Replay",
    sharedObservationClock: "Shared observation clock",
    notLiveTelemetry: "NOT LIVE TELEMETRY",
    assetIntelligence: "Asset intelligence",
    decisionSupport: "Decision support",
    conditionEvidence: "Condition evidence",
    researchEvidence: "Research evidence",
    motorCurrent: "Motor current",
    reservoirPressure: "Reservoir pressure",
    sensorRelationships: "Sensor relationships",
    temporalPersistence: "Repeated deviation confirmation",
    nonEventAlarmEpisodes: "Alarm episodes outside reported events",
    contextualRecoveryDetection: "Contextual Recovery Detection",
    researchDetails: "Research details",
  },
  id: {
    activeRole: "Tampilan sebagai",
    language: "Bahasa",
    workstation: "Workstation",
    historicalReplay: "Replay Historis",
    sharedObservationClock: "Jam observasi bersama",
    notLiveTelemetry: "BUKAN TELEMETRI LANGSUNG",
    assetIntelligence: "Intelijen aset",
    decisionSupport: "Dukungan keputusan",
    conditionEvidence: "Bukti kondisi aset",
    researchEvidence: "Bukti penelitian",
    motorCurrent: "Arus motor",
    reservoirPressure: "Tekanan reservoir",
    sensorRelationships: "Hubungan antar sensor",
    temporalPersistence: "Konfirmasi penyimpangan berulang",
    nonEventAlarmEpisodes: "Episode alarm di luar kejadian yang dilaporkan",
    contextualRecoveryDetection: "Deteksi Recovery Kontekstual",
    researchDetails: "Detail penelitian",
  },
} as const;

interface ExperienceContextValue {
  role: WorkstationRole;
  locale: Locale;
  profile: RoleProfile;
  roleCopy: (typeof ROLE_COPY)[Locale][WorkstationRole];
  terms: (typeof TERMINOLOGY)[Locale];
  setRole: (role: WorkstationRole) => void;
  setLocale: (locale: Locale) => void;
}

const ExperienceContext = createContext<ExperienceContextValue | null>(null);

function readPreference(key: string): string | null {
  try { return typeof window === "undefined" ? null : window.localStorage.getItem(key); }
  catch { return null; }
}

function writePreference(key: string, value: string): void {
  try { window.localStorage.setItem(key, value); }
  catch { /* Session still works when browser storage is disabled. */ }
}

function readStoredRole(): WorkstationRole {
  if (typeof window === "undefined") return "supervisor";
  const value = readPreference("metroguard-role");
  return value === "engineer" || value === "researcher" ? value : "supervisor";
}

function readStoredLocale(): Locale {
  if (typeof window === "undefined") return "en";
  return readPreference("metroguard-locale") === "id" ? "id" : "en";
}

export function ExperienceProvider({ children }: { children: ReactNode }) {
  const [role, setRoleState] = useState<WorkstationRole>(readStoredRole);
  const [locale, setLocaleState] = useState<Locale>(readStoredLocale);

  const setRole = useCallback((nextRole: WorkstationRole) => {
    setRoleState(nextRole);
    writePreference("metroguard-role", nextRole);
  }, []);

  const setLocale = useCallback((nextLocale: Locale) => {
    setLocaleState(nextLocale);
    writePreference("metroguard-locale", nextLocale);
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const value = useMemo(
    () => ({
      role,
      locale,
      profile: ROLE_PROFILES[role],
      roleCopy: ROLE_COPY[locale][role],
      terms: TERMINOLOGY[locale],
      setRole,
      setLocale,
    }),
    [role, locale, setRole, setLocale]
  );

  return <ExperienceContext.Provider value={value}>{children}</ExperienceContext.Provider>;
}

export function useExperience(): ExperienceContextValue {
  const value = useContext(ExperienceContext);
  if (!value) throw new Error("useExperience must be used inside ExperienceProvider");
  return value;
}
