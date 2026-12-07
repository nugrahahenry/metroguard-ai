"""Load immutable evidence and verify presentation-level arithmetic (no model fitting)."""
from __future__ import annotations

import csv
import hashlib
import io
import json
import math
import statistics
from dataclasses import dataclass
from pathlib import Path
from typing import Any

FREEZE = "d721d17c486b94ea9ce791da7ceb5fa9c204a836"
CANDIDATE = "M01_R2_residual_k3"
BEFORE = "M01_R2_residual"
RETRO = "retrospective_exploratory"
BASELINE = "reviewed_benchmark_frozen"
SOURCES = {
    "metrics": ("outputs/scientific_freeze/MASTER-METRICS.csv", "09291900b4496f5488ebe6c82bd353cbb190773b"),
    "events": ("outputs/scientific_freeze/EVENT-RESULTS.csv", "0e033dc63aacb063bd4629e2e7570344f957d2e2"),
    "configuration": ("outputs/scientific_freeze/MODEL-CONFIGURATION.json", "3630701d5590b9eb3533d75869dadc7b5349f364"),
    "manifest": ("outputs/scientific_freeze/EVIDENCE-MANIFEST.json", "36dc9cc2bf66614933f4685cbff7f4b33664397b"),
    "recovery": ("outputs/phase1_6/dev_run_001/recovery-isolation-metrics.csv", "cfe8a68280ca54b994f5eca87deabb9fe32dd76c"),
}
BASE_MODELS = ("E00_rule", "E01_IF", "E02_LOF")
RETRO_MODELS = ("M00_R0_residual", "M00_R0_residual_k3", BEFORE, CANDIDATE,
                "M04_IF_R2_k3", "M05_LOF_R2_k3", "M07_M06_k3")
LABELS = dict(zip(BASE_MODELS + RETRO_MODELS, (
    "Rule-Based Detection", "Isolation Forest", "Local Outlier Factor",
    "R0 (k=1)", "R0 (k=3)", "R2 (k=1)", "R2 (k=3)",
    "IF + R2 (k=3)", "LOF + R2 (k=3)", "IF + LOF + R2 (k=3)")))

class EvidenceError(ValueError):
    """Evidence unavailable or inconsistent: fail closed rather than invent a result."""


def blob_sha(raw: bytes) -> str:
    return hashlib.sha1(b"blob " + str(len(raw)).encode("ascii") + b"\0" + raw).hexdigest()


def read_verified(root: Path, relative: str, expected: str) -> str:
    path = root / relative
    raw = path.read_bytes()
    # Git for Windows may materialize text with CRLF. Accept the exact blob or
    # its LF-normalized checkout representation, not arbitrary edited content.
    normalized = raw.replace(b"\r\n", b"\n")
    for data in (raw, normalized):
        if blob_sha(data) == expected:
            return data.decode("utf-8-sig")
    raise EvidenceError(f"Frozen Git blob mismatch: {relative}")


def one(rows: list[dict], **criteria: str) -> dict:
    matches = [row for row in rows if all(row.get(k) == v for k, v in criteria.items())]
    if len(matches) != 1:
        raise EvidenceError(f"Expected one row, got {len(matches)}: {criteria}")
    return matches[0]


def number(row: dict, key: str) -> float:
    value = float(row[key])
    if not math.isfinite(value):
        raise EvidenceError(f"Non-finite value: {key}")
    return value


def integer(row: dict, key: str) -> int:
    value = number(row, key)
    if value < 0 or not value.is_integer():
        raise EvidenceError(f"Expected non-negative integer: {key}")
    return int(value)


def agree(name: str, actual: float, expected: float) -> None:
    if not math.isclose(actual, expected, rel_tol=1e-10, abs_tol=1e-10):
        raise EvidenceError(f"{name} mismatch: {actual} != {expected}")


@dataclass(frozen=True)
class Evidence:
    baselines: tuple[dict, ...]
    retrospective: tuple[dict, ...]
    events: tuple[dict, ...]
    event_results: tuple[dict, ...]
    configuration: dict
    manifest: dict
    recovery: tuple[dict, ...]

    @property
    def selected(self) -> dict:
        return one(list(self.retrospective), model=CANDIDATE)

    @property
    def before(self) -> dict:
        return one(list(self.retrospective), model=BEFORE)

    @property
    def reduction(self) -> float:
        return 1 - integer(self.selected, "non_event_alarm_episodes") / integer(self.before, "non_event_alarm_episodes")


def assemble(metrics: list[dict], events: list[dict], configuration: dict, manifest: dict,
             recovery: list[dict]) -> Evidence:
    baseline = tuple(one(metrics, model=m, evaluation_scope=BASELINE, support_scope="all_eligible",
                         threshold_mode="fixed_physical_rule" if m == "E00_rule" else "shared_p99_5") for m in BASE_MODELS)
    retro = tuple(one(metrics, model=m, evaluation_scope=RETRO, threshold_mode="global", support_scope="native") for m in RETRO_MODELS)
    ev = tuple(one(events, model=CANDIDATE, evaluation_scope=RETRO, threshold_mode="global", support_scope="native", event_id=f"event_{i}") for i in range(1, 5))
    rec = tuple(one(recovery, fold=fold, recovery_model=model, support_scope="common")
                for fold in ("fold_a", "fold_b") for model in ("R_global", "R0_state", "R1_pressure", "R2_phase"))
    evidence = Evidence(baseline, retro, ev, tuple(events), configuration, manifest, rec)
    validate(evidence)
    return evidence


def validate(e: Evidence) -> None:
    selected, before = e.selected, e.before
    c = e.configuration["selected_demonstration_candidate"]
    if c["model_id"] != CANDIDATE or c["threshold_mode"] != "global":
        raise EvidenceError("Unexpected selected model configuration")
    agree("persistence", number(selected, "persistence_k"), c["persistence_k"])
    agree("threshold", number(selected, "threshold_value"), c["global_threshold"])
    agree("same score threshold", number(before, "threshold_value"), number(selected, "threshold_value"))
    agree("before persistence", number(before, "persistence_k"), 1)
    for key in ("eligible_windows", "supported_windows", "unknown_windows", "observable_events"):
        agree(key + " exposure", number(before, key), number(selected, key))
    agree("window support", integer(selected,"supported_windows") + integer(selected,"unknown_windows"), integer(selected,"eligible_windows"))
    coverages, delays = [], []
    total_alarm = total_eligible = 0
    for row in e.events:
        n = integer(row,"event_windows_eligible")
        supported = integer(row,"event_windows_supported")
        alarms = integer(row,"alarm_windows")
        if not 0 <= alarms <= supported <= n or n == 0:
            raise EvidenceError("Invalid event denominator")
        coverage = alarms / n
        agree("event coverage", coverage, number(row,"event_coverage_eligible"))
        coverages.append(coverage)
        total_alarm += alarms
        total_eligible += n
        detected = row["detected"].lower() == "true"
        if detected != (alarms > 0):
            raise EvidenceError("Detection flag differs from alarm windows")
        if detected:
            delays.append(number(row,"detection_delay_minutes"))
            from datetime import datetime
            interval = next(x for x in e.configuration["events"] if x["id"] == row["event_id"])
            start, end, first = map(datetime.fromisoformat, (interval["start"], interval["end"], row["first_alarm"]))
            if not start <= first <= end:
                raise EvidenceError("First alarm outside reported interval")
            agree("event delay", (first-start).total_seconds()/60, delays[-1])
    agree("observable events", len(e.events), number(selected,"observable_events"))
    agree("detected events", len(delays), number(selected,"detected_events"))
    agree("macro coverage", statistics.mean(coverages), number(selected,"macro_event_coverage_eligible"))
    agree("micro coverage", total_alarm / total_eligible, number(selected,"micro_event_coverage_eligible"))
    agree("median delay", statistics.median(delays), number(selected,"median_detection_delay_minutes"))
    agree("max delay", max(delays), number(selected,"max_detection_delay_minutes"))
    agree("episode rate", number(selected,"non_event_alarm_episodes")/number(selected,"non_event_observed_days"), number(selected,"non_event_alarm_episodes_per_observed_day"))
    verified = e.manifest["verified_m01_k3_recomputation"]
    for key in ("macro_event_coverage_eligible","micro_event_coverage_eligible","median_detection_delay_minutes","max_detection_delay_minutes","non_event_alarm_episodes","non_event_alarm_episodes_per_observed_day","non_event_alarm_duration_minutes","eligible_windows","supported_windows","unknown_windows"):
        agree("manifest " + key, number(selected,key), float(verified[key]))
    agree("manifest threshold", number(selected,"threshold_value"), float(verified["global_threshold"]))
    if verified["detected_events"] != f'{len(delays)}/{len(e.events)}':
        raise EvidenceError("Manifest event count mismatch")
    for row in e.events:
        v = one(verified["events"], event_id=row["event_id"])
        for key in ("alarm_windows","event_windows_eligible","event_windows_supported","detection_delay_minutes"):
            agree("manifest event " + key, number(row,key), float(v[key]))
        if row["first_alarm"] != v["first_alarm"]:
            raise EvidenceError("Manifest event timestamp mismatch")
    split = e.configuration["split"]
    agree("split review", split["review"]["rows"], number(selected,"eligible_windows"))
    agree("window split", sum(split[k]["rows"] for k in ("train","calibration","review")), e.manifest["raw_dataset"]["window_audit"]["usable_windows"])
    if not 0 <= e.reduction <= 1:
        raise EvidenceError("Unexpected persistence comparison")


def load_evidence(root: Path) -> Evidence:
    """Validate all five pinned source blobs before parsing any data."""
    texts = {key: read_verified(root, *source) for key, source in SOURCES.items()}
    def rows(key: str) -> list[dict]:
        return list(csv.DictReader(io.StringIO(texts[key])))
    return assemble(rows("metrics"), rows("events"), json.loads(texts["configuration"]),
                    json.loads(texts["manifest"]), rows("recovery"))


def find_root(start: Path | None = None) -> Path:
    start = (start or Path.cwd()).resolve()
    for candidate in (start, *start.parents):
        if all((candidate / name).is_file() for name, _ in SOURCES.values()):
            return candidate
    raise EvidenceError("Run inside MetroGuard AI repository containing the frozen evidence files.")
