# Phase 2.6A Apply Instructions

Copy the contents of this ZIP into the repository root and overwrite the matching files. The ZIP contains only the Phase 2.6A changed frontend files.

Run from the repository root:

```bash
cd frontend
npm run build
cd ..
git add frontend/src/App.tsx frontend/src/index.css frontend/src/main.tsx frontend/src/views/OverviewView.tsx frontend/src/components/RoleSwitcher.tsx frontend/src/experience.tsx
git commit -m "feat(ui): introduce role-based workstation experience"
git push -u origin feat/phase-2-6
```

Do not commit this checkpoint directly to `main`.
