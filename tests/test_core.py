"""Core test suite for Veteran (runs against the deterministic local mirror)."""
from __future__ import annotations

import json
import os
import shutil
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

os.environ["MEMORY_BACKEND"] = "local"
os.environ["LLM_BACKEND"] = "local"

from app import eval as eval_mod  # noqa: E402
from app.interview import submit_expert_answer  # noqa: E402
from app.memory import DATA_DIR, MemoryService  # noqa: E402
from app.reasoning import diagnose, record_outcome  # noqa: E402
from app.risk import gap_questions, risk_report  # noqa: E402

RUNTIME_FILES = ["local_memories.json", "ledger.json", "band_log.jsonl"]


@pytest.fixture(autouse=True)
def clean_runtime():
    backups = {}
    for f in RUNTIME_FILES:
        p = DATA_DIR / f
        if p.exists():
            backups[f] = p.read_bytes()
            p.unlink()
    yield
    for f in RUNTIME_FILES:
        p = DATA_DIR / f
        if p.exists():
            p.unlink()
    for f, data in backups.items():
        (DATA_DIR / f).write_bytes(data)


def test_initial_risk_is_high():
    m = MemoryService()
    r = risk_report("fl-3", m)
    assert r.score >= 65, r
    assert "calibration_drift" in r.missing_classes
    assert "electrical_fault" in r.missing_classes
    assert r.top_technician == "Suresh"
    assert r.single_tech_share == 1.0


def test_diagnose_grounded_and_cited():
    m = MemoryService()
    d = diagnose("FL-3 filler keeps jamming at startup. What should I check first?", m, "fl-3")
    assert not d.abstained
    assert "star-wheel" in d.answer.lower() and "gap" in d.answer.lower()
    assert d.evidence, "grounded answer must carry evidence"
    assert d.confidence > 0.7
    assert d.hypotheses and d.hypotheses[0].failure_class == "sensor_drift"


def test_unknown_fault_abstains():
    m = MemoryService()
    d = diagnose("FL-3 fill volume is drifting down across the shift. What calibration offset should I use?", m, "fl-3")
    assert d.abstained
    assert "don't know" in d.answer.lower()


def test_interview_fills_gap_and_drops_risk():
    m = MemoryService()
    before = risk_report("fl-3", m)
    assert "calibration_drift" in before.missing_classes
    res = submit_expert_answer(
        "fl-3",
        "calibration_drift",
        "Zero the load cell with an empty bottle, then set the offset to +2.4 g. Confirmed fix.",
        m,
    )
    assert res["after"]["score"] < res["before"]["score"]
    assert "calibration_drift" not in res["after"]["missing_classes"]
    d = diagnose("FL-3 fill volume is drifting. What calibration offset?", m, "fl-3")
    assert not d.abstained
    assert "load cell" in d.answer.lower()


def test_outcome_increases_proof_count():
    m = MemoryService()
    d = diagnose("FL-3 filler keeps jamming at startup", m, "fl-3")
    obs_before = next(o for o in m.observations("fl-3") if o["failure_class"] == "sensor_drift")
    res = record_outcome("fl-3", "sensor_drift", True, d.query, d.answer, m)
    assert res["proof_count"] == obs_before["proof_count"] + 1


def test_gap_questions_order_missing_first():
    m = MemoryService()
    gaps = gap_questions("fl-3", m)
    assert gaps
    assert gaps[0].kind == "missing"
    assert any(g.failure_class == "calibration_drift" for g in gaps)


def test_golden_set_perfect():
    summary = eval_mod.run_eval(MemoryService(), persist=False)
    assert summary["total"] == 20
    assert summary["passed"] == 20, [r for r in summary["rows"] if not r["passed"]]


def test_api_smoke():
    from fastapi.testclient import TestClient
    from app.main import app

    client = TestClient(app)
    assert client.get("/api/health").status_code == 200
    r = client.get("/api/assets")
    assert r.status_code == 200 and len(r.json()["assets"]) == 3
    r = client.post("/api/diagnose", json={"query": "FL-3 jams at startup", "asset_id": "fl-3"})
    assert r.status_code == 200
    body = r.json()
    assert body["abstained"] is False and body["evidence"]
