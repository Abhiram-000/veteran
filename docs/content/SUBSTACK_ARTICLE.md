# We Taught an AI to Remember a 31-Year Technician

*A memory-first maintenance copilot built on Hindsight — why RAG wasn't enough, how it cites the expert, and why the best answer is sometimes "I don't know."*

---

Suresh has kept the same bottle filling machine running for 31 years. He knows a startup jam is almost always the star-wheel sensor gap drifting to ~2.5 mm, that you check it with a feeler gauge first, and that resetting the PLC wipes the fault log. None of it is written down. In 90 days, he retires.

This is not rare. A 2025 APQC/eGain survey of 1,000 professionals found **92%** of organizations do not consistently capture retiring-staff knowledge and **58%** of C-suite were very worried about it. Panopto found **42%** of institutional knowledge is unique to one person. In field service, a 161-organization benchmark put the median first-time fix rate at **77%**, with diagnosis taking roughly **80%** of repair time.

Enterprise tools assume video, AR, sensors and a CMMS. A 15-person shop has a veteran, a newcomer, and a WhatsApp group.

So we built **Veteran**, a memory-first maintenance copilot on top of [Hindsight](https://hindsight.vectorize.io/). The expert just talks; the agent asks questions like an apprentice, retains the answer as structured memory, and later answers a new technician with citations — technician, date, and confirmation count included.

## Why RAG and chat memory were not enough

A vector store over repair notes fails on the questions that matter:

- **Temporal:** *"What did Suresh do when the air compressor overheated last summer?"*
- **Multi-hop:** *"Who fixed the filling machine's startup jams, and how many times?"*
- **Contradiction:** *"Can I reset the PLC?"* — old advice says yes; newer confirmed advice says never.
- **Missing knowledge:** *"The fill volume is drifting — what offset should I use?"* A RAG chatbot invents something plausible. A senior technician says *"I don't know, ask Suresh."*

That last case is the trust test. A maintenance copilot that invents a calibration offset is worse than no copilot.

## How the memory is built on Hindsight

Hindsight's [memory model](https://github.com/vectorize-io/hindsight) gives us isolated memory banks, configurable extraction and reasoning missions, typed facts linked in a knowledge graph, four-way retrieval (semantic, BM25 keyword, graph traversal, temporal) fused and reranked, and observations — consolidated beliefs with evidence and proof counts.

Each machine gets its own bank (`asset-fl-3`, `asset-im-4`, `asset-ac-2`) created with a domain mission and a skeptical, literal disposition:

```python
client.create_bank(
    bank_id,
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
```

Nineteen repair, safety, apprentice and handover sessions are retained as `Name (timestamp): text` documents with deterministic IDs, context labels, timestamps, metadata and tags like `failure_class:sensor_drift`. Seeding is idempotent; Hindsight's extraction LLM turns conversations into typed facts and linked entities.

The store itself shows why this matters. Three separate repairs of the same star-wheel fault consolidate into one belief with a **proof count of 3** and quotes from February, June and November 2026. The August 2025 note *"reset the PLC after a jam"* stays as **superseded history**, while the newer confirmed rule — *"do NOT reset the PLC, it wipes the fault log"* — is the active belief. Nothing is deleted; the newest confirmed outcome wins.

[IMAGE: upload `docs/screenshots/04-memory.png` — caption: "Machine Memory — consolidated beliefs with proof counts and superseded advice kept in history."]

When Suresh answers an exit-interview question in the app, that answer is retained back into Hindsight as a verified memory. A new observation appears and handover risk drops **71% → 64% live**. When a technician clicks *"That worked"*, an experience fact is retained, the proof count moves **3 → 4**, and a Beta outcome ledger updates. Failed fixes are retained too, so the agent warns against repeating them.

A rebuildable local read model mirrors the corpus for risk analytics, evaluation and offline fallback. Hindsight remains the source of truth; the mirror is a derived view.

## The reasoning layer: calibrate, abstain, verify

Memory alone does not make a diagnostician. The pipeline grades recalled evidence, ranks an 11-class failure taxonomy using keyword hits, evidence hits and a Beta–Binomial outcome ledger (`α = 1 + confirmed`, `β = 1 + failed`), then softmaxes it into displayed probabilities. If the leading failure class has no confirmed memory on that machine — or a class with the strongest keyword match has never been recorded — the agent abstains and files the gap for the Exit Interview. When two hypotheses compete, it asks the single taxonomy question that separates them.

A cloud LLM (Arena's `claude-sonnet-5-5`) phrases the final answer, but is never trusted blindly. A grounding verifier accepts the wording only if every decimal measurement exists in the evidence, all safety rules survive (`lockout/tagout`, `do not reset`, `fault log`) and enough of the latest confirmed memory is preserved; otherwise the grounded draft is returned. Hindsight Cloud separately runs its own LLM for extraction and consolidation.

[IMAGE: upload `docs/screenshots/02-answer.png` — caption: "Ask the Veteran — a grounded answer with cited Hindsight evidence, calibrated hypotheses and a reasoning trace."]

## Turn memory into a number: Risk Radar and the Exit Interview

For every machine we compute a handover risk score from single-technician dependency, coverage of critical failure modes, staleness and missing modes:

```
risk = 100 × (0.55·single_tech_share + 0.25·(1 − coverage) + 0.10·staleness + 0.10·missing_share)
```

The filling machine starts at **71%** risk with 100% of confirmed knowledge held by Suresh and **₹31,950/hour** of downtime exposure. The radar lists two failure modes nobody ever recorded (`calibration_drift`, `electrical_fault`) and two with one confirmation. Each gap becomes a targeted question for the retiring expert, also mirrored to a Band AI handover room. When Suresh answers the calibration-drift question, the answer is retained and risk drops to **64%**.

[IMAGE: upload `docs/screenshots/03-risk.png` — caption: "Knowledge Risk Radar — dependency, coverage, missing modes, rupee exposure, and the Proactive Exit Interview."]

## Evaluation

A 20-question golden set across three machines covers direct recall, multi-hop, temporal and unknown-fault abstention. Every answerable question must retrieve the right failure class and contain the required grounded facts with citations; every unknown-fault question must abstain.

| Metric | Result |
|---|---|
| Total passed (live Hindsight + cloud LLM) | 20 / 20 |
| Answerable accuracy | 16 / 16 |
| Correct abstentions | 4 / 4 |
| Citation coverage | 100% |
| Mean confidence | 0.80 |

The backend is FastAPI with eight passing `pytest` tests; the UI is React + Vite; live Hindsight recall takes roughly 1.7–2.0 seconds per question. This is a curated corpus for a demo, not a public benchmark.

## It is not only filling machines

The demo pack is packaging and filling, but the engine is domain-agnostic. The Industry Packs view lists eight sub-industries — packaging, plastics, food, pharma, automotive, textile, printing, facilities — each with its own machines and failure classes. Switching means editing a data pack (`assets.json`, `taxonomy.json`, seed conversations); no memory or reasoning code changes. The same pattern fits field service, utilities, hospitals, legal aid, agriculture and more.

[IMAGE: upload `docs/screenshots/07-packs.png` — caption: "Industry Packs — one memory engine, every sub-industry."]

## Lessons learned (including what we got wrong)

- **Abstention earns trust.** Saying *"I don't know — logged for Suresh"* made every other answer feel credible.
- **Contradictions are the real test of memory.** Keeping the old "reset the PLC" note as superseded history is where Hindsight's observation model paid off.
- **A cloud LLM needs a grounding verifier.** Our first cloud answer was fluent and silently dropped details; the verifier now rejects invented measurements and missing safety rules.
- **Citations belong in the UI.** Technicians trust a fix when they see *Suresh · 2026-11-14* beside it.
- **Design the demo to survive the network.** An offline mirror with an honest badge meant a flaky connection never showed a blank screen.

Still missing: real-world data, voice/WhatsApp ingestion, and eventually consistent cloud consolidation.

## What's next

Voice capture for the shop floor, browsable Hindsight Pages per machine, a WhatsApp/Telegram adapter, CMMS imports, and drift alerts when a once-confirmed fix stops working.

One belief drove this: when the 30-year technician retires, his memory should not walk out with him. With the right memory layer, the next technician inherits it — cited, calibrated and still improving.

*Code: [github.com/Abhiram-000/veteran](https://github.com/Abhiram-000/veteran) · Hindsight docs: [hindsight.vectorize.io](https://hindsight.vectorize.io/) · Hindsight GitHub: [github.com/vectorize-io/hindsight](https://github.com/vectorize-io/hindsight) · Agent memory: [vectorize.io/what-is-agent-memory](https://vectorize.io/what-is-agent-memory)*
