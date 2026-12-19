# Veteran — Your plant's memory never retires

> A memory-first maintenance copilot built on **Hindsight**. It captures a retiring technician's 31 years of diagnostic know-how from ordinary conversation, answers new technicians with cited fixes, quantifies the risk of losing that knowledge, and **proactively interviews the expert to fill the gaps before they walk out the door**.

**Live demo:** [https://veteran-hindsight.vercel.app](https://veteran-hindsight.vercel.app)  ·  **Repo:** [github.com/Abhiram-000/veteran](https://github.com/Abhiram-000/veteran)

**Stack:** Hindsight Cloud (memory + extraction LLM) · Cloud LLM for answer phrasing (Arena `claude-sonnet-5-5`, Groq or any OpenAI-compatible provider) · FastAPI · React + Vite + TypeScript · Band AI · pytest.

---

## The problem

Small and mid-size factories depend on one or two veteran technicians. When they retire, decades of diagnostic knowledge leaves with them:

- **92%** of organizations do not consistently capture knowledge from retiring staff; **58%** of C-suite are very worried about it (APQC + eGain, *The Great Retirement*, Oct 2025, n=1,000).
- **42%** of institutional knowledge is unique to the individual who holds it (Panopto/YouGov, 2018).
- **~26%** of manufacturing workers are 55+; industrial machinery mechanics **27.7%**, stationary/boiler engineers **36.1%** (BLS CPS 2025).
- **80%** of mean-time-to-repair is diagnosis, not the fix; failed first visits cost ~**25%** of service spend (FieldLink 2026; Aquant 2026, 161 organizations).
- Unplanned downtime costs up to **$500K/hour** (ABB/Sapio 2025).
- Enterprise tools (Squint, Aquant, ServiceMax, Poka) need video/AR/sensors/CMMS and enterprise budgets. **A 15-person shop with no CMMS is unserved.**

## What Veteran does

The live demo runs on three machines with plain-language names: **Filling Machine**, **Molding Machine**, **Air Compressor** — with a retiring 31-year technician, **Suresh**, and a new technician, **Arjun**.

1. **Conversation-native capture** — Suresh simply talks. The agent retains it into Hindsight: symptom → machine state → measurement → diagnosis → fix → safety rule → technician → date → outcome.
2. **Cited diagnostic answers** — a new technician asks in plain language. The agent recalls the machine's memory and answers **with citations** (*"Suresh, 2026-11-14"*), phrased by a cloud LLM under a strict grounding check.
3. **Honest abstention** — if the leading failure class has no confirmed memory, it says *"I don't know — I've logged it as an Open Question for Suresh"* instead of guessing.
4. **One best follow-up question** — when two hypotheses compete, it asks the single question that separates them (expected-information-gain style).
5. **Knowledge Risk Radar** — per machine: bus-factor dependency on the top technician, missing/thin failure modes, staleness, ₹/hour downtime exposure, one handover-risk score.
6. **Proactive Exit Interview** — gaps become targeted questions for the retiring expert (mirrored to a **Band AI** handover room). The expert's answer is retained → the observation appears → **risk score drops live (71% → 64%)**.
7. **Outcome learning** — *"That worked"* / *"It failed"* writes an experience fact, bumps the observation proof count (3× → 4×), updates the Beta outcome ledger, and recomputes risk. Failed fixes are remembered and steered away from.

### The 60-second story

> Without memory: *"The filling machine jams at startup"* → a generic checklist.
> With Veteran: *"This is the star-wheel sensor gap — Suresh fixed it 3 times (Feb, Jun, Nov 2026). Check the gap first; do NOT reset the PLC, it wipes the fault log. ⚠ Lockout/tagout before opening the guard."*
> Risk Radar: *Filling Machine 71% single-source dependency, ₹31,950/hr exposure.*
> Exit Interview asks Suresh about an unrecorded failure mode → his answer is retained → risk drops **71% → 64%** live.
> *"That worked"* → proof count 3 → 4.

---

## How deeply we use Hindsight (the core of the product — 25% of the judging rubric)

Hindsight is not a bolt-on vector store here. **It is the memory model the entire product is built around.** Every answer, citation, risk score, proof count, superseded rule and interview gap comes from Hindsight memory.

| Hindsight capability | How Veteran uses it | Where to see it |
|---|---|---|
| **Isolated memory banks** | One bank per machine: `asset-fl-3`, `asset-im-4`, `asset-ac-2`. Banks are completely isolated so knowledge from one machine never leaks into another. | `app/memory.py::HindsightMemory.ensure_bank`, bank ids in the user's Hindsight Cloud |
| **Custom bank configuration** | Each bank is created with a domain `retain_mission` (extract symptom, machine state, measurements, diagnostic steps, root cause, fix, parts, safety rules, technician, date, outcome), an `observations_mission` (merge repeated fixes into durable beliefs with proof counts, supersede contradictions, preserve history), a `reflect_mission` (answer as that machine's 31-year master, cite technician + date), and a disposition (skepticism 4, literalism 4, empathy 2). | `ensure_bank()` in `app/memory.py` |
| **Structured retention** | **19/19 seed conversations** retained as `Name (timestamp): text` documents with deterministic `document_id` (idempotent re-seed), `context` (`repair_session`, `exit_interview`, `outcome_feedback`, `apprentice_session`, `safety_note`), tags (`failure_class:*`, `outcome:*`, `severity:*`, `source:*`), event timestamps and metadata. Hindsight's extraction LLM turns raw conversations into typed facts and linked entities. | `data/seed_conversations.json`, `scripts/seed_hindsight.py` |
| **Typed memory + knowledge graph** | Live `recall()` returns typed memories — `experience`, `world` and consolidated `observation` results — with linked entities and dates. The Evidence Ledger in the UI badges each card `hindsight` and shows the memory kind. | Evidence Ledger on the **Ask the Veteran** tab |
| **Four-way retrieval, fused and reranked** | Every question runs through Hindsight `recall()`, which executes semantic, BM25 keyword, graph traversal and temporal search in parallel and reranks the fused result. This is what answers multi-hop (*"Who fixed this and how many times?"*) and temporal (*"What did Suresh do when the air compressor overheated last summer?"*) questions correctly. | `HindsightMemory.recall()`, xref evaluation `multihop` / `temporal` rows |
| **Observation consolidation + proof counts** | Repeated fixes consolidate into one durable belief. The filling machine's star-wheel fix is **×3 confirmed** with quotes from three dates; clustering by symptom merges sessions across months and technicians. The UI renders proof stamps, and *"That worked"* raises the proof count to **×4**. | **Machine Memory → Belief ledger**; `app/memory.py::LocalMemory.observations` mirrors Hindsight's observations for deterministic rendering |
| **Contradiction reconciliation** | Old advice *"reset the PLC after a jam"* (Aug 2025, partial fix) is **superseded** by the Nov 2026 confirmed rule *"do NOT reset the PLC — it wipes the fault log"*. Both remain in history; the newest confirmed outcome is the belief. This is exactly the contradiction handling Hindsight observations exist for. | **Machine Memory → Superseded advice kept in history** disclosure |
| **Runtime writes back to Hindsight** | Two write paths from the UI: (1) an Exit Interview answer is retained as a new `verified_fact` document (`context=exit_interview`) → a new observation appears and **risk drops 71% → 64%**; (2) *"That worked" / "It failed"* retains an `experience` feedback document → proof count and Beta ledger update, failed fixes are remembered and warned against. | Risk Radar → Exit Interview; Ask the Veteran → outcome buttons; `app/interview.py`, `app/reasoning.py::record_outcome` |
| **Memory-derived analytics** | The Knowledge Risk Radar is computed from memory coverage, single-technician dependency, staleness and missing modes. The Exit Interview question list is generated from gaps in that same memory. | Risk Radar tab; `app/risk.py` |
| **Managed Hindsight Cloud LLM** | Fact extraction, entity linking, consolidation and observations run on Hindsight Cloud's own LLM — no local ML infrastructure or vector database is maintained. Live recall runs against Hindsight Cloud at `https://api.hindsight.ai` (API v1.3.2). | `HINDSIGHT_BASE_URL`, `HINDSIGHT_API_KEY` in `.env` |

### Our measured numbers

| Metric | Result |
|---|---|
| Seed documents retained in Hindsight Cloud | **19 / 19** across 3 isolated banks |
| Golden-set evaluation — **live Hindsight + live cloud LLM** | **20 / 20** (16/16 grounded answers, 4/4 correct abstentions) |
| Golden-set evaluation — deterministic offline mirror | **20 / 20** |
| Citation coverage | **100%** |
| Mean confidence | **0.80** |
| Live recall latency (Hindsight Cloud, per question) | **~1.7–2.0 s** |
| Live cloud answer phrasing (Arena `claude-sonnet-5-5`) | **~1 s**, accepted only after grounding check |
| Exit Interview risk movement | **71% → 64%** live after one expert answer |
| Outcome learning | Proof count **×3 → ×4**; Beta ledger updated |

### Why this is not "RAG with extra steps"

| Plain vector RAG | Chat memory wrapper | **Veteran on Hindsight** |
|---|---|---|
| Stores raw chunks; semantic search only | Stores turns; recall means similarity | **Typed facts + entities in a knowledge graph; 4 parallel retrieval strategies fused and reranked** |
| Repeats stale chunks; contradictions pile up | Same | **Observations consolidate repeats into one belief with proof count; superseded advice kept as history, newest confirmed rule active** |
| No notion of time | Maybe timestamps as text | **Temporal retrieval answers "last summer" and multi-hop "who fixed this and how often"** |
| No way to know what is missing | No | **Abstains when memory is empty for a failure class and files the gap for the Exit Interview** |
| Memory is passive | Memory is passive | **Memory drives the Risk Radar, the interview questions, and drops when the expert answers** |

### The memory engine behind it

Hindsight's published retrieval benchmarks (from [hindsight.ai](https://hindsight.ai) — the memory engine we use, not our app's scores): LongMemEval-S **94.6%** vs 74.0% next best; LoComo **92.0%** vs 80.3%; PersonaMem **86.6%**; PrecisionMemBench **85.7%**; LifeBench **71.5%** vs 61.0%; BEAM 10M tokens **64.1%** vs 40.6%. Hindsight Cloud provides extraction, entity resolution, consolidation, observations, cross-encoder reranking and the API in one managed service — which is why a small team can ship an institutional-memory product instead of rebuilding a memory stack.

> Architecture note: a JSON/SQLite read model mirrors the corpus for deterministic risk analytics, the evaluation harness, offline fallback and fast UI rendering (CQRS-style). **Hindsight remains the source of truth**; the mirror is rebuildable and never replaces Hindsight — live queries call Hindsight `recall()` and writes call Hindsight `retain()`.

---

## Cloud AI provider (no local rules by default)

Veteran uses a **cloud LLM to phrase the final answer**, while the deterministic grounded composer remains as a safety net and evaluation baseline.

- **Provider priority:** `GROQ_API_KEY` (Groq `openai/gpt-oss-120b`, fallback `qwen/qwen3-32b` — the problem statement's recommendation) → Arena token file (`~/.arena/token`, model `claude-sonnet-5-5`) → any OpenAI-compatible endpoint (`LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`).
- **On this deployment:** **Arena Cloud · `claude-sonnet-5-5`** is active (≈1–2 s per answer). The masthead lamp shows `AI arena · claude-sonnet-5-5`; the docket shows `LLM: cloud · arena · claude-sonnet-5-5`.
- **Grounding verifier (never trusts the LLM blindly):** a cloud answer is accepted only if:
  - every decimal measurement in it exists in the grounded evidence (no invented numbers),
  - all safety / do-not rules survive (`lockout/tagout`, `do not reset`, `fault log`),
  - at least 60% of the content words of the latest confirmed memory are preserved,
  - it is 45–1300 characters and contains no refusal/markdown.
  If any check fails, the deterministic grounded draft is returned instead and the trace says so.
- **Hindsight Cloud** independently runs its own LLM for fact extraction, entity linking and observation consolidation — no API key of ours needed for that.
- Set `LLM_BACKEND=local` to force the deterministic composer (used by the test suite); the app still works offline with `MEMORY_BACKEND=local LLM_BACKEND=local`.

---

## One memory engine, every sub-industry

The live demo pack is **Packaging & Filling**. It is a sample, not a limit: the memory engine, reasoning pipeline, Risk Radar, Exit Interview and UI are domain-agnostic. Only the data pack changes.

| Sub-industry pack | Example machines | Typical failure modes |
|---|---|---|
| **Packaging & Filling** *(live demo)* | Bottle Filling Machine, Capping Machine, Labelling Machine, Shrink Wrapper | Star-wheel sensor drift, Nozzle clogging, Fill-volume drift, Clutch/belt wear, Electrical fault |
| **Plastics & Injection Molding** | Injection Molding Machine, Extruder, Blow Molding Machine, Chiller | Heater band failure, Hydraulic leak, Mold clamp misalignment, Barrel temperature drift, Sensor drift |
| **Food & Beverage** | Mixer/Blender, Tunnel Oven, Conveyor, Cold Room Compressor, Filler | Refrigeration fouling, Seal/gasket leak, Belt wear, Burner/heater fault, Temperature sensor drift |
| **Pharma & Nutraceutical** | Tablet Press, Blister Packing Machine, Autoclave, Bottle Filler | Compression force drift, Sealing temperature fault, Vacuum/pressure leak, Sensor calibration drift, Conveyor jam |
| **Automotive & Metal** | CNC Machine, Hydraulic Press, Welding Robot, Air Compressor, Conveyor | Spindle bearing wear, Hydraulic pressure loss, Coolant flow blockage, Electrode/weld fault, Compressor fouling |
| **Textile & Garment** | Weaving Loom, Dyeing Machine, Stitching Line, Steam Boiler, Compressor | Thread/yarn break, Nozzle blockage, Heater/steam fault, Belt/bearing wear, Sensor drift |
| **Printing & Paper** | Offset Press, Paper Cutter, Folder, Ink Pump, Compressor | Roller misalignment, Ink/varnish clogging, Blade wear, Register drift, Electrical fault |
| **Facilities & Utilities** | Air Compressor, Pump, Chiller, Generator, Cooling Tower | Condenser fouling, Bearing/belt wear, Oil leak, Electrical/starter fault, Valve/pump blockage |

**Adapt in three steps — no code changes:**
1. **Describe your machines** in `data/assets.json` (name, site, criticality, downtime cost/hr, retiring expert).
2. **List failure modes** in `data/taxonomy.json` (failure classes, keywords, diagnostic question per class).
3. **Capture the expert** — add repair conversations in `data/seed_conversations.json` or run the Exit Interview in the UI. Hindsight banks are created automatically and seeded with `scripts/seed_hindsight.py`.

The **Industry Packs** tab renders this list (`GET /api/industry-packs` → `data/industry_packs.json`). Beyond manufacturing, the same engine fits field service (HVAC, elevators), facilities, utilities, hospitals/clinics, legal aid, agriculture, microfinance, livestock, welfare entitlements and other expert-intensive workflows — recall cited history, reason under uncertainty, abstain, quantify what is at risk, interview the expert before it leaves.

---

## Architecture

```mermaid
flowchart LR
    subgraph UI["React + Vite SPA"]
        A1[Ask the Veteran]
        A2[Machine Memory]
        A3[Risk Radar + Exit Interview]
        A4[Evaluation]
        A5[Industry Packs]
    end

    subgraph API["FastAPI (app/main.py)"]
        R1["/api/diagnose"]
        R2["/api/outcome"]
        R3["/api/risk, /api/interview/*"]
        R4["/api/assets/{id}/memory, /api/eval, /api/industry-packs"]
    end

    subgraph CORE["Core services"]
        M[memory.py<br/>Hindsight Cloud client + local read model]
        RS[reasoning.py<br/>evidence grading → hypotheses → EIG question → grounding → outcome]
        RK[risk.py<br/>bus-factor / coverage / staleness → risk + gaps]
        IV[interview.py<br/>retain expert answer + Band mirror]
        LLM[llm.py<br/>cloud LLM + grounding verifier]
    end

    subgraph EXT["External"]
        H[(Hindsight Cloud<br/>api.hindsight.ai — memory + extraction LLM)]
        L[(Local read model<br/>rebuildable, offline fallback)]
        G[Cloud LLM<br/>Arena / Groq / OpenAI-compatible]
        B[Band CLI<br/>handover room]
    end

    UI --> API --> CORE
    M --> H
    M --> L
    RS --> LLM --> G
    IV --> B
```

### Reasoning pipeline (`app/reasoning.py`)

1. **Resolve asset** (entity alias resolution; `filling machine`, `molding machine`, `air compressor` and their old codes).
2. **Recall evidence** from Hindsight (or the local mirror) → grade by outcome, keyword overlap, proof count.
3. **Differential hypotheses** — 11-class failure taxonomy; per-class score from keyword hits + evidence hits + **Beta-Binomial outcome ledger** prior (`α = 1 + confirmed`, `β = 1 + failed`) + confirmed-memory count → softmax posterior.
4. **Conservative abstention** — if the leading class has zero confirmed memory, or the class with the strongest keyword match has never been recorded on this asset (semantic recall noise cannot override this), abstain and file an Open Question.
5. **Expected-information-gain question** — if the top-2 hypotheses are close, ask the taxonomy question for the rival class; otherwise the confirm question.
6. **Grounded answer + cloud phrasing** — compose strictly from confirmed memories (canonical belief + supporting quotes + mandatory safety/do-not rules + multi-hop who/how-many), then ask the cloud LLM to phrase it and pass it through the grounding verifier; fallback to the deterministic draft.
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

| Overview — cover page | Cited answer (service docket) |
|---|---|
| ![Overview](docs/screenshots/01-home.png) | ![Ask the Veteran](docs/screenshots/02-answer.png) |

Full landing page: [docs/screenshots/08-overview.png](docs/screenshots/08-overview.png)

| Knowledge Risk Radar + Exit Interview | Machine Memory |
|---|---|
| ![Risk Radar](docs/screenshots/03-risk.png) | ![Machine Memory](docs/screenshots/04-memory.png) |

| Evaluation | Industry Packs | Mobile |
|---|---|---|
| ![Evaluation](docs/screenshots/05-eval.png) | ![Industry Packs](docs/screenshots/07-packs.png) | ![Mobile](docs/screenshots/06-mobile.png) |

### Design system

The UI follows the **service docket** concept: warm steel-paper canvas with a light blueprint grid, a dark machined-steel nameplate masthead, rules and stamps instead of rounded SaaS cards, IBM Plex Sans for UI and IBM Plex Mono only for machine data. Full tokens, components, motion and accessibility notes live in [`DESIGN_SYSTEM.md`](DESIGN_SYSTEM.md) (and the generated `design-system/veteran/MASTER.md`).

---

## Evaluation

`results/eval.json` — 20-question golden set over 3 machines: direct recall, multi-hop, temporal, and abstention (unseen fault) questions.

| Metric | Result |
|---|---|
| Total passed (live Hindsight + cloud LLM) | **20 / 20 (100%)** |
| Answerable accuracy (right class + grounded facts + citations) | **16 / 16 (100%)** |
| Correct abstentions on unknown faults | **4 / 4 (100%)** |
| Citation coverage | **100%** |
| Mean confidence | **0.80** |

Per-question rows are in `results/eval.json` and visible in the **Evaluation** tab. Re-run with `pytest` or the UI's *Run evaluation* button (live run takes ~55 s on Hindsight Cloud + cloud LLM).

> Honest note: this is a curated golden set for the demo corpus, not a public benchmark. The offline mirror e2e is deterministic; the cloud path is grounding-verified with deterministic fallback.

---

## Quickstart

### 1. Configure

```bash
cp .env.example .env
# HINDSIGHT_API_KEY=hsk_...        (Hindsight Cloud key; promo MEMHACK1218 gives $50)
# HINDSIGHT_BASE_URL=https://api.hindsight.ai
# Cloud LLM — pick one:
# GROQ_API_KEY=...                 (Groq openai/gpt-oss-120b)
#   or leave ARENA_TOKEN_FILE=~/.arena/token (default; Arena claude-sonnet-5-5)
#   or LLM_BASE_URL + LLM_API_KEY + LLM_MODEL for any OpenAI-compatible provider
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

Offline deterministic mode (tests / no network): `MEMORY_BACKEND=local LLM_BACKEND=local .venv/bin/uvicorn app.main:app --port 8000`.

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
| GET | `/api/health` | Service + backend status (`hindsight`, cloud `llm`, provider, model) |
| GET | `/api/assets` | Assets with live risk report |
| GET | `/api/industry-packs` | Sub-industry packs (`data/industry_packs.json`) |
| GET | `/api/assets/{id}/memory` | Observations, quotes, superseded history, documents |
| POST | `/api/diagnose` | `{query, asset_id?}` → grounded answer (cloud-phrased), evidence, hypotheses, next question, trace |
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
│   ├── memory.py        Hindsight wrapper + local read model + Beta outcome ledger
│   ├── llm.py           cloud LLM provider (Groq → Arena → generic) + status
│   ├── reasoning.py     diagnostic reasoning pipeline + grounding verifier + outcome learning
│   ├── risk.py          Knowledge Risk Radar + gap questions
│   ├── interview.py     Exit Interview + Band mirror
│   ├── eval.py          20-question golden-set harness
│   └── main.py          FastAPI service + static SPA serving
├── data/                assets, taxonomy, 19 seed conversations, golden set, industry_packs.json
├── scripts/seed_hindsight.py
├── frontend/            React + Vite + TypeScript SPA
├── tests/test_core.py   8 tests (risk, grounding, abstention, interview, outcome, API)
├── docs/JUDGES.md       one-page judge sheet
├── docs/SUBMISSION.md   final submission copy-paste pack
├── docs/content/        article + LinkedIn post + video script drafts
├── DESIGN_SYSTEM.md     UI design system (service docket)
├── design-system/veteran/MASTER.md
├── results/eval.json    evaluation output
├── Dockerfile
└── .env.example
```

---

## Limitations & roadmap

- Demo data is synthetic (3 machines, 19 sessions); production would ingest CMMS exports, manuals and voice notes.
- The local read model is a rebuildable mirror for deterministic citations/risk/eval and offline fallback; Hindsight Cloud is the source of truth.
- Cloud LLM phrasing is guarded by a deterministic grounding verifier; the deterministic composer remains the baseline for evaluation and offline use.
- Next: voice capture (Whisper) for the shop floor, browsable Hindsight Pages per machine as a living wiki, WhatsApp/Telegram channel adapter, CMMS adapters (MaintainX/Fiix CSV), drift alerts when a once-confirmed fix stops working, and one-click import of a sub-industry data pack.
