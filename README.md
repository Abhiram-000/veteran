# Veteran — Your plant's memory never retires

> A memory-first maintenance copilot built on **Hindsight**. It captures a retiring technician's 31 years of diagnostic know-how from ordinary conversation, answers new technicians with cited fixes, quantifies the risk of losing that knowledge, and **proactively interviews the expert to fill the gaps before they walk out the door**.

Built for the **Hindsight** memory track ("AI Agents That Learn Using Hindsight").

---

## The problem

Small and mid-size factories depend on one or two veteran technicians. When they retire, decades of diagnostic knowledge leaves with them:

- **92%** of organizations do not consistently capture knowledge from retiring staff; **58%** of C-suite are very worried about it (APQC + eGain, *The Great Retirement*, Oct 2025, n=1,000).
- **42%** of institutional knowledge is unique to the individual who holds it (Panopto/YouGov, 2018).
- **~26%** of manufacturing workers are 55+; industrial machinery mechanics **27.7%**, stationary/boiler engineers **36.1%** (BLS CPS 2025).
- **80%** of mean-time-to-repair is diagnosis, not the fix; failed first visits cost ~**25%** of service spend (FieldLink 2026; Aquant 2026, 161 organizations).
- Unplanned downtime costs up to **$500K/hour** (ABB/Sapio 2025).
- Enterprise tools (Squint, Aquant, ServiceMax, Poka, Maximo) need video/AR/sensors/CMMS and enterprise budgets. **A 15-person shop with no CMMS is unserved.**

## What Veteran does

1. **Conversation-native capture** — Suresh simply talks. The agent retains it into Hindsight: symptom → machine state → measurement → diagnosis → fix → safety rule → technician → date → outcome.
2. **Cited diagnostic answers** — a new technician asks in plain language. The agent recalls the machine's memory, grades evidence, proposes calibrated differential hypotheses, and answers **with citations** (*"Suresh · 14 Nov 2026 · confirmed 3×"*).
3. **Honest abstention** — if the leading failure class has no confirmed memory, it says *"I don't know — I've logged it as an Open Question for Suresh"* instead of guessing.
4. **One best follow-up question** — when two hypotheses compete, it asks the single question that separates them (expected-information-gain style).
5. **Knowledge Risk Radar** — per machine: bus-factor dependency on the top technician, missing/thin failure modes, staleness, ₹/hour downtime exposure, one handover-risk score.
6. **Proactive Exit Interview** — gaps become targeted questions for the retiring expert (mirrored to a **Band AI** handover room). The expert's answer is retained → the observation appears → **risk score drops live**.
7. **Outcome learning** — *"That worked"* / *"It failed"* writes an experience fact, bumps the observation proof count, updates the Beta outcome ledger, and recomputes risk. Failed fixes are remembered and steered away from.

### The 60-second story

> Without memory: *"Filler jams at startup"* → a generic checklist.
> With Veteran: *"This is the star-wheel sensor gap — Suresh fixed it 3 times (Feb, Jun, Nov 2026). Check the gap first; do NOT reset the PLC, it wipes the fault log. ⚠ Lockout/tagout before opening the guard."*
> Risk Radar: *Filling Machine 71% single-source dependency, ₹31,950/hr exposure.*
> Exit Interview asks Suresh about an unrecorded failure mode → his answer is retained → risk drops **71% → 64%** live.
> *"That worked"* → proof count 3 → 4.

---

## Architecture

```mermaid
flowchart LR
    subgraph UI["React + Vite SPA"]
        A1[Ask the Veteran]
        A2[Machine Memory]
        A3[Risk Radar + Exit Interview]
        A4[Evaluation]
    end

    subgraph API["FastAPI (app/main.py)"]
        R1["/api/diagnose"]
        R2["/api/outcome"]
        R3["/api/risk, /api/interview/*"]
        R4["/api/assets/{id}/memory, /api/eval"]
    end

    subgraph CORE["Core services"]
        M[memory.py<br/>Hindsight client + local mirror]
        RS[reasoning.py<br/>evidence grading → hypotheses → EIG question → grounding → outcome]
        RK[risk.py<br/>bus-factor / coverage / staleness → risk + gaps]
        IV[interview.py<br/>retain expert answer + Band mirror]
    end

    subgraph EXT["External"]
        H[(Hindsight Cloud<br/>api.hindsight.ai)]
        L[(Local read model<br/>SQLite/JSON, rebuildable)]
        G[Groq optional]
        B[Band CLI<br/>handover room]
    end

    UI --> API --> CORE
    M --> H
    M --> L
    IV --> B
    RS --> G
```

### Hindsight memory design

- **One isolated memory bank per machine**: `asset-fl-3`, `asset-im-4`, `asset-ac-2`.
- Each bank is configured on seed with:
  - `retain_mission` — extract symptom, machine state, measurements, diagnostic steps, root cause, fix, parts, safety rules, technician, date, outcome.
  - `observations_mission` — consolidate recurring failure patterns and confirmed fixes with proof counts; keep the newest confirmed outcome as current and preserve superseded advice.
  - `reflect_mission` — answer as the 31-year master of that machine: cite technician + date, never invent part numbers, safety first.
  - `disposition` — skepticism 4, literalism 4, empathy 2.
- Every seed document is retained as `Name (timestamp): text` with deterministic `document_id`, `context` (`repair_session`, `exit_interview`, `outcome_feedback`), `tags` (`failure_class:*`, `outcome:*`, `severity:*`, `source:*`) and metadata (`technician`, `failure_class`, `outcome`) so re-seeding is idempotent.
- Live retrieval calls `recall()` (Hindsight's 4-way fused semantic + BM25 + graph + temporal search with reranking). Runtime facts are `retain()`ed back to the cloud.
- A local read model mirrors the corpus for deterministic citations, the risk read-model, offline fallback and the evaluation harness (CQRS-style: Hindsight is the source of truth, the mirror is rebuildable).

### Reasoning pipeline (`app/reasoning.py`)

1. **Resolve asset** (entity alias resolution).
2. **Recall evidence** from Hindsight (or local fallback) → grade by outcome, keyword overlap, proof count.
3. **Differential hypotheses** — 11-class failure taxonomy; per-class score from keyword hits + evidence hits + **Beta-Binomial outcome ledger** prior (`α = 1 + confirmed`, `β = 1 + failed`) + confirmed-memory count → softmax posterior.
4. **Conservative abstention** — if the leading class has zero confirmed memory, or an evidence-less class ties the max keyword score, abstain and file an Open Question.
5. **Expected-information-gain question** — if the top-2 hypotheses are close, ask the taxonomy question for the rival class; otherwise the confirm question.
6. **Grounded answer** — composed strictly from confirmed memories (canonical belief + supporting quotes + mandatory safety/do-not rules + multi-hop who/how-many). Every answer carries evidence cards with source (`hindsight` / `local`), technician and date.
7. **Outcome loop** — confirmed/failed feedback → `retain` experience fact → proof count + ledger + risk recompute.

### Knowledge Risk Radar (`app/risk.py`)

```
risk = 100 × (0.55·single_tech_share
            + 0.25·(1 − coverage)
            + 0.10·staleness
            + 0.10·missing_share)
exposure_per_hour = downtime_cost_per_hour × risk/100
```

Gaps are the failure classes with zero confirmations (`missing`) or only one (`thin`), each mapped to a targeted Exit Interview question.

---

## Screenshots

| Home — Ask the Veteran | Cited answer (service docket) |
|---|---|
| ![Home](docs/screenshots/01-home.png) | ![Ask the Veteran](docs/screenshots/02-answer.png) |

| Knowledge Risk Radar + Exit Interview | Machine Memory |
|---|---|
| ![Risk Radar](docs/screenshots/03-risk.png) | ![Machine Memory](docs/screenshots/04-memory.png) |

| Evaluation | Mobile |
|---|---|
| ![Evaluation](docs/screenshots/05-eval.png) | ![Mobile](docs/screenshots/06-mobile.png) |

### Design system

The UI follows the **service docket** concept: warm steel-paper canvas with a light blueprint grid, a dark machined-steel nameplate masthead, rules and stamps instead of rounded SaaS cards, IBM Plex Sans for UI and IBM Plex Mono only for machine data. Full tokens, components, motion and accessibility notes live in [`DESIGN_SYSTEM.md`](DESIGN_SYSTEM.md) (and the generated `design-system/veteran/MASTER.md`).

## Evaluation

`results/eval.json` — 20-question golden set over 3 machines: direct recall, multi-hop, temporal, and abstention (unseen fault) questions.

| Metric | Result |
|---|---|
| Total passed | **20 / 20 (100%)** |
| Answerable accuracy (must cite right class + grounded facts) | **16 / 16 (100%)** |
| Correct abstentions on unknown faults | **4 / 4 (100%)** |
| Citation coverage | **100%** |
| Mean confidence | **0.80** |

Per-question rows are in `results/eval.json` and visible in the **Evaluation** tab. Re-run with `pytest` or the UI's *Run evaluation* button.

> Honest note: this is a curated golden set for the demo corpus, not a public benchmark. The local answer composer is deterministic; in live mode Hindsight supplies the recalled memories and the backend is shown in the UI.

---

## Quickstart

### 1. Configure

```bash
cp .env.example .env
# HINDSIGHT_API_KEY=hsk_...        (Hindsight Cloud key; promo MEMHACK1218 gives $50)
# HINDSIGHT_BASE_URL=https://api.hindsight.ai
# GROQ_API_KEY=...                 (optional; the app runs deterministically without it)
```

### 2. Install

```bash
python3 -m venv .venv
uv pip install --python .venv/bin/python -r requirements.txt
```

### 3. Seed Hindsight Cloud (idempotent)

```bash
.venv/bin/python scripts/seed_hindsight.py
# → 19/19 documents retained across asset-fl-3, asset-im-4, asset-ac-2
```

### 4. Build the UI + run

```bash
cd frontend && bun install && bun run build && cd ..
.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000
# open http://127.0.0.1:8000
```

Frontend dev mode: `cd frontend && bun run dev` (proxies `/api` to port 8000).

Local-only demo (no keys, deterministic mirror): `MEMORY_BACKEND=local LLM_BACKEND=local .venv/bin/uvicorn app.main:app --port 8000`.

### Docker

```bash
docker build -t veteran .
docker run --rm -p 8000:8000 --env-file .env veteran
```

### Tests

```bash
.venv/bin/python -m pytest -q     # 8 passed
```

---

## API

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | Service + backend status (`hindsight`, `llm`) |
| GET | `/api/assets` | Assets with live risk report |
| GET | `/api/assets/{id}/memory` | Observations, quotes, superseded history, documents |
| POST | `/api/diagnose` | `{query, asset_id?}` → grounded answer, evidence, hypotheses, next question, trace |
| POST | `/api/outcome` | `{asset_id, failure_class, confirmed, query, answer}` → proof count + risk update |
| GET | `/api/risk/{id}` | Risk report + gap questions |
| GET | `/api/interview/questions/{id}` | Open gap questions |
| POST | `/api/interview/answer` | `{asset_id, failure_class, answer}` → retains expert answer, before/after risk |
| POST | `/api/band/message` | Mirror a brief/question to the Band handover room (logs locally if no room id) |
| GET | `/api/eval` | Golden-set evaluation results (`?run=true` to recompute) |

Interactive docs: `http://127.0.0.1:8000/api/docs`.

---

## Project layout

```
veteran/
├── app/
│   ├── config.py        settings from env/.env
│   ├── schemas.py       Pydantic boundary types (Evidence, Hypothesis, Diagnosis, RiskReport…)
│   ├── memory.py        Hindsight wrapper + local mirror + Beta outcome ledger
│   ├── reasoning.py     diagnostic reasoning pipeline + outcome learning
│   ├── risk.py          Knowledge Risk Radar + gap questions
│   ├── interview.py     Exit Interview + Band mirror
│   ├── eval.py          20-question golden-set harness
│   └── main.py          FastAPI service + static SPA serving
├── data/                assets, taxonomy, 19 seed conversations, golden set
├── scripts/seed_hindsight.py
├── frontend/            React + Vite + TypeScript SPA
├── tests/test_core.py   8 tests (risk, grounding, abstention, interview, outcome, API)
├── docs/JUDGES.md       one-page judge sheet
├── results/eval.json    evaluation output
├── Dockerfile
└── .env.example
```

---

## Limitations & roadmap

- Demo data is synthetic (3 machines, 19 sessions); production would ingest CMMS exports, manuals and voice notes.
- Consolidation is eventually consistent in Hindsight Cloud; the local mirror renders deterministic observations for the UI.
- The local composer is template-based (deliberately deterministic for grounded evidence); Groq can be enabled for phrasing polish.
- Next: voice capture (Whisper) for the shop floor, Hindsight **Pages** as a browsable per-machine wiki, WhatsApp/Telegram channel adapter, CMMS adapters (MaintainX/Fiix CSV), drift alerts when a once-confirmed fix stops working.
