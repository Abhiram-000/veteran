"""Knowledge Risk Radar: per-asset handover risk + open-question (gap) list."""
from __future__ import annotations

from datetime import datetime, timedelta

from .memory import ASSETS, FAILURE_CLASSES, MemoryService
from .schemas import GapQuestion, RiskReport

CONFIRMED = {"confirmed_fix", "verified_fact"}
STALE_DAYS = 270


def _parse_date(s: str):
    try:
        return datetime.fromisoformat((s or "").replace("Z", "+00:00"))
    except Exception:
        return None


def risk_report(asset_id: str, memory: MemoryService) -> RiskReport:
    asset = ASSETS[asset_id]
    critical: list[str] = list(asset["critical_classes"])
    docs = memory.docs_for(asset_id)
    confirmed = [d for d in docs if d.get("outcome") in CONFIRMED]
    tech_counts: dict[str, int] = {}
    for d in confirmed:
        t = d.get("technician") or "Unknown"
        tech_counts[t] = tech_counts.get(t, 0) + 1
    total_conf = sum(tech_counts.values()) or 0
    top_tech = max(tech_counts, key=tech_counts.get) if tech_counts else None
    single_share = (tech_counts[top_tech] / total_conf) if total_conf else 1.0

    missing: list[str] = []
    thin: list[str] = []
    covered = 0
    stale_units = 0
    now = datetime.now().astimezone()
    for cls in critical:
        cdocs = [d for d in confirmed if d.get("failure_class") == cls]
        if not cdocs:
            missing.append(cls)
            continue
        covered += 1
        if len(cdocs) < 2:
            thin.append(cls)
        latest = max((_parse_date(d.get("date", "")) for d in cdocs), default=None)
        if latest is None or (now - latest) > timedelta(days=STALE_DAYS):
            stale_units += 1

    n = max(1, len(critical))
    coverage = covered / n
    missing_share = len(missing) / n
    thin_share = len(thin) / n
    staleness = stale_units / n

    score = 100.0 * (
        0.55 * single_share + 0.25 * (1.0 - coverage) + 0.10 * staleness + 0.10 * missing_share
    )
    score = round(max(0.0, min(100.0, score)), 1)
    exposure = int(round(asset.get("downtime_cost_per_hour", 0) * score / 100.0))

    return RiskReport(
        asset_id=asset_id,
        score=score,
        missing_share=round(missing_share, 3),
        thin_share=round(thin_share, 3),
        single_tech_share=round(single_share, 3),
        missing_classes=missing,
        thin_classes=thin,
        top_technician=top_tech,
        docs_count=len(docs),
        observations_count=len(memory.observations(asset_id)),
        downtime_cost_per_hour=int(asset.get("downtime_cost_per_hour", 0)),
        exposure_per_hour=exposure,
    )


def gap_questions(asset_id: str, memory: MemoryService) -> list[GapQuestion]:
    rep = risk_report(asset_id, memory)
    out: list[GapQuestion] = []
    i = 0
    for cls in rep.missing_classes:
        meta = FAILURE_CLASSES.get(cls, {})
        i += 1
        out.append(
            GapQuestion(
                id=f"{asset_id}-gap-{i}",
                failure_class=cls,
                kind="missing",
                question=meta.get(
                    "question",
                    f"Nobody has recorded how you diagnose and fix {cls.replace('_', ' ')} on this machine. Walk me through it.",
                ),
                priority=1,
            )
        )
    for cls in rep.thin_classes:
        meta = FAILURE_CLASSES.get(cls, {})
        i += 1
        out.append(
            GapQuestion(
                id=f"{asset_id}-gap-{i}",
                failure_class=cls,
                kind="thin",
                question=f"Only one confirmed fix is recorded for {meta.get('short', cls)}. {meta.get('question', '')} What else should the next technician know?",
                priority=2,
            )
        )
    out.sort(key=lambda g: g.priority)
    return out
