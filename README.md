# MetroGuard AI — Phase 1.5

Development-only recovery diagnostics + Porto Rail Intelligence visualization migration. No Word, no dashboard, no benchmark tuning.

Install `python -m pip install -r requirements.txt`. Put original UCI CSV at `data/raw/MetroPT3(AirCompressor).csv` (not bundled). From project root:

```
python -m unittest discover -s tests -v
python -m src.phase1_5 --out outputs/phase1_5/run_002
python -m src.visualize_recovery outputs/phase1_5/run_002
python -m src.visualization outputs/phase1_4/run_001
```

Bundled `run_001` is actual data output; use new directory to prevent accidental overwrite. The last command regenerates only figures from frozen Phase 1.4 outputs. `notebooks/MetroGuard_Phase1_5.ipynb` loads results without rerunning; optional command for clean rerun. See docs/PHASE1_5-RESEARCH-LOG.md and docs/PORTO-RAIL-INTELLIGENCE.md. 26 unit tests passed. Prior actual scores are included as frozen evidence; source of raw dataset is UCI. Do not equate MAE with event detection or claim R2 superiority on failure events.
