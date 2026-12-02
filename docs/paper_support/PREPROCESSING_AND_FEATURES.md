# Preprocessing and Causal Feature Engineering

## 1. Raw Preparation (`prepare_raw`)
1. Strict schema validation (`timestamp` + 7 analog + 8 digital).
2. Parse `timestamp` (reject NaT, timezone-aware, or duplicate timestamps), stable chronological sort.
3. Numeric coercion replacing `+/-inf` with `NaN`.
4. Inter-sample gap: $\Delta t_i = t_i - t_{i-1}$ (seconds); increment `segment_id` whenever $\Delta t_i > 15\text{ s}$ or $\Delta t_i$ is undefined.
5. **Heuristic Operating State** from `Motor_current` ($I_i$):
   - `off`: $I_i < 1.0\text{ A}$
   - `offloaded`: $1.0 \le I_i < 5.5\text{ A}$
   - `loaded`: $5.5 \le I_i < 8.5\text{ A}$
   - `starting`: $I_i \ge 8.5\text{ A}$

## 2. Causal 60 s Windowing (`build_windows`)
- Non-overlapping calendar buckets $[w_{\text{start}}, w_{\text{end}})$ with $w_{\text{end}} = w_{\text{start}} + 60\text{ s}$.
- Decision availability strictly at $w_{\text{end}}$ (zero future observations).
- **Usability criteria**:
  - `n_samples >= 5`
  - `n_segments == 1` (never aggregate across a >15 s gap)
  - `first_sample - window_start <= 15 s` and `window_end - last_sample <= 15 s`
  - Complete non-missing values across all 15 sensors.
- `continuity_id` increments whenever `segment_id` changes OR consecutive usable `window_end` differs from `60 s` (capturing rejected minutes between valid minutes).

## 3. Window Features (57 Base Features / 55 Used by IF & LOF)
- **IF / LOF Feature Vector** (`55` features):
  - For each of 7 analog signals: `mean`, `std`, `min`, `max`, `first`, `last`, `delta` (`last - first`) $\rightarrow 7 \times 7 = 49$.
  - For each of 8 digital signals: `mean` $\rightarrow 8$.
  - Total = `57`? Wait: `7 * 7 + 8 = 57` features (`FEATURES` in `phase1_2.py`, plus `LPS_max` for rule comparator). Let's verify exact length = `57`.
- **Window-Level State (Phase 1.6)**: Mode of raw sample `state` within $[w_{\text{start}}, w_{\text{end}})$, breaking ties with the final sample state in that window.

## 4. Pairwise Pressure Recovery Features (`make_pairs`)
- Computed over consecutive raw observations $(t_{i-1}, t_i)$ satisfying: same 60 s window, same operating `state`, same `segment_id`, and $\Delta t_i > 0$.
- Recovery rate (bar/min): $r_i = 60 \cdot \frac{P_i - P_{i-1}}{\Delta t_i}$ using `Reservoirs`.
- Causal predictors from $t_{i-1}$: `pressure_bin` $= \lfloor P_{i-1} / 1.0 \rfloor$ (bar), `phase` $= \text{early}$ if observed state age at $t_{i-1}$ $< 60\text{ s}$ else $\text{established}$.
