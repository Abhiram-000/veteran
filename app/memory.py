"""Memory layer: Hindsight Cloud (live) + local read-model mirror (always available).

Live Hindsight is the source of truth for memories; the local mirror of the
seed corpus + runtime facts powers deterministic risk analytics, citations and
the offline fallback when the cloud is unreachable.
"""
from __future__ import annotations

import hashlib
import json
import re
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .config import DATA_DIR, STATE_DIR, get_settings
from .schemas import Evidence

TAX = json.loads((DATA_DIR / "taxonomy.json").read_text())
ASSETS = {a["id"]: a for a in json.loads((DATA_DIR / "assets.json").read_text())}
FAILURE_CLASSES = TAX["failure_classes"]

LOCAL_PATH = STATE_DIR / "local_memories.json"
LEDGER_PATH = STATE_DIR / "ledger.json"
BAND_LOG = STATE_DIR / "band_log.jsonl"


def _now_iso() -> str:
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


def _tokens(text: str) -> set[str]:
    return {t for t in re.findall(r"[a-z0-9][a-z0-9\-/]+", (text or "").lower()) if len(t) > 2}


def _load_json(path: Path, default: Any) -> Any:
    try:
        return json.loads(path.read_text())
    except Exception:
        return default


def _save_json(path: Path, data: Any) -> None:
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2))


def bank_id(asset_id: str) -> str:
    return f"asset-{asset_id}"


# --------------------------------------------------------------------------- #
# Local mirror
# --------------------------------------------------------------------------- #
class LocalMemory:
    """JSON-backed mirror of the memory corpus + runtime facts."""

    def __init__(self) -> None:
        seed = json.loads((DATA_DIR / "seed_conversations.json").read_text())
        data = _load_json(LOCAL_PATH, {"docs": []})
        self.docs: list[dict] = list(data.get("docs", []))
        known = {d["doc_id"] for d in self.docs}
        changed = False
        for d in seed:
            if d["doc_id"] not in known:
                self.docs.append(d)
                changed = True
        if changed:
            self._save()

    def _save(self) -> None:
        _save_json(LOCAL_PATH, {"docs": self.docs})

    def add_doc(self, doc: dict) -> dict:
        existing = {d["doc_id"] for d in self.docs}
        if doc["doc_id"] not in existing:
            self.docs.append(doc)
            self._save()
        return doc

    # ------------------------------------------------------------------ #
    def docs_for(self, asset_id: str) -> list[dict]:
        return [d for d in self.docs if d.get("asset_id") == asset_id]

    def recall(self, asset_id: str, query: str, limit: int = 8) -> list[Evidence]:
        """Keyword + taxonomy-aware retrieval over the local corpus."""
        q_tokens = _tokens(query)
        q_low = (query or "").lower()
        tax_hits = {
            cls
            for cls, meta in FAILURE_CLASSES.items()
            if any(k.lower() in q_low for k in meta.get("keywords", []))
        }
        scored: list[tuple[float, dict]] = []
        for d in self.docs_for(asset_id):
            text = " ".join(
                str(d.get(k, "")) for k in ("summary", "content", "symptom_label", "failure_class")
            )
            tokens = _tokens(text)
            overlap = len(q_tokens & tokens)
            score = overlap / (1 + len(q_tokens)) if q_tokens else 0.0
            if d.get("failure_class") in tax_hits:
                score += 0.45
            if d.get("outcome") in {"confirmed_fix", "verified_fact"}:
                score += 0.08
            if d.get("outcome") == "partial_fix" and "old advice" in text.lower():
                score -= 0.05
            if d.get("failure_class") == "sensor_drift" and any(
                w in q_low for w in ("reset", "plc", "safety", "lockout", "guard", "fault log")
            ):
                score += 0.25
            if score > 0.05:
                scored.append((score, d))
        scored.sort(key=lambda x: (x[0], x[1].get("date", "")), reverse=True)
        out: list[Evidence] = []
        for score, d in scored[:limit]:
            out.append(
                Evidence(
                    id=d.get("doc_id", ""),
                    text=d.get("summary", d.get("content", "")),
                    kind="experience" if d.get("context") == "repair_session" else "world",
                    technician=d.get("technician"),
                    date=(d.get("date") or "")[:10],
                    proof_count=1,
                    tags=d.get("tags", []),
                    failure_class=d.get("failure_class"),
                    outcome=d.get("outcome"),
                    severity=d.get("severity"),
                    symptom=d.get("symptom"),
                    score=round(float(score), 4),
                    source="local",
                )
            )
        return out

    # ------------------------------------------------------------------ #
    def observations(self, asset_id: str) -> list[dict]:
        """Deterministic consolidation: one belief per (asset, failure_class)."""
        grouped: dict[str, list[dict]] = {}
        for d in self.docs_for(asset_id):
            grouped.setdefault(d.get("failure_class", "unknown"), []).append(d)
        obs: list[dict] = []
        for cls, docs in grouped.items():
            # Safety rules (verified_fact, non-interview) are quotes, not fix confirmations.
            confirmed = [
                d
                for d in docs
                if d.get("outcome") == "confirmed_fix"
                or (d.get("outcome") == "verified_fact" and d.get("context") == "exit_interview")
            ]
            if not confirmed:
                continue
            confirmed.sort(key=lambda d: d.get("date", ""))
            latest = confirmed[-1]
            superseded = [
                d
                for d in docs
                if d.get("outcome") in {"partial_fix"} or "OLD ADVICE" in str(d.get("summary", ""))
            ]
            techs = sorted({d.get("technician") for d in confirmed if d.get("technician")})
            meta = FAILURE_CLASSES.get(cls, {})
            obs.append(
                {
                    "failure_class": cls,
                    "label": meta.get("label", cls),
                    "short": meta.get("short", cls),
                    "belief": latest.get("summary", ""),
                    "proof_count": len(confirmed),
                    "technicians": techs,
                    "first_seen": confirmed[0].get("date", "")[:10],
                    "last_confirmed": latest.get("date", "")[:10],
                    "evidence_ids": [d["doc_id"] for d in confirmed],
                    "quotes": [
                        {"date": d.get("date", "")[:10], "technician": d.get("technician"), "text": d.get("summary", "")}
                        for d in confirmed[-3:]
                    ],
                    "superseded": [
                        {"date": d.get("date", "")[:10], "technician": d.get("technician"), "text": d.get("summary", "")}
                        for d in superseded
                    ],
                }
            )
        obs.sort(key=lambda o: (-o["proof_count"], o["failure_class"]))
        return obs


# --------------------------------------------------------------------------- #
# Live Hindsight Cloud
# --------------------------------------------------------------------------- #
class HindsightMemory:
    """Thin defensive wrapper over hindsight-client (all calls fall back cleanly)."""

    def __init__(self) -> None:
        s = get_settings()
        self.base_url = s.hindsight_base_url
        self.api_key = s.hindsight_api_key
        self.timeout = 25.0
        # the SDK binds an asyncio loop per client; FastAPI sync routes run in a
        # threadpool, so each thread gets its own client.
        import threading

        self._local = threading.local()

    def _get(self):
        client = getattr(self._local, "client", None)
        if client is None:
            from hindsight_client import Hindsight

            client = Hindsight(base_url=self.base_url, api_key=self.api_key, timeout=self.timeout)
            self._local.client = client
        return client

    def ping(self) -> bool:
        try:
            self._get().get_version()
            return True
        except Exception:
            return False

    def ensure_bank(self, asset_id: str) -> None:
        aid = ASSETS.get(asset_id, {})
        try:
            self._get().create_bank(
                bank_id(asset_id),
                name=f"Veteran memory — {aid.get('name', asset_id)}",
                retain_mission=(
                    "Extract machine maintenance knowledge: symptom, machine state, measurements, "
                    "diagnostic steps tried, root cause, fix action, parts, safety rules, technician, date, outcome."
                ),
                retain_extraction_mode="concise",
                observations_mission=(
                    "Synthesize durable machine beliefs: recurring failure patterns, confirmed fixes with proof "
                    "counts, conditions where a fix works, and things NOT to do. Merge repeated fixes; when advice "
                    "conflicts keep the newest confirmed outcome as current and preserve the old one as superseded."
                ),
                reflect_mission=(
                    f"You are the 31-year veteran master of {aid.get('name', asset_id)}. Answer like a senior "
                    "technician: cite technician + date for every claim, never invent part numbers, state safety "
                    "steps first, and ask for a measurement when evidence is ambiguous."
                ),
                disposition_skepticism=4,
                disposition_literalism=4,
                disposition_empathy=2,
            )
        except Exception:
            pass

    def retain_doc(self, asset_id: str, doc: dict) -> bool:
        try:
            self.ensure_bank(asset_id)
            self._get().retain(
                bank_id=bank_id(asset_id),
                content=doc["content"],
                context=doc.get("context", "repair_session"),
                document_id=doc["doc_id"],
                timestamp=doc.get("date"),
                tags=doc.get("tags", []),
                metadata={
                    "asset": ASSETS.get(asset_id, {}).get("short_name", asset_id),
                    "technician": doc.get("technician", ""),
                    "failure_class": doc.get("failure_class", ""),
                    "outcome": doc.get("outcome", ""),
                },
            )
            return True
        except Exception:
            return False

    def recall(self, asset_id: str, query: str, limit: int = 8) -> list[Evidence]:
        try:
            res = self._get().recall(bank_id=bank_id(asset_id), query=query, budget="mid")
            items = getattr(res, "results", None) or []
            out: list[Evidence] = []
            for r in items[:limit]:
                text = getattr(r, "text", str(r))
                kind = getattr(r, "type", "world") or "world"
                meta = getattr(r, "metadata", None) or {}
                tags = getattr(r, "tags", None) or []
                cls = meta.get("failure_class") if isinstance(meta, dict) else None
                if not cls:
                    for t in tags:
                        if isinstance(t, str) and t.startswith("failure_class:"):
                            cls = t.split(":", 1)[1]
                tech = meta.get("technician") if isinstance(meta, dict) else None
                out.append(
                    Evidence(
                        id=str(getattr(r, "id", "")),
                        text=text,
                        kind=kind if kind in {"observation", "world", "experience"} else "world",
                        technician=tech,
                        date=str(getattr(r, "occurred_start", "") or getattr(r, "mentioned_at", ""))[:10] or None,
                        proof_count=1,
                        tags=[t for t in tags if isinstance(t, str)],
                        failure_class=cls,
                        outcome=(meta.get("outcome") if isinstance(meta, dict) else None),
                        source="hindsight",
                    )
                )
            return out
        except Exception:
            return []

    def reflect(self, asset_id: str, query: str) -> tuple[str, list[Evidence]]:
        try:
            res = self._get().reflect(bank_id=bank_id(asset_id), query=query, budget="low")
            text = ""
            for attr in ("answer", "text", "response"):
                v = getattr(res, attr, None)
                if isinstance(v, str) and v.strip():
                    text = v.strip()
                    break
            if not text:
                text = str(res)
            return text, []
        except Exception:
            return "", []


# --------------------------------------------------------------------------- #
# Facade
# --------------------------------------------------------------------------- #
class MemoryService:
    def __init__(self) -> None:
        self.settings = get_settings()
        self.local = LocalMemory()
        self.live = HindsightMemory() if self.settings.use_hindsight and self.settings.hindsight_api_key else None
        self._live_ok: bool | None = None

    # -- status --------------------------------------------------------- #
    def hindsight_live(self) -> bool:
        if not self.live:
            return False
        if self._live_ok is None:
            self._live_ok = self.live.ping()
        return self._live_ok

    def status(self) -> dict:
        from .llm import get_llm

        llm = get_llm().status()
        return {
            "hindsight": "LIVE" if self.hindsight_live() else "LOCAL MIRROR",
            "llm": "CLOUD" if llm["llm"] == "cloud" else "LOCAL RULES",
            "llm_label": llm["llm_label"],
            "llm_provider": llm["llm_provider"],
            "model": llm["model"],
        }

    # -- memory ops ----------------------------------------------------- #
    def recall(self, asset_id: str, query: str, limit: int = 8) -> tuple[list[Evidence], str]:
        if self.hindsight_live():
            ev = self.live.recall(asset_id, query, limit=limit)
            if ev:
                return ev, "hindsight"
        return self.local.recall(asset_id, query, limit=limit), "local"

    def reflect(self, asset_id: str, query: str) -> tuple[str, str]:
        if self.hindsight_live():
            text, _ = self.live.reflect(asset_id, query)
            if text:
                return text, "hindsight"
        return "", "local"

    def retain(self, asset_id: str, doc: dict) -> str:
        self.local.add_doc(doc)
        if self.hindsight_live() and self.live.retain_doc(asset_id, doc):
            return "hindsight"
        return "local"

    def observations(self, asset_id: str) -> list[dict]:
        return self.local.observations(asset_id)

    def docs_for(self, asset_id: str) -> list[dict]:
        return self.local.docs_for(asset_id)


# --------------------------------------------------------------------------- #
# Outcome ledger (Beta priors; rebuildable from memory)
# --------------------------------------------------------------------------- #
def load_ledger() -> dict:
    return _load_json(LEDGER_PATH, {})


def update_ledger(asset_id: str, failure_class: str, confirmed: bool) -> dict:
    led = load_ledger()
    key = f"{asset_id}:{failure_class}"
    entry = led.setdefault(key, {"confirmed": 0, "failed": 0})
    if confirmed:
        entry["confirmed"] += 1
    else:
        entry["failed"] += 1
    led[key] = entry
    _save_json(LEDGER_PATH, led)
    return entry


def beta_prior(asset_id: str, failure_class: str) -> tuple[float, float, float]:
    """Return (mean, alpha, beta) for a (asset, failure_class)."""
    led = load_ledger().get(f"{asset_id}:{failure_class}", {"confirmed": 0, "failed": 0})
    # seed confirmed counts from the mirror so priors are informative on first run
    seed_count = len(
        [
            d
            for d in LocalMemory().docs_for(asset_id)
            if d.get("failure_class") == failure_class and d.get("outcome") in {"confirmed_fix", "verified_fact"}
        ]
    )
    alpha = 1.0 + seed_count + led.get("confirmed", 0)
    beta = 1.0 + led.get("failed", 0)
    return alpha / (alpha + beta), alpha, beta
