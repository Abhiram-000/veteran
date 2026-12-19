---
title: The 30-Year Technician Retired. We Taught an AI to Keep What He Knew.
published: false
description: A memory-first maintenance copilot on Hindsight that cites the retiring technician, abstains when it doesn't know, and scores handover risk before the expert leaves.
tags: ai, agents, memory, python
cover_image: REPLACE_WITH_02-answer.png
canonical_url:
---

Suresh has kept Bottle Filling Machine running for 31 years. He knows that a startup jam is almost always the star-wheel sensor gap drifting to ~2.5 mm, that you check it with a feeler gauge before you touch anything else, and that resetting the PLC first is the worst thing you can do because it wipes the fault log. None of that is written down anywhere. In 90 days, he retires.

This is not a rare problem. A 2025 APQC/eGain survey of 1,000 professionals found that 92% of organizations do not consistently capture knowledge from retiring staff, while 58% of C-suite respondents said they were very worried about losing it. Panopto's workplace research found 42% of institutional knowledge is unique to the individual who holds it. In manufacturing, roughly a quarter of workers are 55 or older. And field service data from 161 organizations shows the median first-time fix rate sits at 77%, with failed first visits accounting for about 25% of service cost. The bottleneck is not the wrench — it is diagnosis, which takes about 80% of mean time to repair.

Enterprise tools exist for this, but they assume video, AR, sensors, and a CMMS. A 15-person shop has none of those. It has a veteran, a newcomer, and a WhatsApp group.

So we built **Veteran**: a memory-first maintenance copilot on top of [Hindsight](https://hindsight.vectorize.io/). The idea is simple. The retiring expert just talks. The agent asks questions like an apprentice — what did you check first, what did the gauge read, what did you hear — and retains the answer as structured memory: symptom, machine state, measurement, diagnostic steps, root cause, fix, safety rule, technician, date, outcome. When the new technician asks *"Filling Machine keeps jamming at startup,"* the agent answers from the veteran's memory, with citations:

> Check the star-wheel sensor gap first — Suresh fixed this three times (Feb, Jun, Nov 2026). Do NOT reset the PLC: it wipes the fault log. Lockout/tagout the filler and isolate the pneumatic line before opening the guard.

Every claim carries an evidence card: technician, date, outcome type, and proof count. The answer is not a generic checklist; it is the plant's own history.

![Veteran answers with cited memory from Hindsight](REPLACE_WITH_02-answer.png)
*Veteran answers a startup jam with Suresh's own confirmed fixes — evidence cards come live from Hindsight Cloud.*

## Why Hindsight, and how we used it deeply

Chat logs plus vector search fail on the questions that matter. *"What did Suresh do when Air Compressor overheated last summer?"* is a temporal question. *"Who fixed the Filling Machine startup jams and how many times?"* needs facts linked to a machine, a person, and dates. *"Can I reset the PLC?"* needs old advice to be superseded by newer confirmed advice without erasing the history.

Hindsight gives us that memory model out of the box at [github.com/vectorize-io/hindsight](https://github.com/vectorize-io/hindsight). We gave each machine its own isolated memory bank (`asset-fl-3`, `asset-im-4`, `asset-ac-2`) and configured each bank with a `retain_mission` (what to extract: measurements, diagnostic steps, fixes, safety rules), an `observations_mission` (merge repeated fixes into durable beliefs, keep the newest confirmed outcome current and preserve superseded advice), a `reflect_mission` (answer as that machine's 31-year master, cite the technician and date), and a skeptical/literal disposition. The seed corpus is 19 realistic sessions retained with deterministic document IDs, context labels, tags like `failure_class:sensor_drift` and `outcome:confirmed_fix`, and metadata, so seeding is idempotent.

Live retrieval calls `recall()`, whose four parallel strategies (semantic, BM25 keyword, graph traversal, temporal) fuse and rerank into typed facts and observations. The API returns `observation` results with consolidated beliefs, not just raw chunks. When the expert answers an exit-interview question or a technician confirms a fix, we `retain()` that back into the cloud. On top of Hindsight we keep a rebuildable local read model for deterministic citations, risk analytics, an offline fallback, and the evaluation harness — Hindsight remains the source of truth.

## The part that is not just RAG

Memory is necessary but not sufficient. A senior technician does not answer every symptom with a confident guess. Our reasoning pipeline does six things:

1. **Evidence grading** — recalled memories are scored by outcome type, proof count, recency, keyword overlap, and agreement with the question.
2. **Calibrated differential hypotheses** — an 11-class failure taxonomy is scored from keyword hits, evidence hits, confirmed-memory counts, and a Beta–Binomial outcome ledger (`α = 1 + confirmed`, `β = 1 + failed`), then softmaxed into probabilities. The UI shows *Sensor drift 100%*, not a paragraph of hedging.
3. **Conservative abstention** — if the leading failure class has zero confirmed memory on this machine, or an unknown class ties the strongest keyword match, the agent says *"I don't know — this isn't in Filling Machine's memory yet. I've logged it as an Open Question for Suresh."* It never invents a procedure. In our evaluation this happens for all four unseen-fault questions.
4. **Information-gain follow-up** — when two hypotheses compete, it asks the single taxonomy question for the rival class to separate them.
5. **Claim-level grounding** — the grounded draft uses only confirmed memories and safety rules; a cloud LLM (Arena `claude-sonnet-5-5`) phrases it and a verifier rejects any invented measurement or missing safety rule, falling back to the draft. Every display cites the recalled memories.
6. **Outcome learning** — *"That worked"* writes an experience fact, bumps the observation's proof count (3 → 4), updates the ledger, and recomputes risk. *"It failed"* is retained too.

```python
def diagnose(query, memory, asset_id=None):
    aid = resolve_asset(query, asset_id)
    evidence, backend = memory.recall(aid, query)          # Hindsight 4-way recall
    ranked = _class_ranking(query, aid, evidence, memory)  # keyword + evidence + Beta prior -> softmax
    top_cls, top_post, top_info = ranked[0]
    abstained = top_info["confirmed"] == 0                 # never guess an unrecorded fault
    answer = None if abstained else _compose_answer(aid, top_cls, query, memory)
    return Diagnosis(...)
```

## The Risk Radar and the Exit Interview

The feature we are proudest of turns memory into a management number. For every machine we compute a handover risk score from single-technician dependency, coverage of critical failure modes, staleness, and missing modes:

```
risk = 100 × (0.55·single_tech_share + 0.25·(1−coverage) + 0.10·staleness + 0.10·missing_share)
```

Filling Machine starts at 71% risk with 100% of confirmed knowledge held by Suresh and ₹31,950/hour of downtime exposure. The radar lists the two failure modes nobody has ever recorded (`calibration_drift`, `electrical_fault`) and the two with only one confirmation. Each gap becomes a targeted question for the retiring expert. We mirror the question and the handover brief into a Band AI room. When Suresh answers a gap question in the app, the answer is retained as a verified memory, a new observation appears, and the risk score drops **71% → 64% live**. The same question that was previously abstained now gets a cited answer.

![Knowledge Risk Radar and Exit Interview](REPLACE_WITH_03-risk.png)
*The Risk Radar scores every machine; answering one gap drops handover risk from 71% to 64% live.*

## Evaluation

We built a 20-question golden set across three machines: direct recall, multi-hop ("who fixed this and how many times"), temporal ("what did Suresh do last summer"), and unknown-fault abstention cases. Every answerable question must retrieve the right failure class and contain the required grounded facts; every unknown-fault question must abstain.

| Metric | Result |
|---|---|
| Total passed | 20 / 20 |
| Answerable accuracy | 16 / 16 |
| Correct abstentions | 4 / 4 |
| Citation coverage | 100% |
| Mean confidence | 0.80 |

The harness is `pytest`-friendly (`tests/test_core.py`, 8 tests) and the same numbers are rendered in the app's Evaluation tab. This is a curated corpus for a demo, not a public benchmark, and we say so in the README.

## Lessons learned

- **Memory without reasoning feels clever and fails on trust.** The abstention rule earned more confidence in demos than any confident answer.
- **Contradictions are the test of a memory system.** Keeping the old "reset the PLC" note as superseded history — instead of deleting it or mixing it with the new rule — is where Hindsight's observation model paid off.
- **Citations must be visible in the UI, not just returned by an API.** Technicians trust a fix when they can see *Suresh · 14 Nov 2026 · confirmed 3×* next to it.
- **Make the demo survive the network.** Live Hindsight recall takes ~2 seconds; a local read model and an honest backend badge meant a flaky connection never showed a blank screen.
- **Design for the handover, not the chat.** The risk score and exit interview are what a plant manager would actually pay for.

## What is next

Voice capture for the shop floor, browsable Hindsight Pages per machine, a WhatsApp/Telegram channel adapter, CMMS imports (MaintainX/Fiix CSV), and drift alerts when a once-confirmed fix stops working. The demo pack is packaging; the same engine covers plastics, food, pharma, automotive, textiles, printing and facilities by swapping a data pack.

We built this around one belief: when the 30-year technician retires, his memory should not walk out with him. With Hindsight, the next technician can inherit it — cited, calibrated, and still improving.

![One memory engine, every sub-industry](REPLACE_WITH_07-packs.png)
*One memory engine, eight sub-industry packs.*

*Live demo: [veteran-hindsight.vercel.app](https://veteran-hindsight.vercel.app) · [Repo](https://github.com/Abhiram-000/veteran) · [Hindsight docs](https://hindsight.vectorize.io/) · [Hindsight on GitHub](https://github.com/vectorize-io/hindsight) · [What is agent memory?](https://vectorize.io/what-is-agent-memory)*
