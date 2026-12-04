/** Display-only terminology. Never rename API keys or reinterpret model scores here. */
import type { Locale, WorkstationRole } from "./experience";
import type { ModelSpec } from "./types";

export type Localized = { en: string; id: string };
export const tr = (locale: Locale, en: string, id: string): string => locale === "id" ? id : en;

const MODEL_LABELS: Record<string, Localized> = {
  M01_R2_residual_k3: { en: "Contextual Recovery Detection", id: "Deteksi Pemulihan Kontekstual" },
  M04_IF_R2_k3: { en: "Isolation Forest + contextual recovery (3 windows)", id: "Isolation Forest + pemulihan kontekstual (3 window)" },
  M07_M06_k3: { en: "Hybrid contextual recovery (3 windows)", id: "Hybrid pemulihan kontekstual (3 window)" },
  E06_STRL: { en: "Legacy STRL (3 windows)", id: "STRL terdahulu (3 window)" },
  E05_IF_LOF_residual: { en: "Hybrid + state-only recovery (1 window)", id: "Hybrid + pemulihan berbasis state (1 window)" },
  E04_IF_LOF: { en: "Isolation Forest + Local Outlier Factor", id: "Isolation Forest + Local Outlier Factor" },
  E03_residual: { en: "State-only recovery (1 window)", id: "Pemulihan berbasis state (1 window)" },
  E02_LOF: { en: "Local Outlier Factor", id: "Local Outlier Factor" },
  E01_IF: { en: "Isolation Forest", id: "Isolation Forest" },
  E00_rule: { en: "Rule-Based Detection", id: "Rule-Based Detection" },
};

export function modelLabel(spec: ModelSpec | undefined, role: WorkstationRole, locale: Locale): string {
  if (!spec) return tr(locale, "Synchronizing model…", "Menyelaraskan model…");
  if (role === "researcher") return spec.display_name;
  return MODEL_LABELS[spec.model_id]?.[locale] ?? spec.descriptive_name;
}

export function scopeLabel(spec: ModelSpec | undefined, locale: Locale): string {
  if (!spec) return tr(locale, "Scope unavailable", "Cakupan tidak tersedia");
  return spec.scope === "retrospective_exploratory"
    ? tr(locale, "Exploratory historical evaluation", "Evaluasi historis eksploratif")
    : tr(locale, "Previously reviewed historical benchmark", "Benchmark historis yang telah ditinjau");
}

export interface SensorDisplay {
  key: string;
  raw: string;
  label: Localized;
  unit: string;
  aggregation: "mean" | "maximum";
}

/** Analog measurements and digital window summaries are explicitly distinguished. */
export const SENSORS: readonly SensorDisplay[] = [
  { key: "Reservoirs_mean", raw: "Reservoirs", label: { en: "Reservoir pressure", id: "Tekanan reservoir" }, unit: "bar", aggregation: "mean" },
  { key: "TP2_mean", raw: "TP2", label: { en: "Compressor pressure", id: "Tekanan kompresor" }, unit: "bar", aggregation: "mean" },
  { key: "TP3_mean", raw: "TP3", label: { en: "Pneumatic panel pressure", id: "Tekanan panel pneumatik" }, unit: "bar", aggregation: "mean" },
  { key: "H1_mean", raw: "H1", label: { en: "Separator pressure", id: "Tekanan separator" }, unit: "bar", aggregation: "mean" },
  { key: "DV_pressure_mean", raw: "DV_pressure", label: { en: "Discharge valve pressure", id: "Tekanan katup pembuangan" }, unit: "bar", aggregation: "mean" },
  { key: "Oil_temperature_mean", raw: "Oil_temperature", label: { en: "Oil temperature", id: "Temperatur oli" }, unit: "°C", aggregation: "mean" },
  { key: "Motor_current_mean", raw: "Motor_current", label: { en: "Motor current", id: "Arus motor" }, unit: "A", aggregation: "mean" },
  { key: "COMP_mean", raw: "COMP", label: { en: "Intake valve signal", id: "Sinyal katup intake" }, unit: "0–1", aggregation: "mean" },
  { key: "DV_eletric_mean", raw: "DV_eletric", label: { en: "Outlet valve signal", id: "Sinyal katup outlet" }, unit: "0–1", aggregation: "mean" },
  { key: "Towers_mean", raw: "Towers", label: { en: "Dryer tower signal", id: "Sinyal menara pengering" }, unit: "0–1", aggregation: "mean" },
  { key: "MPG_mean", raw: "MPG", label: { en: "Loaded-start signal", id: "Sinyal start berbeban" }, unit: "0–1", aggregation: "mean" },
  { key: "LPS_max", raw: "LPS", label: { en: "Low-pressure signal", id: "Sinyal tekanan rendah" }, unit: "0–1", aggregation: "maximum" },
  { key: "Pressure_switch_mean", raw: "Pressure_switch", label: { en: "Pressure switch signal", id: "Sinyal sakelar tekanan" }, unit: "0–1", aggregation: "mean" },
  { key: "Oil_level_mean", raw: "Oil_level", label: { en: "Oil-level signal", id: "Sinyal level oli" }, unit: "0–1", aggregation: "mean" },
  { key: "Caudal_impulses_mean", raw: "Caudal_impulses", label: { en: "Flow pulse signal", id: "Sinyal pulsa aliran" }, unit: "0–1", aggregation: "mean" },
];

export function sensorLabel(key: string, locale: Locale, technical = false): string {
  const sensor = SENSORS.find((item) => item.key === key || item.raw === key);
  if (!sensor) return key;
  return technical ? `${sensor.label[locale]} (${key})` : sensor.label[locale];
}

export function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function displayNumber(value: unknown, locale: Locale, digits = 2): string {
  const number = finiteNumber(value);
  return number === null ? "—" : new Intl.NumberFormat(locale === "id" ? "id-ID" : "en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(number);
}
