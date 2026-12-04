# MetroGuard AI — Phase 2.6A.1

Baseline: `d7e54758b5273e16f67520eab863ee3764b54b5d` (Phase 2.6A, main at review time).
Scientific release: `d721d17c486b94ea9ce791da7ceb5fa9c204a836` / `release-scientific-freeze`.
Recommended commit: `refactor(ui): refine persona-specific information and terminology`.

## Apply

This archive contains replacements and additions only. It is not a complete repository. Check that your working tree is clean and HEAD equals the baseline above. Create or switch to the development branch before extracting into the repository root. Do not overwrite unrelated local edits. Review `git diff --stat`, `git diff --check`, and untracked files with `git status` before staging. Do not stage datasets, caches or build artifacts.

## Changed source files

- `frontend/src/display.ts` (new): localized display terminology for ten model IDs and fifteen sensor fields; null-safe number presentation; separates human labels from API identifiers.
- `frontend/src/components/RoleDecisionSummary.tsx` (new): supervisor investigation summary and engineer telemetry readings based only on the confirmed replay response. Unknown and synchronization are explicit. No component diagnosis or safety commands.
- `frontend/src/App.tsx`: friendly model names and evaluation scope, researcher-only experiment ID in the shell, role change resets detail mode, selected model IDs and replay state remain intact.
- `frontend/src/experience.tsx`: guarded browser preference storage and stable callbacks.
- `frontend/src/components/RoleSwitcher.tsx`: simplify localized role lookup and remove unused variable.
- `frontend/src/views/OverviewView.tsx`: role-specific content, benchmark metrics/scatter limited to Researcher; keep event navigation for all roles, clarify static retrospective evidence, distinguish unavailable first-alarm data from a missed event. Missing metric values no longer displayed as fabricated zero.
- `frontend/src/views/SensorExplorerView.tsx`: readable labels, localized primary chart controls, explicit observed-window aggregation and dual-axis scales, optional reference disclosure, separate static training reference from replay, stale-response protection, missing correlation cells stay null.
- `frontend/src/index.css`: additive persona styles, keyboard focus, responsive sensor selection. Theme redesign deferred to 2.6B.

## Scientific invariants

No Python files, raw datasets, model parameters, CSVs, experiment IDs, backend API, or frozen notebook files changed. No new computed anomaly decisions. Existing research metrics and the historical replay clock are preserved; the current-state summary is rendered only with a confirmed replay response. All seven navigation modules remain accessible, and all ten registry models retain their original values. Existing Simple/Engineering View toggles and the prior decision inspector are retained to reduce regression risk.

## Verification actually performed

GitHub branch and commit were read via repository connector. All six source files from the uploaded Phase 2.6A archive matched the GitHub blob SHA at the baseline. Sensor Explorer and related API/type contracts were inspected directly from GitHub. Seven changed TS/TSX files were checked with TypeScript transpileModule; five pure display helper checks passed. See static-check-log.txt. The TypeScript check is syntax/transpilation only, not full dependency/type resolution or Vite build. Container has no repository clone or installed application dependencies and cannot resolve GitHub directly. Full build, runtime behavior, and screenshots are NOT VERIFIED. No claim of user acceptance is made.

## Deferred to final local QA (Antigravity)

1. Install existing locked dependencies if required, build frontend, start latest API, run full existing Python and E2E suites. Preserve Scientific Freeze evidence.
2. Verify Supervisor default, role switch does not change selected model/cursor, Engineer gets three confirmed sensor readings, Researcher sees historical benchmark metrics; changing Engineer to Researcher resets detail mode. Existing detail-mode controls and first alarm buttons still work.
3. Test ID/EN terminology and preferences after refresh; storage disabled should not break the app. Check all ten model options retain exact API identifiers.
4. Check event table for detected, missed, and unavailable cases. Static event results are not live predictions.
5. Verify Sensor Explorer selects all fifteen fields, respects gap breaks, missing values and missing correlation cells, does not show stale cursor data, and shows reference figures as training-only. Open collapsed reference charts and test resizing.
6. Visual QA at 1440x900, 1920x1080 and a smaller viewport; check accessibility, chart labels, no horizontal clipping, and no browser errors.
7. Use new logs/screenshots under the final release folder, not prior freeze/phase2_4 files.

## Known limitations and next checkpoint

Localization is partial (shell, Overview, Sensor Explorer and new display layer). The original AI Decision Inspector and other existing module internals still contain English and technical copy; full bilingual coverage is deferred to integrated polish. Researcher view still includes the shared asset and decision context. This is presentation mode, not authorization. No new screenshot or end-to-end test. Theme, geometry, animation, and notebook/terminal presentation are outside this checkpoint. Next: Phase 2.6B adaptive themes; further research-output polish should be separate from frozen research artifacts.
