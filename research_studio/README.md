# MetroGuard AI · Research Output Studio

A read-only presentation layer for the Scientific Freeze (`release-scientific-freeze`). It does not fit, tune, or run a new anomaly detector. The original Python pipeline and historical notebooks stay unchanged.

## Run from the repository root

```cmd
python -m research_studio --check --plain
python -m research_studio
```

Use the project's existing Python 3.12 virtual environment. Matplotlib is already in `requirements.txt`; Rich is optional (plain text is used automatically if unavailable). No new mandatory dependency. The CLI reads five pinned Git blobs from the local checkout, accepts CRLF conversion, and validates event coverage, delay, counts, reference configuration, manifest, and split arithmetic. This is **artifact-level validation**, not raw-dataset re-execution. A missing or changed source causes a nonzero exit before export.

Each successful export creates a fresh `outputs/research_studio/run_<UTC>/` directory (ignored by Git) with six scientific figures as PNG 300 dpi and SVG, `SUMMARY.md` (with executive findings, caveats, and source provenance), `figure-data.json` (verified source-derived figure datasets with units and scopes), and `PROVENANCE.json` with source Git blob IDs and output SHA-256. Previous runs are not overwritten. The summary and chart labels are Indonesian with established algorithm names in English. The figures use a stacked window audit, chronological split timeline, dot plots, event detection matrix, dumbbells, lollipops, grouped recovery dots, and a scope-separated trade-off scatter; no composite score or radar chart is used.

## Notebook

Open `research_studio/MetroGuard_Research_Demo.ipynb` in Jupyter using the same environment. Run all cells from the repository or `research_studio/` directory. It imports the same evidence, formatting and visualization functions, finds the root, displays concise tables and figures inline, and does not overwrite old notebooks or export files automatically. It is a demonstration of frozen research, **not** a replacement for the existing experimental notebook. For an executed submission copy, use `jupyter nbconvert --to notebook --execute research_studio/MetroGuard_Research_Demo.ipynb --output MetroGuard_Research_Demo_executed.ipynb --output-dir _local/dev-docs/phase2_7b/2_7b_4` from the repository root. Keep original notebook inputs clean. Use the executed copy only after checking output and successful execution.

## Structure

- `evidence.py`: pinned sources, strict row selection by model/evaluation/threshold/support, aggregate checks, and event records for the detection matrix.
- `visuals.py`: common Porto visual style, six plot builders, explicit units and scope labels, export.
- `report.py`: aligned Rich/plain tables, event evidence, source references, exact source-derived calculations with display rounding, limitations.
- `__main__.py`: CLI orchestration, unique run folder, provenance and error handling.
- `MetroGuard_Research_Demo.ipynb`: ten-part analytical narrative from objective through conclusions, using the same verified Evidence and figures.

Scientific caveats remain mandatory. Baseline comparison is frozen Phase 1.4; persistence comparison uses Phase 1.6 global/native; development MAE is common pairs, not event-level validation. Neither zero alarms nor a valid data window guarantees asset health. Non-event alarms are not verified false positives. The selected model is not an independently validated production model.
