# Mathematical Formulation

## 1. Causal Pairwise Recovery Rate
For consecutive raw samples $(t_{i-1}, t_i)$ within the same 60 s window, same `segment_id` ($\Delta t_i = t_i - t_{i-1} \le 15\text{ s}$), and identical operating state $s_i = s_{i-1} = s$:
$$r_i = 60 \cdot \frac{P(t_i) - P(t_{i-1})}{t_i - t_{i-1}} \quad [\text{bar/min}]$$
where $P(t)$ is `Reservoirs` pressure.

## 2. Hierarchical Reference Expectation
Let $\mathcal{P}_{\text{train}}$ be qualifying pairs in `fit`/`train`. For context tuple $\mathbf{c}_i$:
- `R_global`: $\mathbf{c}_i = \emptyset$
- `R0_state`: $\mathbf{c}_i = (s_i)$
- `R1_pressure`: $\mathbf{c}_i = (s_i, b_i)$, $b_i = \lfloor P(t_{i-1}) / 1.0 \rfloor$
- `R2_phase`: $\mathbf{c}_i = (s_i, b_i, \phi_i)$, $\phi_i = \mathbb{I}[\text{age}(t_{i-1}) \ge 60\text{ s}]$

$$\hat{r}_{\text{lvl}}(\mathbf{c}) = \operatorname{median}\{r_j : \mathbf{c}_j = \mathbf{c}, j \in \mathcal{P}_{\text{train}}\} \quad \text{if } |\mathcal{P}_{\text{train}}(\mathbf{c})| \ge 30$$
Hierarchical backoff for `R2_phase`: try `R2_phase` $\rightarrow$ `R1_pressure` $\rightarrow$ `R0_state` $\rightarrow$ `NaN` (`unknown`).

## 3. Window Recovery Deficit Score
For usable window $w$ with supported pairs $\mathcal{S}_w \subseteq \mathcal{P}_w$:
$$S_{\text{rec}}(w) = \begin{cases} \frac{1}{|\mathcal{S}_w|} \sum_{i \in \mathcal{S}_w} \max\big(0,\ \hat{r}_i - r_i\big) & \text{if } |\mathcal{S}_w| \ge 1 \\ \text{NaN (unknown)} & \text{if } |\mathcal{S}_w| = 0 \end{cases}$$

## 4. Calibration Normalization and Ablation Fusion Comparators
*(Selected demonstration candidate `M01_R2_residual_k3` uses the unnormalized $S_{\text{R2}}(w)$ recovery deficit directly. Normalization and equal-weight fusion below apply to comparative ablation variants `M04`, `M05`, `M06`, and `M07`.)*
For component $c \in \{\text{IF}, \text{LOF}, \text{R2}\}$ over finite calibration windows $\mathcal{W}_{\text{cal}}^{\text{fin}}(c)$:
$$m_c = \operatorname{median}(S_c(\mathcal{W}_{\text{cal}}^{\text{fin}})), \quad \sigma_c = \operatorname{IQR}(S_c(\mathcal{W}_{\text{cal}}^{\text{fin}})), \quad z_c(w) = \frac{S_c(w) - m_c}{\sigma_c}$$
Fused comparator scores (undefined / `NaN` whenever any required component is `NaN`):
$$S_{\text{M04}}(w) = \frac{z_{\text{IF}}(w) + z_{\text{R2}}(w)}{2}, \quad S_{\text{M05}}(w) = \frac{z_{\text{LOF}}(w) + z_{\text{R2}}(w)}{2}, \quad S_{\text{M06}}(w) = \frac{z_{\text{IF}}(w) + z_{\text{LOF}}(w) + z_{\text{R2}}(w)}{3}$$

## 5. Thresholding and Temporal Persistence
- **Global threshold (`M01_R2_residual_k3` selected candidate)**: $\tau_{\text{global}} = Q_{0.995}\big(S(\mathcal{W}_{\text{cal}}^{\text{fin}})\big)$ (`0.961340000000002` for `M01`).
- **State-conditioned threshold comparator**: $\tau(s) = Q_{0.995}\big(S(\mathcal{W}_{\text{cal}}^{\text{fin}} \cap \{s\})\big)$ if $|\mathcal{W}_{\text{cal}}^{\text{fin}} \cap \{s\}| \ge 1000$, else $\tau_{\text{global}}$.
- **Raw alarm**: $a^{\text{raw}}_w = \mathbb{I}[S(w) \text{ is finite } \land\ S(w) > \tau_w]$.
- **Persistence ($k=3$)**:
$$h_w = \begin{cases} 0 & \text{if } S(w) \text{ is NaN} \lor a^{\text{raw}}_w = 0 \\ 1 & \text{if } c_w \neq c_{w-1} \land S(w) \text{ is finite} \land a^{\text{raw}}_w = 1 \\ h_{w-1} + 1 & \text{if } c_w = c_{w-1} \land S(w) \text{ is finite} \land a^{\text{raw}}_w = 1 \end{cases}, \qquad a^{\text{final}}_w = \mathbb{I}[h_w \ge k]$$
where $c_w$ is `continuity_id` (for the initial window $w_0$, set $c_0 \neq c_{-1}$ so a threshold-exceeding start gives $h_0 = 1$). Thus a discontinuity resets prior history before evaluating window $w$, yielding $h_w = 1$ if $w$ itself exceeds $\tau_w$ and is finite, whereas unknown or non-exceeding windows always yield $h_w = 0$.
