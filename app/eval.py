"""Golden-set evaluation harness (ablation-ready)."""
from __future__ import annotations

import json
import re
from pathlib import Path

from .config import DATA_DIR, ROOT, STATE_DIR
from .memory import MemoryService, load_ledger
from .reasoning import diagnose

RESULTS_DIR = STATE_DIR / "results"


def _norm(s: str) -> str:
    s = (s or "").lower()
    s = s.replace("-", " ").replace("/", " ")
    s = re.sub(r"[^a-z0-9 ]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def run_eval(memory: MemoryService | None = None, persist: bool = True) -> dict:
    memory = memory or MemoryService()
    golden = json.loads((DATA_DIR / "golden_set.json").read_text())
    rows = []
    ans_total = ans_pass = abst_total = abst_pass = 0
    citation_hits = 0
    conf_sum = 0.0
    for item in golden:
        diag = diagnose(item["question"], memory, asset_id=item["asset_id"])
        expected_ok = any(h.failure_class in item.get("expected_classes", []) for h in diag.hypotheses[:2])
        if item.get("answerable", True):
            ans_total += 1
            must = [_norm(m) for m in item.get("must_include", [])]
            ans_norm = _norm(diag.answer)
            included = all(m in ans_norm for m in must) if must else True
            ok = (not diag.abstained) and included and expected_ok
            ans_pass += int(ok)
        else:
            abst_total += 1
            ok = diag.abstained
            included = True
            abst_pass += int(ok)
        has_cit = bool(diag.evidence)
        citation_hits += int(has_cit and not diag.abstained)
        conf_sum += diag.confidence
        rows.append(
            {
                "id": item["id"],
                "category": item.get("category"),
                "answerable": item.get("answerable", True),
                "passed": bool(ok),
                "abstained": diag.abstained,
                "confidence": diag.confidence,
                "expected_classes": item.get("expected_classes", []),
                "top_hypothesis": diag.hypotheses[0].failure_class if diag.hypotheses else None,
                "must_include_ok": included,
                "citations": len(diag.evidence),
                "answer": diag.answer[:220],
            }
        )
    total = len(golden)
    passed = ans_pass + abst_pass
    summary = {
        "total": total,
        "passed": passed,
        "accuracy": round(passed / total, 3) if total else 0.0,
        "answerable_passed": ans_pass,
        "answerable_total": ans_total,
        "answerable_accuracy": round(ans_pass / ans_total, 3) if ans_total else 0.0,
        "abstention_correct": abst_pass,
        "abstention_total": abst_total,
        "abstention_accuracy": round(abst_pass / abst_total, 3) if abst_total else 0.0,
        "citation_coverage": round(min(1.0, citation_hits / max(1, ans_total)), 3),
        "mean_confidence": round(conf_sum / total, 3) if total else 0.0,
        "memory_backend": memory.status()["hindsight"],
        "rows": rows,
    }
    if persist:
        try:
            RESULTS_DIR.mkdir(parents=True, exist_ok=True)
            (RESULTS_DIR / "eval.json").write_text(json.dumps(summary, indent=2))
        except Exception:
            pass  # read-only serverless filesystem
    return summary
