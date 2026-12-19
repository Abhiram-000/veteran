"""Veteran API — FastAPI service layer over memory, reasoning, risk, interview."""
from __future__ import annotations

import time
import uuid
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import eval as eval_mod
from .config import ROOT, get_settings
from .interview import band_log, band_post, submit_expert_answer
from .memory import ASSETS, FAILURE_CLASSES, MemoryService
from .reasoning import diagnose, record_outcome
from .risk import gap_questions, risk_report

APP_VERSION = "0.1.0"
app = FastAPI(title="Veteran API", version=APP_VERSION, docs_url="/api/docs", openapi_url="/api/openapi.json")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

_state: dict | None = None


def memory() -> MemoryService:
    global _state
    if _state is None:
        _state = {"memory": MemoryService()}
    return _state["memory"]


@app.middleware("http")
async def request_context(request: Request, call_next):
    rid = uuid.uuid4().hex[:10]
    start = time.time()
    response = await call_next(request)
    response.headers["X-Request-ID"] = rid
    response.headers["X-Response-Time-ms"] = str(int((time.time() - start) * 1000))
    return response


# ---------------------------------------------------------------- models ---- #
class DiagnoseRequest(BaseModel):
    query: str = Field(min_length=2, max_length=2000)
    asset_id: Optional[str] = None


class OutcomeRequest(BaseModel):
    asset_id: str
    failure_class: str
    confirmed: bool
    query: str
    answer: str
    technician: str = "Arjun"


class InterviewRequest(BaseModel):
    asset_id: str
    failure_class: str
    answer: str = Field(min_length=2, max_length=4000)
    expert: str = "Suresh"


class BandMessage(BaseModel):
    text: str = Field(min_length=1, max_length=2000)


# ---------------------------------------------------------------- routes ---- #
@app.get("/api/health")
def health():
    m = memory()
    s = get_settings()
    return {
        "ok": True,
        "version": APP_VERSION,
        "status": m.status(),
        "band_room_configured": bool(s.band_chat_id),
        "assets": list(ASSETS.keys()),
    }


@app.get("/api/industry-packs")
def industry_packs():
    import json as _json

    packs = _json.loads((ROOT / "data" / "industry_packs.json").read_text())
    return {"packs": packs, "current": "packaging"}


@app.get("/api/assets")
def assets():
    m = memory()
    out = []
    for aid, a in ASSETS.items():
        rep = risk_report(aid, m)
        out.append({**a, "risk": rep.model_dump()})
    return {"assets": out}


@app.get("/api/assets/{asset_id}/memory")
def asset_memory(asset_id: str):
    if asset_id not in ASSETS:
        raise HTTPException(404, "unknown asset")
    m = memory()
    obs = m.observations(asset_id)
    docs = sorted(m.docs_for(asset_id), key=lambda d: d.get("date", ""), reverse=True)
    return {
        "asset": ASSETS[asset_id],
        "observations": obs,
        "documents": [
            {
                "doc_id": d["doc_id"],
                "date": d.get("date"),
                "technician": d.get("technician"),
                "context": d.get("context"),
                "failure_class": d.get("failure_class"),
                "outcome": d.get("outcome"),
                "summary": d.get("summary"),
                "tags": d.get("tags", []),
            }
            for d in docs
        ],
        "risk": risk_report(asset_id, m).model_dump(),
    }


@app.post("/api/diagnose")
def api_diagnose(req: DiagnoseRequest):
    m = memory()
    d = diagnose(req.query, m, asset_id=req.asset_id)
    return d.model_dump()


@app.post("/api/outcome")
def api_outcome(req: OutcomeRequest):
    if req.asset_id not in ASSETS:
        raise HTTPException(404, "unknown asset")
    if req.failure_class not in FAILURE_CLASSES:
        raise HTTPException(400, "unknown failure_class")
    m = memory()
    res = record_outcome(
        req.asset_id, req.failure_class, req.confirmed, req.query, req.answer, m, technician=req.technician
    )
    res["risk"] = risk_report(req.asset_id, m).model_dump()
    res["observation"] = next((o for o in m.observations(req.asset_id) if o["failure_class"] == req.failure_class), None)
    return res


@app.get("/api/risk/{asset_id}")
def api_risk(asset_id: str):
    if asset_id not in ASSETS:
        raise HTTPException(404, "unknown asset")
    m = memory()
    return {
        "asset": ASSETS[asset_id],
        "risk": risk_report(asset_id, m).model_dump(),
        "gaps": [g.model_dump() for g in gap_questions(asset_id, m)],
    }


@app.get("/api/interview/questions/{asset_id}")
def api_interview_questions(asset_id: str):
    if asset_id not in ASSETS:
        raise HTTPException(404, "unknown asset")
    return {"asset_id": asset_id, "questions": [g.model_dump() for g in gap_questions(asset_id, memory())]}


@app.post("/api/interview/answer")
def api_interview_answer(req: InterviewRequest):
    if req.asset_id not in ASSETS:
        raise HTTPException(404, "unknown asset")
    if req.failure_class not in FAILURE_CLASSES:
        raise HTTPException(400, "unknown failure_class")
    m = memory()
    res = submit_expert_answer(req.asset_id, req.failure_class, req.answer, m, expert=req.expert)
    res["gaps"] = [g.model_dump() for g in gap_questions(req.asset_id, m)]
    return res


@app.post("/api/band/message")
def api_band_message(req: BandMessage):
    return band_post(req.text)


@app.get("/api/band/log")
def api_band_log():
    return {"messages": band_log()}


@app.get("/api/eval")
def api_eval(run: bool = False):
    if run:
        return eval_mod.run_eval(memory())
    import json

    for p in (ROOT / "results" / "eval.json", ROOT / "data" / "eval_seed.json"):
        if p.exists():
            return json.loads(p.read_text())
    return eval_mod.run_eval(memory())


# ---------------------------------------------------------------- static ---- #
DIST = ROOT / "frontend" / "dist"
if (DIST / "assets").exists():
    app.mount("/assets", StaticFiles(directory=str(DIST / "assets")), name="assets")


@app.get("/{full_path:path}")
def spa(full_path: str):
    if full_path.startswith("api"):
        raise HTTPException(404, "not found")
    candidate = (DIST / full_path).resolve()
    if full_path and candidate.is_file() and str(candidate).startswith(str(DIST.resolve())):
        return FileResponse(candidate)
    index = DIST / "index.html"
    if index.exists():
        return FileResponse(index)
    return JSONResponse({"service": "Veteran API", "docs": "/api/docs", "health": "/api/health"})
