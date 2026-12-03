# MetroGuard AI Phase 2.5 Test Report

## Baseline

- Repository: `nugrahahenry/metroguard-ai`
- Baseline commit: `f26ca80`
- Phase 2.4 stable tag: `checkpoint-phase-2.4-stable` at `1dfa6f8`

## Passed

- `npm ci`
- `npm run build`
- TypeScript compilation completed with zero errors.
- Vite production bundle completed successfully.
- `git diff --check`

## Existing Python suite

The frontend-only changes do not alter Python behavior. The suite ran 41 tests. 34 passed. 7 baseline failures were caused by missing local Phase 2.4 data artifacts in this environment.

- Missing `data/raw/MetroPT3(AirCompressor).csv`
- Missing Phase 2.4 SQLite replay cache
- API tests therefore returned unavailable data responses

The failures are environment data dependencies and are unrelated to the Phase 2.5 frontend changes.

## E2E status

The existing Playwright E2E suite was not completed in this environment. Chromium was unavailable. Playwright browser download returned HTTP 403 from the restricted browser CDN. The test suite remains ready to run on the user's Windows environment using the Phase 2.4 browser setup.

## Scope verification

- No dataset files changed.
- No model or threshold code changed.
- No persistence or API semantics changed.
- No benchmark CSV or scientific result changed.
