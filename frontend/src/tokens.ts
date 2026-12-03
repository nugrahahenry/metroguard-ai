export const TOKENS = {
  version: "1.0",
  brand: {
    metro_yellow: "#F5C400",
    railway_navy: "#102537",
    metallic_silver: "#DCE4EA",
    station_white: "#F5F8FA",
    telemetry_cyan: "#00A9D6",
    graphite_steel: "#354654",
  },
  status: {
    normal: "#16A879",
    warning: "#F28C28",
    anomaly: "#E5484D",
    unknown: "#94A3B8",
  },
  algorithm: {
    M01: "#00A9D6",
    M04: "#5367A3",
    M07: "#F28C28",
    E00: "#64748B",
    E01: "#2563EB",
    E02: "#9333EA",
    E03: "#007C82",
    E04: "#5367A3",
    E05: "#007CA8",
    E06: "#D9A600",
  } as Record<string, string>,
  state: {
    off: "#DCE4EA",
    offloaded: "#64748B",
    loaded: "#00A9D6",
    starting: "#F5C400",
  } as Record<string, string>,
};

export const FALLBACK_MODEL_META: Record<string, { label: string; color: string; short: string }> = {
  M01_R2_residual_k3: {
    label: "M01 · Contextual Pressure Recovery + Persistence (k=3)",
    color: "#00A9D6",
    short: "M01+k3",
  },
  M04_IF_R2_k3: {
    label: "M04 · IF + R2 Recovery + Persistence (k=3)",
    color: "#5367A3",
    short: "M04+k3",
  },
  M07_M06_k3: {
    label: "M07 · Hybrid IF + LOF + R2 + Persistence (k=3)",
    color: "#F28C28",
    short: "M07",
  },
  E06_STRL: { label: "E06 · Frozen STRL Legacy (R0, k=3)", color: "#D9A600", short: "E06" },
  E05_IF_LOF_residual: { label: "E05 · Hybrid + R0 Residual (k=1)", color: "#007CA8", short: "E05" },
  E04_IF_LOF: { label: "E04 · IF + LOF Fusion (k=1)", color: "#5367A3", short: "E04" },
  E03_residual: { label: "E03 · R0 State-Only Residual (k=1)", color: "#007C82", short: "E03" },
  E02_LOF: { label: "E02 · Local Outlier Factor (k=1)", color: "#9333EA", short: "E02" },
  E01_IF: { label: "E01 · Isolation Forest (k=1)", color: "#2563EB", short: "E01" },
  E00_rule: { label: "E00 · Rule-Based Detection (<7 bar / LPS)", color: "#64748B", short: "E00" },
};

export type ViewDetailMode = "simple" | "engineering";

export type ApuComponentId =
  | "train_body"
  | "motor_drive"
  | "compressor_unit"
  | "cyclonic_separator"
  | "dryer_towers"
  | "reservoir_tanks"
  | "pneumatic_panel";

export interface ApuComponentSpec {
  id: ApuComponentId;
  name: string;
  subsystem: string;
  description: string;
  sensors: Array<{ key: string; label: string; unit: string; decimals: number }>;
  cameraPos: [number, number, number];
  cameraTarget: [number, number, number];
}

export const APU_COMPONENTS: ApuComponentSpec[] = [
  {
    id: "train_body",
    name: "Metro Trainset Overview",
    subsystem: "Porto Silver-Yellow Consist",
    description:
      "Illustrative metro rolling-stock housing with underfloor Air Production Unit (APU) bay. Select any module to inspect synchronized MetroPT-3 sensor readings.",
    sensors: [
      { key: "Reservoirs_mean", label: "Reservoirs", unit: "bar", decimals: 2 },
      { key: "Motor_current_mean", label: "Motor Current", unit: "A", decimals: 2 },
      { key: "Oil_temperature_mean", label: "Oil Temp", unit: "°C", decimals: 1 },
    ],
    cameraPos: [7.6, 3.6, 8.8],
    cameraTarget: [0, 0.7, 0],
  },
  {
    id: "motor_drive",
    name: "Three-Phase Drive Motor",
    subsystem: "APU Traction / Drive",
    description:
      "Drives the compressor shaft. Raw Motor_current (~0.1 Hz) defines off (<1 A), offloaded (1–5.5 A), loaded (5.5–8.5 A), and starting (>=8.5 A); 60 s window_state uses the modal raw sample state.",
    sensors: [
      { key: "Motor_current_mean", label: "Motor_current", unit: "A", decimals: 2 },
      { key: "Oil_temperature_mean", label: "Oil_temperature", unit: "°C", decimals: 1 },
      { key: "Oil_level_mean", label: "Oil_level (digital)", unit: "", decimals: 2 },
    ],
    cameraPos: [-2.8, 1.35, 3.4],
    cameraTarget: [-1.7, 0.3, 0.2],
  },
  {
    id: "compressor_unit",
    name: "Screw Compressor & Intake",
    subsystem: "APU Compression Stage",
    description:
      "Compresses ambient air to ~8–10 bar. COMP tracks intake valve state; MPG signals loaded startup below 8.2 bar; TP2 measures compressor outlet pressure.",
    sensors: [
      { key: "TP2_mean", label: "TP2 Pressure", unit: "bar", decimals: 2 },
      { key: "COMP_mean", label: "COMP Valve", unit: "", decimals: 2 },
      { key: "MPG_mean", label: "MPG Signal", unit: "", decimals: 2 },
    ],
    cameraPos: [-1.1, 1.35, 3.3],
    cameraTarget: [-0.6, 0.32, 0.2],
  },
  {
    id: "cyclonic_separator",
    name: "Cyclonic Separator Filter",
    subsystem: "Moisture & Oil Separation",
    description:
      "Removes condensate and oil mist downstream of compression. H1 captures pressure drop across separator discharge cycles.",
    sensors: [
      { key: "H1_mean", label: "H1 Pressure Drop", unit: "bar", decimals: 2 },
      { key: "Caudal_impulses_mean", label: "Caudal_impulses", unit: "cnt", decimals: 2 },
    ],
    cameraPos: [0.4, 1.35, 3.1],
    cameraTarget: [0.25, 0.3, 0.2],
  },
  {
    id: "dryer_towers",
    name: "Twin-Tower Air Dryer",
    subsystem: "Desiccant Regeneration",
    description:
      "Alternating towers dry compressed air. Towers indicates active column; DV_pressure & Pressure_switch monitor blowdown regeneration; DV_eletric controls outlet.",
    sensors: [
      { key: "DV_pressure_mean", label: "DV_pressure", unit: "bar", decimals: 3 },
      { key: "DV_eletric_mean", label: "DV_eletric", unit: "", decimals: 2 },
      { key: "Towers_mean", label: "Towers Active", unit: "", decimals: 2 },
      { key: "Pressure_switch_mean", label: "Pressure_switch", unit: "", decimals: 2 },
    ],
    cameraPos: [1.5, 1.55, 3.2],
    cameraTarget: [1.05, 0.35, 0.2],
  },
  {
    id: "reservoir_tanks",
    name: "Downstream Air Reservoirs",
    subsystem: "Pneumatic Storage (Recovery Target)",
    description:
      "Stores pressurized air feeding brakes and doors. Recovery rate (dReservoirs/dt) compared to the active model reference (R2 or R0) is the core physical indicator.",
    sensors: [
      { key: "Reservoirs_mean", label: "Reservoirs", unit: "bar", decimals: 3 },
      { key: "active_actual_rate", label: "Actual Recovery", unit: "bar/min", decimals: 3 },
      { key: "active_expected_rate", label: "Expected Recovery", unit: "bar/min", decimals: 3 },
      { key: "active_recovery_deficit", label: "Deficit Residual", unit: "bar/min", decimals: 3 },
    ],
    cameraPos: [2.7, 1.45, 3.3],
    cameraTarget: [1.95, 0.28, 0.1],
  },
  {
    id: "pneumatic_panel",
    name: "Pneumatic Distribution Panel",
    subsystem: "Secondary Control & LPS",
    description:
      "Distributes regulated air to train pneumatic subsystems. TP3 tracks panel pressure closely matching Reservoirs; LPS flags critical pressure below 7 bar.",
    sensors: [
      { key: "TP3_mean", label: "TP3 Pressure", unit: "bar", decimals: 3 },
      { key: "LPS_max", label: "LPS (<7 bar)", unit: "", decimals: 1 },
      { key: "Caudal_impulses_mean", label: "Caudal_impulses", unit: "cnt", decimals: 2 },
    ],
    cameraPos: [3.4, 1.45, 3.1],
    cameraTarget: [2.65, 0.35, 0.0],
  },
];
