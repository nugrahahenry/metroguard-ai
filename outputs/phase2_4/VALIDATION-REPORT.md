# Phase 2.4 — Scientific Replay Validation Report

- **Selected Demonstration Candidate**: `M01_R2_residual_k3` (Contextual Pressure Recovery + Temporal Persistence)
- **Source Experiment**: `phase1_6/retrospective_exploratory_001` (`global` P99.5 = `0.961340000000`, `k=3`)
- **Dataset SHA-256**: `db30ccb4ea402e3c8bf2c99db06e288d4f2a772f6928f9dbe26a920d69793e24`
- **Retraining / Retuning**: None (reconstructed directly from Phase 1.6 trace via `persistence_with_unknown`)

## Verified Benchmark Parity (`M01_R2_residual_k3`)
- Detected events: **4/4**
- Macro event coverage (eligible): **34.9511%**
- Micro event coverage (eligible): **31.1995%**
- Median detection delay: **22.5 min**
- Non-event alarm episodes: **51** (0.4772 / observed day)
- Non-event alarm duration: **275.0 min**
- Windows: **158852** eligible / **158808** supported / **44** unknown

## Per-Event Delays
- `event_1`: **27.0 min** (880/1434 windows, cov `61.37%`)
- `event_2`: **0.0 min** (181/391 windows, cov `46.29%`)
- `event_3`: **18.0 min** (439/2859 windows, cov `15.36%`)
- `event_4`: **32.0 min** (45/268 windows, cov `16.79%`)
