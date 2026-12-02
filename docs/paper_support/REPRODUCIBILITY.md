# Reproducibility Guide

## 1. Environment & Dataset Fingerprint
- **Python Environment**: `C:\HenryDev\1HenryDev\KecerdasanBuatan\App\TIF16_PythonEnv\Scripts\python.exe` (Python `3.12.5`, `pandas 3.1.0`, `numpy 2.5.4`, `scikit-learn 1.9.1`, `matplotlib 3.11.2`).
- **Dataset**: `C:\HenryDev\1HenryDev\KecerdasanBuatan\UAS_MetroPT3\data\raw\MetroPT3(AirCompressor).csv`
  - **SHA-256**: `db30ccb4ea402e3c8bf2c99db06e288d4f2a772f6928f9dbe26a920d69793e24`
- **Fixed Seeds & Deterministic Sampling**: `if_seed = 42`, `np.linspace(..., dtype=int)` for `15,000` shared training windows, `n_jobs = 1`.

## 2. Verification & Execution Commands (from Project Root)
```powershell
$py = "C:\HenryDev\1HenryDev\KecerdasanBuatan\App\TIF16_PythonEnv\Scripts\python.exe"
$csv = "C:\HenryDev\1HenryDev\KecerdasanBuatan\UAS_MetroPT3\data\raw\MetroPT3(AirCompressor).csv"

# 1. Unit tests (31 tests across Phase 1.2, 1.3, 1.5, 1.6)
& $py -m unittest discover -s tests -v

# 2. Validate frozen Phase 1.4 benchmark
& $py -m src.validate_run outputs/phase1_4/run_001

# 3. Phase 1.6 Development-Only Validation (Fold A & Fold B)
& $py -m src.phase1_6 --mode dev --raw $csv --dev-out outputs/phase1_6/dev_run_002

# 4. Phase 1.6 Predeclared Retrospective Exploratory Run
& $py -m src.phase1_6 --mode retrospective --raw $csv --retro-out outputs/phase1_6/retrospective_exploratory_002

# 5. Render Phase 1.6 Porto Rail Intelligence V1.0 figures
& $py -m src.visualize_phase1_6 --dev outputs/phase1_6/dev_run_001 --retro outputs/phase1_6/retrospective_exploratory_001
```
