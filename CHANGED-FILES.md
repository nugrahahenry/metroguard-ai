# MetroGuard AI Phase 2.5 Changed Files

## Modified

- `frontend/src/App.tsx`
  - Menata ulang brand shell, navigation grouping, topbar, model provenance, dan shared replay clock.
  - Mempertahankan seluruh `data-testid`, model selector, playback behavior, confirmed snapshot guard, serta API calls.
- `frontend/src/index.css`
  - Menambahkan visual system premium industrial enterprise untuk shell, cards, navigation, clock controls, data tables, responsive breakpoints, Overview composition, dan page headers.
- `frontend/src/views/OverviewView.tsx`
  - Mengubah urutan menjadi asset-first.
  - Menempatkan APU inspection dan AI Decision Inspector sebagai hero workspace.
  - Memisahkan aggregate research metrics dari current replay telemetry.
- `frontend/src/views/ReplayView.tsx`
- `frontend/src/views/SensorExplorerView.tsx`
- `frontend/src/views/OperatingStateView.tsx`
- `frontend/src/views/RecoveryAnalysisView.tsx`
- `frontend/src/views/ModelComparisonView.tsx`
- `frontend/src/views/EventInvestigationView.tsx`
  - Menambahkan page header konsisten dengan konteks dan tujuan halaman.

## Added

- `frontend/src/components/ViewHeader.tsx`
  - Komponen header halaman bersama dengan Lucide icon, eyebrow, title, description, dan context.

Tidak ada file backend, dataset, konfigurasi eksperimen, SQLite cache, atau API contract yang diubah.
