"""Diagnostic reasoning engine.

Pipeline: resolve asset -> recall evidence -> grade evidence -> differential
hypotheses (Beta-calibrated priors) -> expected-information-gain question ->
grounded cited answer or honest abstention -> outcome learning.
"""
from __future__ import annotations

import math
import re
from datetime import datetime
from typing import Optional

from .llm import get_llm
from .memory import ASSETS, FAILURE_CLASSES, MemoryService, beta_prior, update_ledger
from .schemas import Diagnosis, Evidence, Hypothesis

CONFIRMED = {"confirmed_fix", "verified_fact"}
FAILED = {"failed_fix"}

STOPWORDS = {
    "the", "and", "for", "with", "that", "this", "from", "have", "has", "was", "were", "are", "is",
    "it", "its", "into", "after", "before", "when", "then", "than", "but", "not", "you", "your",
    "can", "will", "should", "would", "could", "about", "there", "their", "them", "they", "been",
    "being", "also", "only", "just", "more", "most", "some", "any", "all", "one", "two", "first",
    "again", "same", "still", "ever", "each", "other", "such", "very", "over", "under", "here",
    "what", "which", "who", "how", "why", "where", "did", "does", "doing", "done", "had", "may",
    "might", "must", "need", "needed", "using", "used", "use",
}

SYSTEM_PROMPT = (
    "You are Veteran, a senior maintenance technician assistant. Answer ONLY from the MEMORY EVIDENCE "
    "provided. Never use outside knowledge. Never invent numbers, part numbers, measurements or procedures. "
    "Always include every safety warning and every 'do not' rule from the evidence. Attribute facts to the "
    "technician and date in parentheses, e.g. (Suresh, 2026-11-14). Write 2-4 plain sentences for a "
    "technician on the floor. No markdown, no headings, no bullet lists."
)


def _norm_words(text: str) -> str:
    s = (text or "").lower().replace("-", " ").replace("/", " ")
    s = re.sub(r"(?<!\d)\.(?!\d)", " ", s)
    s = re.sub(r"[^a-z0-9.]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def _grounding_check(candidate: str, draft: str, latest_summary: str) -> bool:
    """Accept a cloud answer only if it preserves facts, measurements and safety rules."""
    if not candidate or len(candidate) < 45 or len(candidate) > 1300:
        return False
    c = _norm_words(candidate)
    d = _norm_words(draft)
    if any(bad in c for bad in ("i cannot", "as an ai", "i m sorry", "sorry")):
        return False
    # decimal measurements must exist in the evidence (no invented numbers; dates ignored)
    draft_nums = set(re.findall(r"\d+\.\d+", (draft + " " + latest_summary).lower()))
    cand_nums = set(re.findall(r"\d+\.\d+", candidate.lower()))
    if not cand_nums.issubset(draft_nums):
        return False
    # content-token coverage of the latest confirmed memory
    req = {
        t
        for t in _norm_words(latest_summary).split()
        if len(t) >= 4 and t not in STOPWORDS and not t.replace(".", "").isdigit()
    }
    if req:
        covered = len(req & set(c.split())) / len(req)
        if covered < 0.6:
            return False
    # safety / do-not rules must survive
    if "lockout" in d or "tagout" in d:
        if "lockout" not in c and "lock out" not in c:
            return False
        if "tagout" not in c and "tag out" not in c:
            return False
    if "do not reset" in d or ("reset" in d and ("do not" in d or "never" in d)):
        if "not reset" not in c and "do not reset" not in c and "never reset" not in c:
            return False
    if "fault log" in d and "fault log" not in c:
        return False
    return True


def _cloud_answer(asset_id: str, cls: str, query: str, draft: str, memory: MemoryService) -> tuple[str, bool, str]:
    """Ask the cloud LLM to phrase the grounded answer; fall back to the draft if it drifts."""
    llm = get_llm()
    if not llm.available:
        return draft, False, "cloud disabled"
    docs = _confirmed_docs(asset_id, cls, memory)
    if not docs:
        return draft, False, "no evidence"
    lines = []
    for d in docs[:4]:
        lines.append(f"- {d.get('technician', 'Technician')} ({str(d.get('date', ''))[:10]}): {d.get('summary', '')}")
    user = (
        f"Question: {query}\n\nMEMORY EVIDENCE:\n" + "\n".join(lines) +
        f"\n\nGrounded draft (preserve all facts, measurements and safety rules):\n{draft}\n\n"
        "Write the final answer for the technician."
    )
    cand = llm.chat(SYSTEM_PROMPT, user, max_tokens=340, temperature=0.1)
    if cand and _grounding_check(cand, draft, docs[0].get("summary", "")):
        # strip any accidental markdown markers
        clean = re.sub(r"[*_`#]+", "", cand).strip()
        return clean, True, f"cloud · {llm.label}"
    return draft, False, f"cloud rejected by grounding check · {llm.label}"


def resolve_asset(query: str, asset_id: Optional[str] = None) -> str:
    if asset_id and asset_id in ASSETS:
        return asset_id
    q = (query or "").lower()
    aliases = {
        "fl-3": ["fl-3", "fl3", "fl 3", "filling machine", "filler", "bottling"],
        "im-4": ["im-4", "im4", "im 4", "molding machine", "moulding machine", "molder", "moulder", "injection"],
        "ac-2": ["ac-2", "ac2", "ac 2", "air compressor", "compressor"],
    }
    for aid, keys in aliases.items():
        if any(k in q for k in keys):
            return aid
    return "fl-3"


def _confirmed_docs(asset_id: str, cls: str, memory: MemoryService) -> list[dict]:
    docs = [d for d in memory.docs_for(asset_id) if d.get("failure_class") == cls and d.get("outcome") in CONFIRMED]
    docs.sort(key=lambda d: d.get("date", ""), reverse=True)
    return docs


def _keyword_hits(query: str, cls: str) -> int:
    qn = (query or "").lower().replace("-", " ")
    meta = FAILURE_CLASSES.get(cls, {})
    hits = 0
    for kw in meta.get("keywords", []):
        kn = kw.lower().replace("-", " ")
        if kn and kn in qn:
            hits += 1
    return hits


def _class_ranking(query: str, asset_id: str, evidence: list[Evidence], memory: MemoryService) -> list[tuple[str, float, dict]]:
    """Return [(class, posterior, info)] sorted by posterior desc."""
    classes = list(dict.fromkeys(list(ASSETS[asset_id]["critical_classes"]) + list(FAILURE_CLASSES)))
    raw: dict[str, float] = {}
    info: dict[str, dict] = {}
    for cls in classes:
        kw = _keyword_hits(query, cls)
        ev_hits = sum(1 for e in evidence if e.failure_class == cls)
        conf = _confirmed_docs(asset_id, cls, memory)
        prior, alpha, beta = beta_prior(asset_id, cls)
        # Conservative rule: an evidence-less class tied on keywords with a
        # known class means the symptom could be something we have never seen
        # -> let it win (leads to an honest abstention instead of a guess).
        raw_score = 2.5 * kw + 0.9 * min(ev_hits, 3) + 0.7 * prior * min(len(conf), 3) + 0.25 * min(len(conf), 3)
        raw[cls] = raw_score
        info[cls] = {
            "kw": kw,
            "ev_hits": ev_hits,
            "confirmed": len(conf),
            "prior": prior,
            "alpha": alpha,
            "beta": beta,
        }
    # tie-break toward no-evidence unknown class when keyword hits tie
    best_kw = max((info[c]["kw"] for c in classes), default=0)
    if best_kw > 0:
        unknown = [c for c in classes if info[c]["kw"] == best_kw and info[c]["confirmed"] == 0]
        if unknown:
            raw[unknown[0]] += 0.05

    # softmax posterior
    mx = max(raw.values()) if raw else 0.0
    exps = {c: math.exp(max(-20.0, min(20.0, raw[c] - mx))) for c in classes}
    total = sum(exps.values()) or 1.0
    ranked = sorted(((c, exps[c] / total, info[c]) for c in classes), key=lambda x: -x[1])
    return ranked


def _tax_question(asset_id: str, cls: str) -> str:
    return FAILURE_CLASSES.get(cls, {}).get(
        "question", f"What do you usually check first when {cls.replace('_', ' ')} is suspected?"
    )


def _compose_answer(asset_id: str, cls: str, query: str, memory: MemoryService) -> Optional[str]:
    docs = _confirmed_docs(asset_id, cls, memory)
    if not docs:
        return None
    parts: list[str] = []
    seen: list[str] = []

    def add(text: str) -> None:
        key = text.lower()[:60]
        if key not in seen and key not in " ".join(seen):
            seen.append(key)
            parts.append(text.strip())

    # canonical latest confirmed belief
    add(docs[0]["summary"])
    # supporting confirmed evidence (deduped, up to 2 more)
    for d in docs[1:]:
        if len(parts) >= 3:
            break
        add(d["summary"])

    # hard rules that must always surface when supported by memory
    all_text = " ".join(d.get("summary", "").lower() for d in docs)
    if "lockout" in all_text or "lockout" in query.lower() or "safety" in query.lower() or "guard" in query.lower():
        safety_doc = next((d for d in docs if "lockout" in d.get("summary", "").lower()), None)
        if safety_doc and not any("lockout" in p.lower() for p in parts):
            parts.insert(0, safety_doc["summary"])
    if ("reset" in query.lower() or "plc" in query.lower()) and "do not reset" in all_text:
        rule = next((d["summary"] for d in docs if "do not reset" in d.get("summary", "").lower()), None)
        if rule and not any("do not reset" in p.lower() for p in parts):
            parts.append(rule)

    # multi-hop "who / how many times"
    if any(w in query.lower() for w in ("who ", "how many", "which technician", "who fixed")):
        techs = sorted({d.get("technician", "") for d in docs if d.get("technician")})
        dates = ", ".join((d.get("date", "")[:10]) for d in docs[:4])
        parts.insert(
            0,
            f"{' & '.join(techs)} fixed this {len(docs)} times ({dates}).",
        )

    answer = " ".join(parts).strip()
    if not answer.endswith((".", "!", "?")):
        answer += "."
    return answer


def diagnose(query: str, memory: MemoryService, asset_id: Optional[str] = None) -> Diagnosis:
    trace: list[str] = []
    aid = resolve_asset(query, asset_id)
    asset = ASSETS[aid]
    llm_backend = get_llm().label if get_llm().available else "local rules"
    trace.append(f"1. Resolved asset: {asset['short_name']} ({aid})")

    evidence, backend = memory.recall(aid, query, limit=8)
    trace.append(f"2. Recalled {len(evidence)} memories from {backend}")

    # evidence grading: keep all but annotate
    for e in evidence:
        if e.outcome in CONFIRMED:
            e.score = round(e.score + 0.1 * min(e.proof_count, 3), 4)
    evidence.sort(key=lambda e: e.score, reverse=True)

    ranked = _class_ranking(query, aid, evidence, memory)
    top_cls, top_post, top_info = ranked[0]

    # abstain when the leading hypothesis has no confirmed memory for this asset
    abstained = top_info["confirmed"] == 0
    # second guard: a class with the strongest keyword match has NO confirmed
    # memory on this asset -> the symptom may be something never recorded here.
    # Be conservative and abstain (semantic recall noise must not override this).
    kw_max = max((i["kw"] for _, _, i in ranked), default=0)
    if not abstained and kw_max > 0:
        unknown = next(
            (
                (c, p, i)
                for c, p, i in ranked
                if i["kw"] == kw_max and i["confirmed"] == 0
            ),
            None,
        )
        if unknown:
            abstained = True
            top_cls, top_post, top_info = unknown

    hypotheses: list[Hypothesis] = []
    for cls, post, info in ranked[:4]:
        if info["kw"] == 0 and info["confirmed"] == 0 and post < 0.05:
            continue
        label = FAILURE_CLASSES.get(cls, {}).get("short", cls)
        hypotheses.append(
            Hypothesis(
                failure_class=cls,
                label=label,
                probability=round(post, 3),
                prior=round(info["prior"], 3),
                rationale=(
                    f"keyword match ×{info['kw']}, {info['confirmed']} confirmed memory item(s), "
                    f"evidence hits {info['ev_hits']}, Beta prior {info['prior']:.2f}"
                ),
            )
        )
    if not hypotheses:
        hypotheses = [Hypothesis(failure_class=top_cls, label=top_cls, probability=round(top_post, 3), prior=round(top_info["prior"], 3))]
    trace.append(f"3. Evidence graded: sufficiency={'LOW (abstain)' if abstained else 'OK'}")
    trace.append(
        "4. Differential hypotheses: "
        + ", ".join(f"{h.label} {int(round(h.probability * 100))}%" for h in hypotheses[:3])
    )

    next_question = None
    question_reason = None
    if abstained:
        answer = (
            f"I don't know — this isn't in {asset['short_name']}'s memory yet, and I won't guess. "
            f"I've logged it as an Open Question for {asset.get('retiring_expert', 'the expert')}."
        )
        confidence = round(min(0.25, top_post), 3)
        trace.append("5. Abstained: insufficient confirmed evidence for the leading hypothesis")
    else:
        ans = _compose_answer(aid, top_cls, query, memory)
        if not ans:
            abstained = True
            answer = f"I don't know — no confirmed fix is recorded for this on {asset['short_name']} yet."
            confidence = 0.2
        else:
            top_proof = top_info["confirmed"]
            confidence = round(min(0.98, 0.55 + 0.12 * min(top_proof, 3) + 0.2 * top_post), 3)
            answer, cloud_ok, cloud_note = _cloud_answer(aid, top_cls, query, ans, memory)
            llm_backend = cloud_note if get_llm().available else "local rules"
            trace.append(f"5. Grounded answer built from {top_proof} confirmed memory item(s) for {top_cls}")
            if cloud_ok:
                trace.append(f"6. Cloud model phrased the answer ({cloud_note}); grounding check passed")
            elif get_llm().available:
                trace.append(f"6. {cloud_note}; used the grounded draft")

    # ask the single most informative follow-up if still uncertain but answerable
    second_post = ranked[1][1] if len(ranked) > 1 else 0.0
    second_info = ranked[1][2] if len(ranked) > 1 else {"confirmed": 0, "kw": 0}
    if not abstained and (confidence < 0.8 or (second_post > 0.15 and second_info["kw"] > 0)):
        second_cls = ranked[1][0]
        if second_post > 0.12 and second_info["kw"] > 0 and second_cls != top_cls:
            # pick question for the rival hypothesis to separate the two
            next_question = _tax_question(aid, second_cls)
            question_reason = (
                f"To separate {FAILURE_CLASSES.get(top_cls, {}).get('short', top_cls)} "
                f"({int(round(top_post * 100))}%) from {FAILURE_CLASSES.get(second_cls, {}).get('short', second_cls)} "
                f"({int(round(second_post * 100))}%) — highest expected information gain."
            )
        else:
            next_question = _tax_question(aid, top_cls)
            question_reason = "Confirming the leading hypothesis with one question."
        trace.append(f"6. Next best question selected (EIG-style)")

    if abstained:
        # collapse hypotheses to the unknown leading class
        hypotheses = [
            Hypothesis(
                failure_class=top_cls,
                label=FAILURE_CLASSES.get(top_cls, {}).get("short", top_cls),
                probability=round(top_post, 3),
                prior=round(top_info["prior"], 3),
                rationale="No confirmed memory for this asset — treated as unknown",
            )
        ]

    return Diagnosis(
        asset_id=aid,
        query=query,
        answer=answer,
        evidence=evidence[:6],
        hypotheses=hypotheses,
        next_question=next_question,
        question_reason=question_reason,
        confidence=confidence,
        abstained=abstained,
        trace=trace,
        memory_backend=backend,
        llm_backend=llm_backend,
    )


def record_outcome(
    asset_id: str,
    failure_class: str,
    confirmed: bool,
    query: str,
    answer: str,
    memory: MemoryService,
    technician: str = "Arjun",
) -> dict:
    """Store feedback as an experience fact; update observation proof + ledger."""
    now = datetime.now().astimezone().isoformat(timespec="seconds")
    outcome = "confirmed_fix" if confirmed else "failed_fix"
    machine = ASSETS.get(asset_id, {}).get("short_name", asset_id)
    summary = (
        f"{technician} confirmed the fix worked for {FAILURE_CLASSES.get(failure_class, {}).get('short', failure_class)} "
        f"on {machine}. Problem: {query[:140]}"
        if confirmed
        else f"{technician} tried the suggestion for {FAILURE_CLASSES.get(failure_class, {}).get('short', failure_class)} "
        f"on {machine} and it FAILED — do not repeat. Problem: {query[:140]}"
    )
    doc = {
        "doc_id": f"asset:{asset_id}:feedback:{now[:10]}:{abs(hash(query + now)) % 100000}",
        "asset_id": asset_id,
        "technician": technician,
        "date": now,
        "context": "outcome_feedback",
        "symptom": "feedback",
        "symptom_label": "Outcome feedback",
        "failure_class": failure_class,
        "outcome": outcome,
        "severity": "downtime",
        "summary": summary,
        "tags": [f"failure_class:{failure_class}", f"outcome:{outcome}", "source:feedback"],
        "content": f"{technician} ({now}): {summary}",
    }
    backend = memory.retain(asset_id, doc)
    entry = update_ledger(asset_id, failure_class, confirmed)
    obs = next((o for o in memory.observations(asset_id) if o["failure_class"] == failure_class), None)
    return {
        "ok": True,
        "backend": backend,
        "outcome": outcome,
        "proof_count": obs["proof_count"] if obs else 0,
        "ledger": entry,
    }
