# Human-Centered Design Layer — Porto Rail Intelligence V1.0 (Phase 2.4C)

Phase 2.4C extends **Porto Rail Intelligence V1.0** without replacing its core visual identity (`#102537` Railway Navy, `#F5C400` Metro Yellow, `#00A9D6` Telemetry Cyan, `#DCE4EA` Metallic Silver, `#F5F8FA` Station White, `#354654` Graphite Steel).

## Applied HCD Principles

1. **Dual Coding & Lucide Iconography**:
   - Status is never conveyed by color alone; every status badge pairs a semantic icon, color, and explicit label:
     - `CheckCircle2` + `#16A879`: **No Active Alarm** *(explicitly notes: not verified healthy)*
     - `AlertTriangle` + `#F28C28`: **Threshold Exceeded (Pending Persistence)**
     - `AlertCircle` + `#E5484D`: **Active Anomaly Alarm (Persistent)**
     - `HelpCircle` + `#94A3B8`: **Unknown / Unsupported Recovery Window**
   - Consistent navigation & telemetry icons: `TrainFront` (Overview/Asset), `History` (Replay), `Activity` (Sensors), `Cpu` (Operating State / Engineering View), `Gauge` (Pressure / Recovery), `Zap` (Motor Current / State), `BrainCircuit` (AI Decision Inspector), `GitCompare` (Model Comparison), `Search` (Event Investigation).

2. **Progressive Disclosure (`Simple View` vs `Engineering View`)**:
   - Global toggle in the top header switches explanation depth while reading the **exact same backend snapshot**:
     - **Simple View**: Plain-language explanation of compressor activity, pressure recovery behavior, persistence confirmation (`W1 / W2 / W3`), and why an alarm is active or silent.
     - **Engineering View**: Surfaces exact `model_id`, `experiment_id`, `scope`, raw `score` vs reference threshold (`P99.5` or `Fixed Rule` for Rule-Based Detection), `data_status` vs `historical_decision`, `streak / persistence_k`, `continuity_id`, and explicit `eligible` / `supported` / `unknown` denominators.

3. **AI Decision Inspector (`frontend/src/components/AIDecisionInspector.tsx`)**:
   - Directly answers six operator questions at the active replay cursor:
     1. What the compressor is doing (`operating_state` + `Motor_current_mean`).
     2. How reservoir pressure is changing vs active reference (`R2`, `R0`, or `none`).
     3. How large the deviation / recovery deficit is.
     4. Whether the score exceeds the reference threshold (signed gauge supporting negative z-scores below median `0`, positive score vs threshold line, and hatched neutral `Unknown / Not Evaluated` track).
     5. How many consecutive valid minutes have exceeded the threshold (`W1`, `W2`, `W3` sequence blocks).
     6. Why the final alarm is active, pending persistence, inactive, or unknown.

4. **Scientific Integrity Guardrails in UI Copy**:
   - Anomaly score is explicitly labeled *"Not Probability"* (never presented as failure probability).
   - Absence of active alarm is explicitly paired with *"Not Verified Healthy"*.
   - System-level anomaly detection is not overstated as localized physical component failure diagnosis.
   - Observation-step playback controls are labeled `-15 obs` / `+15 obs` alongside actual `calendar_span_minutes` so gaps are never disguised as continuous calendar minutes.
