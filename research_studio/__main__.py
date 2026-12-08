"""Run with python -m research_studio. No retraining, no writes to frozen paths."""
from __future__ import annotations
import argparse
import hashlib
import json
import shutil
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from .evidence import EvidenceError, FREEZE, SOURCES, find_root, load_evidence
from .report import figure_data_payload, print_report, summary_markdown


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, help="Repository root (auto-detect if omitted)")
    parser.add_argument("--plain", action="store_true", help="Portable plain terminal output")
    parser.add_argument("--check", action="store_true", help="Verify evidence only; write nothing")
    args = parser.parse_args(argv)
    tmp = None
    try:
        root = find_root(args.root)
        evidence = load_evidence(root)
        print("[OK] Five pinned evidence blobs and candidate aggregates agree.")
        print_report(evidence, args.plain)
        if args.check:
            return 0
        import matplotlib
        matplotlib.use("Agg")
        from .visuals import export_figures, FIGURES
        parent = root / "outputs" / "research_studio"
        # Do not follow a local symlink/junction into the frozen or external directory.
        if parent.resolve() != root / "outputs" / "research_studio":
            raise EvidenceError("Research output directory must not redirect to another path")
        parent.mkdir(parents=True, exist_ok=True)
        tmp = Path(tempfile.mkdtemp(prefix=".building-", dir=parent))
        progress_cls = None
        if not args.plain:
            try:
                from rich.progress import Progress
                progress_cls = Progress
            except ImportError:
                pass
        if progress_cls is None:
            paths = export_figures(evidence, tmp / "figures", lambda name: print(f"[OK] Exported {name} (PNG/SVG)"))
        else:
            with progress_cls() as progress:
                task = progress.add_task("Exporting verified figures", total=len(FIGURES))
                paths = export_figures(evidence, tmp / "figures", lambda _name: progress.advance(task))
        figure_names = [p.relative_to(tmp).as_posix() for p in paths]
        (tmp / "SUMMARY.md").write_text(summary_markdown(evidence, figure_names), encoding="utf-8")
        paths.append(tmp / "SUMMARY.md")
        (tmp / "figure-data.json").write_text(json.dumps(figure_data_payload(evidence), indent=2) + "\n", encoding="utf-8")
        paths.append(tmp / "figure-data.json")
        manifest = {"scientific_freeze_commit": FREEZE, "generated_at_utc": datetime.now(timezone.utc).isoformat(),
                    "verification_scope": "Pinned artifact integrity and aggregate parity; no raw-data recomputation",
                    "source_git_blobs": {p: sha for p, sha in SOURCES.values()},
                    "outputs_sha256": {p.relative_to(tmp).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest() for p in paths}}
        (tmp / "PROVENANCE.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
        target = parent / datetime.now(timezone.utc).strftime("run_%Y%m%dT%H%M%S_%fZ")
        tmp.rename(target)
        tmp = None
        print(f"[OK] Published {len(paths)} outputs + provenance: {target}")
        return 0
    except (EvidenceError, OSError, KeyError, ValueError, ImportError, StopIteration) as exc:
        print(f"[ERROR] Research studio stopped: {exc}", file=sys.stderr)
        return 1
    finally:
        if tmp is not None:
            shutil.rmtree(tmp, ignore_errors=True)

if __name__ == "__main__":
    raise SystemExit(main())
