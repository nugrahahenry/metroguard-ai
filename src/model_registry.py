"""Authoritative MetroGuard AI model registry shared across Phase 2.4 pipeline and API."""
from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Any


@dataclass(frozen=True)
class ModelSpec:
    """Metadata defining provenance, recovery family, and UI role for a replayable model."""

    model_id: str
    short_label: str
    display_name: str
    descriptive_name: str
    experiment_id: str
    scope: str
    scope_label: str
    role: str
    recovery_family: str  # "none" | "R0" | "R2"
    persistence_k: int
    threshold_type: str  # "quantile_p99_5" | "fixed_rule"
    threshold_label: str
    color: str
    summary_description: str

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


MODEL_REGISTRY: dict[str, ModelSpec] = {
    "M01_R2_residual_k3": ModelSpec(
        model_id="M01_R2_residual_k3",
        short_label="M01+k3",
        display_name="M01 · Contextual Pressure Recovery + Persistence (k=3)",
        descriptive_name="Contextual Pressure Recovery + Temporal Persistence",
        experiment_id="phase1_6/retrospective_exploratory_001",
        scope="retrospective_exploratory",
        scope_label="Retrospective Exploratory (Phase 1.6 · Global P99.5)",
        role="selected_demonstration_candidate",
        recovery_family="R2",
        persistence_k=3,
        threshold_type="quantile_p99_5",
        threshold_label="Global P99.5 Threshold",
        color="#00A9D6",
        summary_description=(
            "Selected demonstration candidate from Phase 1.6 exploratory review: compares actual reservoir "
            "pressure recovery against R2 context expectation (state + pressure bin + state age) and requires "
            "3 consecutive valid exceeding minutes."
        ),
    ),
    "M04_IF_R2_k3": ModelSpec(
        model_id="M04_IF_R2_k3",
        short_label="M04+k3",
        display_name="M04 · IF + R2 Recovery + Persistence (k=3)",
        descriptive_name="Isolation Forest + Contextual Recovery Ablation Control",
        experiment_id="phase1_6/retrospective_exploratory_001",
        scope="retrospective_exploratory",
        scope_label="Retrospective Exploratory (Phase 1.6 · Global P99.5)",
        role="ablation_control",
        recovery_family="R2",
        persistence_k=3,
        threshold_type="quantile_p99_5",
        threshold_label="Global P99.5 Threshold",
        color="#5367A3",
        summary_description=(
            "Ablation control combining Isolation Forest with R2 recovery residual under equal-weight "
            "calibration normalization and k=3 persistence."
        ),
    ),
    "M07_M06_k3": ModelSpec(
        model_id="M07_M06_k3",
        short_label="M07",
        display_name="M07 · Hybrid IF + LOF + R2 + Persistence (k=3)",
        descriptive_name="Hybrid Multivariate + Contextual Recovery Comparison",
        experiment_id="phase1_6/retrospective_exploratory_001",
        scope="retrospective_exploratory",
        scope_label="Retrospective Exploratory (Phase 1.6 · Global P99.5)",
        role="hybrid_comparison",
        recovery_family="R2",
        persistence_k=3,
        threshold_type="quantile_p99_5",
        threshold_label="Global P99.5 Threshold",
        color="#F28C28",
        summary_description=(
            "Hybrid comparison fusing IF, LOF, and R2 residual with k=3 persistence. Note: z_LOF contributes "
            "88.97% of review score variance."
        ),
    ),
    "E06_STRL": ModelSpec(
        model_id="E06_STRL",
        short_label="E06",
        display_name="E06 · Frozen STRL Legacy Candidate (R0, k=3)",
        descriptive_name="Frozen Phase 1.4 STRL Benchmark Candidate",
        experiment_id="phase1_4/run_001",
        scope="reviewed_benchmark",
        scope_label="Frozen Phase 1.4 Reviewed Benchmark",
        role="legacy_frozen_candidate",
        recovery_family="R0",
        persistence_k=3,
        threshold_type="quantile_p99_5",
        threshold_label="Shared P99.5 Threshold",
        color="#D9A600",
        summary_description=(
            "Frozen Phase 1.4 STRL candidate (IF + LOF + R0 state-only recovery, k=3). Preserved unchanged; "
            "misses Event 4 because raw hits never reach a 3-window streak."
        ),
    ),
    "E05_IF_LOF_residual": ModelSpec(
        model_id="E05_IF_LOF_residual",
        short_label="E05",
        display_name="E05 · Hybrid + R0 Residual (k=1)",
        descriptive_name="Unfiltered Hybrid + R0 Residual Baseline",
        experiment_id="phase1_4/run_001",
        scope="reviewed_benchmark",
        scope_label="Frozen Phase 1.4 Reviewed Benchmark",
        role="ablation_baseline",
        recovery_family="R0",
        persistence_k=1,
        threshold_type="quantile_p99_5",
        threshold_label="Shared P99.5 Threshold",
        color="#007CA8",
        summary_description="Identical score and threshold to E06_STRL without temporal persistence (k=1).",
    ),
    "E04_IF_LOF": ModelSpec(
        model_id="E04_IF_LOF",
        short_label="E04",
        display_name="E04 · IF + LOF Fusion (k=1)",
        descriptive_name="Multivariate Point Fusion Comparator",
        experiment_id="phase1_4/run_001",
        scope="reviewed_benchmark",
        scope_label="Frozen Phase 1.4 Reviewed Benchmark",
        role="ablation_baseline",
        recovery_family="none",
        persistence_k=1,
        threshold_type="quantile_p99_5",
        threshold_label="Shared P99.5 Threshold",
        color="#5367A3",
        summary_description="Equal-weight fusion of Isolation Forest and Local Outlier Factor without recovery residual.",
    ),
    "E03_residual": ModelSpec(
        model_id="E03_residual",
        short_label="E03",
        display_name="E03 · R0 State-Only Recovery Residual (k=1)",
        descriptive_name="State-Conditioned Recovery Residual Baseline",
        experiment_id="phase1_4/run_001",
        scope="reviewed_benchmark",
        scope_label="Frozen Phase 1.4 Reviewed Benchmark",
        role="ablation_baseline",
        recovery_family="R0",
        persistence_k=1,
        threshold_type="quantile_p99_5",
        threshold_label="Shared P99.5 Threshold",
        color="#007C82",
        summary_description="State-only (R0) reservoir pressure recovery deficit without IF/LOF or persistence.",
    ),
    "E02_LOF": ModelSpec(
        model_id="E02_LOF",
        short_label="E02",
        display_name="E02 · Local Outlier Factor (k=1)",
        descriptive_name="Local Outlier Factor Research Comparator",
        experiment_id="phase1_4/run_001",
        scope="reviewed_benchmark",
        scope_label="Frozen Phase 1.4 Reviewed Benchmark",
        role="research_baseline",
        recovery_family="none",
        persistence_k=1,
        threshold_type="quantile_p99_5",
        threshold_label="Shared P99.5 Threshold",
        color="#9333EA",
        summary_description="Density-based LOF (35 neighbors, novelty=True) trained on 15,000 shared windows.",
    ),
    "E01_IF": ModelSpec(
        model_id="E01_IF",
        short_label="E01",
        display_name="E01 · Isolation Forest (k=1)",
        descriptive_name="Isolation Forest Research Comparator",
        experiment_id="phase1_4/run_001",
        scope="reviewed_benchmark",
        scope_label="Frozen Phase 1.4 Reviewed Benchmark",
        role="research_baseline",
        recovery_family="none",
        persistence_k=1,
        threshold_type="quantile_p99_5",
        threshold_label="Shared P99.5 Threshold",
        color="#2563EB",
        summary_description="Tree-based Isolation Forest (100 estimators, seed 42) trained on 15,000 shared windows.",
    ),
    "E00_rule": ModelSpec(
        model_id="E00_rule",
        short_label="E00",
        display_name="E00 · Rule-Based Detection (<7 bar / LPS)",
        descriptive_name="Rule-Based Detection (<7 bar / LPS)",
        experiment_id="phase1_4/run_001",
        scope="reviewed_benchmark",
        scope_label="Frozen Phase 1.4 Reviewed Benchmark",
        role="research_baseline",
        recovery_family="none",
        persistence_k=1,
        threshold_type="fixed_rule",
        threshold_label="Fixed Rule Threshold (0.5; <7 bar or LPS=1)",
        color="#64748B",
        summary_description="Rule-Based Detection baseline (untrained) flagging Reservoirs_min < 7.0 bar or active LPS switch.",
    ),
}

DEFAULT_DEMO_MODEL = "M01_R2_residual_k3"


def get_model_spec(model_id: str) -> ModelSpec:
    if model_id not in MODEL_REGISTRY:
        raise KeyError(f"Unknown model_id: {model_id}")
    return MODEL_REGISTRY[model_id]


def list_registry_dicts() -> list[dict[str, Any]]:
    return [spec.to_dict() for spec in MODEL_REGISTRY.values()]
