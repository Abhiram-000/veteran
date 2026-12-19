"""Proactive Exit Interview: turn knowledge gaps into expert answers, and
mirror the conversation into the Band AI handover room."""
from __future__ import annotations

import json
import subprocess
from datetime import datetime
from pathlib import Path

from .config import DATA_DIR, get_settings
from .memory import ASSETS, BAND_LOG, FAILURE_CLASSES, MemoryService
from .risk import risk_report


def submit_expert_answer(
    asset_id: str, failure_class: str, answer_text: str, memory: MemoryService, expert: str = "Suresh"
) -> dict:
    """Retain the expert's answer as an exit-interview memory; return before/after risk."""
    before = risk_report(asset_id, memory)
    now = datetime.now().astimezone().isoformat(timespec="seconds")
    asset = ASSETS.get(asset_id, {})
    meta = FAILURE_CLASSES.get(failure_class, {})
    slug = f"{failure_class}-{abs(hash(answer_text + now)) % 100000}"
    doc = {
        "doc_id": f"asset:{asset_id}:exit_interview:{now[:10]}:{slug}",
        "asset_id": asset_id,
        "technician": expert,
        "date": now,
        "context": "exit_interview",
        "symptom": "exit_interview",
        "symptom_label": f"Exit interview — {meta.get('short', failure_class)}",
        "failure_class": failure_class,
        "outcome": "verified_fact",
        "severity": "downtime",
        "summary": answer_text.strip()[:600],
        "tags": [
            f"failure_class:{failure_class}",
            "outcome:verified_fact",
            "source:exit_interview",
            f"asset:{asset_id}",
        ],
        "content": f"{expert} ({now}): Exit interview about {asset.get('short_name', asset_id)} — "
        f"{meta.get('label', failure_class)}. {answer_text.strip()}",
    }
    backend = memory.retain(asset_id, doc)
    after = risk_report(asset_id, memory)
    return {
        "ok": True,
        "backend": backend,
        "doc_id": doc["doc_id"],
        "before": before.model_dump(),
        "after": after.model_dump(),
        "delta": round(after.score - before.score, 1),
    }


def band_post(text: str) -> dict:
    """Post a message to the Band handover room when configured; always log locally."""
    s = get_settings()
    now = datetime.now().astimezone().isoformat(timespec="seconds")
    entry = {"ts": now, "text": text, "sent": False, "backend": "log"}
    if s.band_enabled and s.band_chat_id:
        try:
            msg = text if "@" in text else f"{s.band_mention} {text}"
            cmd = ["band", "send"]
            if s.band_as:
                cmd += ["--as", s.band_as]
            cmd += [s.band_chat_id, msg]
            proc = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                timeout=20,
            )
            entry["sent"] = proc.returncode == 0
            entry["backend"] = "band-cli"
            entry["exit"] = proc.returncode
            entry["stderr"] = (proc.stderr or "")[:300]
        except Exception as exc:  # pragma: no cover - defensive
            entry["error"] = str(exc)[:200]
    with BAND_LOG.open("a") as f:
        f.write(json.dumps(entry, ensure_ascii=False) + "\n")
    return entry


def band_log(limit: int = 20) -> list[dict]:
    if not BAND_LOG.exists():
        return []
    lines = BAND_LOG.read_text().strip().splitlines()
    out = []
    for line in lines[-limit:]:
        try:
            out.append(json.loads(line))
        except Exception:
            pass
    return out
