# Changelog — MetroGuard AI

## [Phase 2.4 Final Review Gate Hotfix] — 2026-12-03 (Branch `feat/phase-2-4`)
### Fixed & Verified
- **Confirmed Snapshot Synchronization (`App.tsx` + Views)**: Enforced strict `(model, cursorIdx)` confirmation (`confirmedReplay`) so topbar provenance, clock timestamp, `AIDecisionInspector`, `AssetInspector3D`, `ReplayView`, `OperatingStateView`, `SensorExplorerView`, and `EventInvestigationView` never display stale snapshots under a newer model or cursor while syncing.
- **E-Series R0 Migration Audit (`src/phase2_4.py` & `src/api_server.py`)**: Preserved frozen Phase 1.4 `score`, `raw_alarm`, and `alarm` untouched (`E06_STRL`: 2,153 raw / 569 final), while marking the 44 `supported_pairs == 0` windows on `R0`-dependent models (`E03_residual`, `E05_IF_LOF_residual`, `E06_STRL`) as `known = 0` (`data_status = "unsupported_r0"`) so live replay never regresses to `"no_alarm"`. Separated `data_status` from `historical_decision`.
- **Pre-Migration DB & Trace Alignment + Raw CSV SHA-256 (`src/phase2_4.py`)**: Added `validate_windows_table_alignment()` before mutating SQLite `scores`, computed actual SHA-256 of `data/raw/MetroPT3(AirCompressor).csv` (`db30ccb4ea402e3c8bf2c99db06e288d4f2a772f6928f9dbe26a920d69793e24`), and matched against `protocol.json`.
- **Rule-Based Detection Naming & Fixed Threshold Distinction**: Unified `Rule-Based Detection` naming and explicit `threshold_type = "fixed_rule"` (`threshold_label = "Fixed Rule Threshold (0.5; <7 bar or LPS=1)"`) across `src/model_registry.py`, API, UI, and docs instead of `P99.5 Threshold`.
- **Unknown & Negative Score Gauge (`AIDecisionInspector.tsx`)**: Replaced `0%` clamping with explicit hatched `unknown` gauge track and diverging signed negative z-score gauge (anchor `0` baseline, negative region in cyan).
- **Regression & Launcher Tests**: Added `tests/test_phase2_4.py` (41 Python unit tests OK), delayed API response + rapid switching + unknown/negative gauge E2E tests (`e2e_workstation.mjs` PASS at `1440x900` & `1920x1080`), and verified `validate_phase2_4.bat`, `start_workstation.bat` (CMD), and `start_workstation.ps1` (PowerShell).

## [Phase 2.4] — 2026-12-03 (Branch `feat/phase-2-4`)
### Added
- `src/model_registry.py`: Authoritative backend registry covering `M01_R2_residual_k3` (selected demonstration candidate), `M04_IF_R2_k3` (ablation control), `M07_M06_k3` (hybrid comparison), and frozen `E00_rule`–`E06_STRL`.
- `src/phase2_4.py`: 5-stage scientific replay validator & atomic Windows-safe SQLite migration (`scores` with `known`/`streak`, `recovery_r2` exact trace, `model_registry` table), generating `outputs/phase2_4/replay-provenance-manifest.json` and `VALIDATION-REPORT.md`.
- Windows launcher & validation scripts under `scripts/` (`resolve_python.bat`, `validate_phase2_4.bat/.ps1`, `start_workstation.bat/.ps1`).
- Human-Centered Design layer: global `Simple View` / `Engineering View` toggle, `AIDecisionInspector.tsx`, dual-coded Lucide status badges, and explicit caveats.
- `notebooks/MetroGuard_Phase2_4_Presentation.ipynb`, `docs/API-DOCUMENTATION.md`, `docs/HUMAN-CENTERED-DESIGN.md`, `HANDOFF-PHASE-2.4.md`.

### Fixed
- Eliminated hardcoded benchmark numbers in `OverviewView.tsx`.
- Added `AbortController` + monotonic request sequencing and syncing indicator to prevent stale API responses during rapid cursor/model changes.
- Prevented `R0` recovery expectations from being displayed for `R2` models (exact `R2` trace joined via `recovery_r2`).
- Replaced `.toFixed()` calls with null-safe `formatNum`/`formatPct` utilities.
- Fixed `OperatingStateView.tsx` so unknown states map to `-1` (`UNKNOWN`) instead of `0` (`OFF`).
- Separated Phase 1.4 and Phase 1.6 charts cleanly in `ModelComparisonView.tsx` (moved variance contribution out of Phase 1.4 tab).
- Relabeled `±15m` buttons to `-15 obs` / `+15 obs` with calendar span telemetry.
- Made `frontend/tests/e2e_workstation.mjs` portable via local `playwright` devDependency (tested at `1440x900` and `1920x1080`).

## [Phase 2.0–2.3] — 2026-12-02
- Consolidated project into `UAS_MetroPT3`, built SQLite replay cache (`158,852` review windows), FastAPI server, React/TypeScript/Plotly/Three.js workstation with 2D schematic fallback, and Playwright E2E suite.

## [Phase 1.6–1.7] — 2026-12-02
- Implemented `src/phase1_6.py` (Fold A/B dev validation, `R_global` vs `R0–R2` isolation, global vs state-conditioned P99.5, `M00–M07` + `k=3` persistence controls), `docs/paper_support/` (13 docs), `outputs/presentation_ready/`, and `notebooks/MetroGuard_Phase1_6_Consolidation.ipynb`.

## [Phase 1.2–1.5] — 2026-11-30 – 2026-12-01
- Causal 60 s windowing, frozen `E00–E06` ablation (`outputs/phase1_4/run_001/`), and `R0–R2` development recovery diagnostics (`outputs/phase1_5/run_001/`).
