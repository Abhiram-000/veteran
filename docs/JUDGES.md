# VETERAN — Judge One-Pager

**One line:** Everyone else built a chatbot that remembers. We built the agent that notices what is about to be forgotten, asks the retiring expert about it before he leaves, and turns his 31 years into a living memory the next technician can trust — with citations, confidence, and a risk score that drops as knowledge is saved.

## Problem (validated)
- **92%** of organizations don't consistently capture knowledge from retiring staff; **58%** of C-suite very worried (APQC + eGain, Oct 2025, n=1,000).
- **42%** of institutional knowledge is unique to one person (Panopto 2018).
- **~26%** of manufacturing workers are 55+ (BLS CPS 2025); HVAC tech avg age 55, **5:2** retirement-to-replacement (ACCA).
- **80%** of repair time is diagnosis; failed first visits = **~25%** of service cost (FieldLink/Aquant 2026). Downtime up to **$500K/hr** (ABB 2025).
- Enterprise tools need AR/video/sensors/CMMS. Small shops have none → zero-integration, conversation-native memory is the gap.

## What we built
| Feature | What it does |
|---|---|
| **Ask the Veteran** | Cited diagnosis from per-machine memory; evidence cards (technician + date + outcome); confidence bar; differential hypotheses with Beta-calibrated priors; highest-information follow-up question; **abstains instead of guessing**; "That worked / It failed" learning loop |
| **Machine Memory** | Living per-machine memory: consolidated observations with **proof counts**, quotes, superseded history (old "reset the PLC" advice kept as history), raw document timeline |
| **Risk Radar** | Handover risk score from single-technician dependency, coverage, staleness, missing modes; **₹/hour downtime exposure**; per-machine comparison table |
| **Exit Interview** | Converts gaps into targeted questions for the retiring expert (mirrored to Band); expert answers are retained → risk drops live (e.g. **71% → 64%**) |
| **Evaluation** | 20-question golden set: 16 answerable + 4 unknown-fault abstentions → **20/20**, citation coverage **100%** |

## How Hindsight is used (25% criterion)
- **3 isolated banks** (`asset-fl-3`, `asset-im-4`, `asset-ac-2`) with custom `retain_mission`, `observations_mission`, `reflect_mission`, disposition (skeptical 4 / literal 4 / empathy 2).
- **19 seed conversations** retained with deterministic `document_id`, context, tags (`failure_class:*`, `outcome:*`, `source:*`) and metadata → idempotent.
- Live **`recall()`** returns typed facts + observations (visible in the evidence cards and `memory: hindsight` chip). Runtime expert answers + outcome feedback are **`retain()`**ed back to Hindsight.
- Contradiction handling: the old *"reset the PLC"* note (partial fix, Aug 2025) is superseded by the Nov 2026 confirmed rule *"do NOT reset the PLC — it wipes the fault log"*, preserved as history — the exact behaviour Hindsight observations are designed for.
- Local mirror + Beta outcome ledger is a rebuildable read model (CQRS), used for deterministic citations/risk/eval and offline fallback.

## Technical implementation (20%)
- FastAPI service with versioned JSON API (**OpenAPI at `/api/docs`**), request-id/timing middleware, env-only secrets, Pydantic boundary types.
- React + Vite + TypeScript SPA served by FastAPI; responsive layout; 4 tabs.
- Reasoning engine: evidence grading → keyword+evidence+Beta-prior hypotheses → conservative abstention rule → EIG-style question → grounded answer → outcome ledger update.
- `pytest`: 8 tests (initial risk, grounded answer, abstention, interview risk drop, proof-count increase, gap ordering, 20/20 golden set, API smoke).
- Offline demo mode (`MEMORY_BACKEND=local`) so a network failure cannot kill the demo.

## Demo in 90 seconds
1. **Ask** Filling Machine: *"filling machine keeps jamming at startup. What should I check first?"* → *"Check the star-wheel sensor gap… do NOT reset the PLC — it wipes the fault log… lockout/tagout before opening the guard."* Evidence cards cite Suresh, Feb/Jun/Nov 2026; confidence 0.98; hypotheses 100% sensor drift.
2. **Ask unknown**: *"Filling Machine fill volume is drifting — what calibration offset?"* → **ABSTAINED** with Open Question logged (no hallucination).
3. **Risk Radar**: Filling Machine 71% HIGH RISK · 100% held by Suresh · ₹31,950/hr exposure · missing calibration_drift + electrical_fault.
4. **Exit Interview**: pick calibration_drift question, type Suresh's answer → **risk 71% → 64%** live; re-ask the same question → now answered from cited memory.
5. **Outcome**: "That worked" → proof count 3 → 4, risk recalculated.
6. **Band**: "Send question to Band room" mirrors the question (room id configurable in `.env`).

## Why it beats the field (what we saw in 16 rival repos)
- ~8 incident-response, 3 support, 2 sales, 1 social, 1 proposal, 1 supplier-negotiation bot — **none** did industrial knowledge retention.
- Most are reactive `retain → recall → Groq` chatbots. **None** combines proactive gap-driven interviewing + business risk quantification + calibrated differential diagnosis + conservative abstention + outcome learning.
- We borrow the best rival patterns (verified outcomes, failed-fix guardrail, before/after evidence, live numbers) and go a layer deeper.

## Honest limitations
- Golden set is curated for the demo corpus (20 questions), not a public benchmark.
- Data is synthetic (3 assets, 19 sessions).
- Hindsight consolidation is eventually consistent; the UI renders deterministic consolidated observations from the mirror.
- LLM is optional: the grounded answer composer is deterministic; Hindsight's own LLM powers extraction/observations in the cloud.

## Run it
```bash
cp .env.example .env   # add HINDSIGHT_API_KEY (and optional GROQ_API_KEY)
uv pip install --python .venv/bin/python -r requirements.txt
.venv/bin/python scripts/seed_hindsight.py
cd frontend && bun install && bun run build && cd ..
.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000   # → http://127.0.0.1:8000
```
Tests: `.venv/bin/python -m pytest -q` → 8 passed.
