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

export interface ApuSensorField {
  key: string;
  label: string;
  labelId: string;
  unit: string;
  decimals: number;
}

export interface ApuComponentSpec {
  id: ApuComponentId;
  name: string;
  nameId: string;
  subsystem: string;
  subsystemId: string;
  description: string;
  descriptionId: string;
  sensors: ApuSensorField[];
  cameraPos: [number, number, number];
  cameraTarget: [number, number, number];
}

export const APU_COMPONENTS: ApuComponentSpec[] = [
  {
    id: "train_body",
    name: "Metro Trainset Overview",
    nameId: "Ikhtisar Kereta Metro",
    subsystem: "Porto Silver-Yellow Consist",
    subsystemId: "Rangkaian Silver-Yellow Porto",
    description:
      "Illustrative metro rolling-stock housing with roof-mounted Air Production Unit (APU) assembly, consistent with the MetroPT layout (DOI 10.1038/s41597-022-01877-3). Select any module to inspect synchronized MetroPT-3 sensor readings.",
    descriptionId:
      "Kerangka kereta ilustratif dengan unit Air Production Unit (APU) terpasang di atas atap sesuai tata letak MetroPT (DOI 10.1038/s41597-022-01877-3). Pilih modul untuk memeriksa pembacaan sensor historis secara sinkron.",
    sensors: [
      { key: "Reservoirs_mean", label: "Reservoirs", labelId: "Tekanan Reservoir", unit: "bar", decimals: 2 },
      { key: "Motor_current_mean", label: "Motor Current", labelId: "Arus Motor", unit: "A", decimals: 2 },
      { key: "Oil_temperature_mean", label: "Oil Temp", labelId: "Temperatur Oli", unit: "°C", decimals: 1 },
    ],
    cameraPos: [7.6, 4.35, 8.8],
    cameraTarget: [0, 1.45, 0],
  },
  {
    id: "motor_drive",
    name: "Three-Phase Drive Motor",
    nameId: "Motor Penggerak Tiga Fasa",
    subsystem: "APU Traction / Drive",
    subsystemId: "Penggerak Utama APU",
    description:
      "Drives the compressor shaft. Raw Motor_current (~0.1 Hz) defines off (<1 A), offloaded (1–5.5 A), loaded (5.5–8.5 A), and starting (>=8.5 A).",
    descriptionId:
      "Menggerakkan poros kompresor utama. Arus motor membedakan kondisi mati (<1 A), tanpa beban (1–5,5 A), berbeban (5,5–8,5 A), dan start awal (>=8,5 A).",
    sensors: [
      { key: "Motor_current_mean", label: "Motor current", labelId: "Arus Motor", unit: "A", decimals: 2 },
      { key: "Oil_temperature_mean", label: "Oil temperature", labelId: "Temperatur Oli", unit: "°C", decimals: 1 },
      { key: "Oil_level_mean", label: "Oil level (digital)", labelId: "Level Oli (Digital)", unit: "", decimals: 2 },
    ],
    cameraPos: [-2.85, 3.7, 3.2],
    cameraTarget: [-1.7, 2.66, 0.2],
  },
  {
    id: "compressor_unit",
    name: "Screw Compressor & Intake",
    nameId: "Kompresor Sekrup & Intake",
    subsystem: "APU Compression Stage",
    subsystemId: "Tahap Kompresi APU",
    description:
      "Compresses ambient air to ~8–10 bar. COMP tracks intake valve state, MPG signals loaded startup below 8.2 bar, and TP2 measures compressor outlet pressure.",
    descriptionId:
      "Memampatkan udara luar menjadi sekitar 8–10 bar. Sinyal katup masuk (COMP), pemicu start berbeban (MPG), dan tekanan keluaran kompresor (TP2) memantau tahap ini.",
    sensors: [
      { key: "TP2_mean", label: "TP2 Pressure", labelId: "Tekanan Kompresor (TP2)", unit: "bar", decimals: 2 },
      { key: "COMP_mean", label: "COMP Valve", labelId: "Katup Masuk (COMP)", unit: "", decimals: 2 },
      { key: "MPG_mean", label: "MPG Signal", labelId: "Sinyal Start (MPG)", unit: "", decimals: 2 },
    ],
    cameraPos: [-1.15, 3.7, 3.2],
    cameraTarget: [-0.6, 2.68, 0.2],
  },
  {
    id: "cyclonic_separator",
    name: "Cyclonic Separator Filter",
    nameId: "Filter Pemisah Siklon",
    subsystem: "Moisture & Oil Separation",
    subsystemId: "Pemisahan Oli & Embun",
    description:
      "Removes condensate and oil mist downstream of compression. H1 captures pressure drop across separator discharge cycles.",
    descriptionId:
      "Memisahkan kondensat dan kabut oli setelah tahap kompresi. Sensor H1 merekam penurunan tekanan pada siklus pembuangan, diikuti pulsa aliran udara.",
    sensors: [
      { key: "H1_mean", label: "H1 Pressure Drop", labelId: "Beda Tekanan Separator (H1)", unit: "bar", decimals: 2 },
      { key: "Caudal_impulses_mean", label: "Airflow impulses", labelId: "Pulsa Aliran Udara", unit: "cnt", decimals: 2 },
    ],
    cameraPos: [0.45, 3.7, 3.0],
    cameraTarget: [0.25, 2.66, 0.22],
  },
  {
    id: "dryer_towers",
    name: "Twin-Tower Air Dryer",
    nameId: "Menara Pengering Ganda",
    subsystem: "Desiccant Regeneration",
    subsystemId: "Regenerasi Pengering Udara",
    description:
      "Alternating towers dry compressed air. Towers marks active column while DV_pressure, Pressure_switch, and DV_eletric control blowdown and outlet flow.",
    descriptionId:
      "Dua menara bekerja bergantian mengeringkan udara bertekanan. Sinyal menara, katup buang (DV), dan sakelar tekanan memantau siklus regenerasi dan pengeringan.",
    sensors: [
      { key: "DV_pressure_mean", label: "Discharge Valve Pressure", labelId: "Tekanan Katup Buang (DV)", unit: "bar", decimals: 3 },
      { key: "DV_eletric_mean", label: "Outlet Valve Control", labelId: "Katup Keluaran (DV Electric)", unit: "", decimals: 2 },
      { key: "Towers_mean", label: "Towers Active", labelId: "Menara Pengering Aktif", unit: "", decimals: 2 },
      { key: "Pressure_switch_mean", label: "Pressure Switch", labelId: "Sakelar Tekanan", unit: "", decimals: 2 },
    ],
    cameraPos: [1.55, 3.88, 3.1],
    cameraTarget: [1.05, 2.71, 0.2],
  },
  {
    id: "reservoir_tanks",
    name: "Downstream Air Reservoirs",
    nameId: "Tangki Reservoir Udara",
    subsystem: "Pneumatic Storage (Recovery Target)",
    subsystemId: "Penyimpanan Pneumatik (Target Pemulihan)",
    description:
      "Stores pressurized air feeding brakes and doors. Comparing pressure recovery rate against expected reference behavior is the core anomaly indicator.",
    descriptionId:
      "Menyimpan udara bertekanan untuk sistem rem dan pintu kereta. Perbandingan laju pemulihan tekanan terhadap pola normal referensi menjadi indikator utama model.",
    sensors: [
      { key: "Reservoirs_mean", label: "Reservoirs", labelId: "Tekanan Reservoir", unit: "bar", decimals: 3 },
      { key: "active_actual_rate", label: "Actual Recovery", labelId: "Laju Pemulihan Aktual", unit: "bar/min", decimals: 3 },
      { key: "active_expected_rate", label: "Expected Recovery", labelId: "Laju Ekspektasi Referensi", unit: "bar/min", decimals: 3 },
      { key: "active_recovery_deficit", label: "Deficit Residual", labelId: "Defisit Pemulihan", unit: "bar/min", decimals: 3 },
    ],
    cameraPos: [2.75, 3.78, 3.2],
    cameraTarget: [1.95, 2.64, 0.02],
  },
  {
    id: "pneumatic_panel",
    name: "Pneumatic Distribution Panel",
    nameId: "Panel Distribusi Pneumatik",
    subsystem: "Secondary Control & LPS",
    subsystemId: "Kontrol Sekunder & Tekanan Rendah",
    description:
      "Distributes regulated air to train pneumatic subsystems. TP3 tracks panel pressure closely matching Reservoirs while LPS flags critical pressure below 7 bar.",
    descriptionId:
      "Menyalurkan udara teregulasi ke subsistem pneumatik kereta. Tekanan panel (TP3) mengikuti tangki reservoir, sedangkan LPS menandai tekanan kritis di bawah 7 bar.",
    sensors: [
      { key: "TP3_mean", label: "TP3 Pressure", labelId: "Tekanan Panel (TP3)", unit: "bar", decimals: 3 },
      { key: "LPS_max", label: "LPS (<7 bar)", labelId: "Sinyal Tekanan Rendah (LPS)", unit: "", decimals: 1 },
      { key: "Caudal_impulses_mean", label: "Airflow impulses", labelId: "Pulsa Aliran Udara", unit: "cnt", decimals: 2 },
    ],
    cameraPos: [3.45, 3.72, 3.0],
    cameraTarget: [2.65, 2.69, 0.0],
  },
];
