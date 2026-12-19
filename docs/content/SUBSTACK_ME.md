# Meet Veteran: A Memory-First Maintenance Copilot Built on Hindsight

### Your plant's memory never retires — cited answers, a handover risk score, and an agent that interviews the retiring expert before they leave

Suresh has kept a factory's Bottle Filling Machine running for 31 years. He knows that a startup jam is almost always the star-wheel sensor gap drifting to about 2.5 mm. He knows you check it with a feeler gauge before touching anything else, and that resetting the PLC first is the worst thing you can do because it wipes the fault log. None of that is written down. In 90 days, he retires.

This is not one factory's problem. A 2025 APQC/eGain survey of 1,000 professionals found that 92% of organizations do not consistently capture knowledge from retiring staff, and 58% of C-suite respondents are very worried about it. Panopto's research found 42% of institutional knowledge is unique to the person holding it. In manufacturing and field service, roughly a quarter of workers are 55 or older, and 80% of mean-time-to-repair is spent on diagnosis, not the fix.

Enterprise tools answer this with video, AR, sensors and a CMMS. A 15-person shop has none of that. It has a veteran, a newcomer and a WhatsApp group.

So we built **Veteran** — a memory-first maintenance copilot built on [Hindsight](https://hindsight.vectorize.io/). Try it live at [veteran-hindsight.vercel.app](https://veteran-hindsight.vercel.app).

## What Veteran does

Veteran turns a retiring technician's everyday conversation into a living memory of every machine, then puts that memory to work for the next technician.

- **Ask the Veteran.** A new technician types a question in plain language — *"The filling machine keeps jamming at startup. What should I check first?"* — and gets the veteran's own confirmed fix with citations: *"Check the star-wheel sensor gap first. It should be about 1.2 mm and has drifted to 2.5 mm (Suresh, 2026-11-14), 2.8 mm (Suresh, 2026-06-03) and 2.6 mm (Suresh, 2026-02-11). Do NOT reset the PLC first — it wipes the fault log. Always lockout/tagout before opening the guard."* Every claim links to an evidence card with the technician, date, outcome type and memory source. The answer is phrased by a cloud model (Arena `claude-sonnet-5-5`) and checked against retrieved evidence before it is shown.
- **Honest abstention.** Ask about a fault nobody ever recorded — *"The filling machine fill volume is drifting. What offset should I use?"* — and Veteran refuses to guess. *"I don't know — this isn't in Filling Machine's memory yet, and I won't guess. I've logged it as an Open Question for Suresh."* It never invents a procedure, a measurement or a safety rule.

![Veteran answers with cited memory from Hindsight](REPLACE_WITH_02-answer.png)
*A docket-style cited answer: confidence meter, evidence cards from Hindsight Cloud and the reasoning trace.*
- **Machine Memory.** Each machine has a living belief ledger: repeated fixes consolidate into a single belief with a proof count (star-wheel sensor gap drift, confirmed ×3), each supported by dated quotes. Old advice — *"reset the PLC"* from August 2025 — is kept as superseded history while the newer confirmed rule becomes the active answer.

![Machine Memory belief ledger](REPLACE_WITH_04-memory.png)
*Each machine's belief ledger: proof counts, quotes and superseded history.*
- **Knowledge Risk Radar.** Memory becomes a management number. Every machine gets a handover-risk score built from single-technician dependency, coverage of critical failure modes, staleness and missing modes — with a rupee exposure per hour. The filling machine starts at **71% risk**, 100% single-source knowledge, ₹31,950/hour exposure, with two failure modes never recorded.
- **Proactive Exit Interview.** The agent turns its own knowledge gaps into targeted questions for the retiring expert — and mirrors the question into a Band AI handover room. When Suresh answers a gap question, the answer is retained as verified memory, a new observation appears, and the risk score drops **71% → 64% live**. The same question that was abstained before now gets a cited answer.

![Knowledge Risk Radar and Exit Interview](REPLACE_WITH_03-risk.png)
*The Risk Radar turns memory gaps into a handover score; answering one gap drops risk from 71% to 64% live.*
- **Outcome learning.** When a technician clicks *"That worked"*, an experience fact is retained, the proof count goes from ×3 to ×4, and the priors update. *"It failed"* is retained too, so the agent remembers approaches that disappointed.
- **Built for every sub-industry.** The live demo pack is Packaging & Filling, but machines, failure modes and conversations are just data. Plastics and injection molding, food and beverage, pharma, automotive and metal, textiles, printing and facilities all use the same engine; the app's Industry Packs tab shows eight packs.

![Industry packs](REPLACE_WITH_07-packs.png)
*One memory engine, eight sub-industry packs.*

## Why Hindsight makes it possible

A chatbot with a vector index would retrieve the closest paragraphs and call it memory. Veteran needs memory that knows the difference between current and old, counts its evidence, and can be written to.

We gave every machine its own isolated **Hindsight memory bank** (`asset-fl-3`, `asset-im-4`, `asset-ac-2`) and configured each bank with a `retain_mission` (extract measurements, diagnostic steps, fixes, safety rules, technician, date, outcome), an `observations_mission` (merge repeated fixes into durable beliefs, keep the newest confirmed outcome current, preserve superseded advice) and a `reflect_mission` (answer as the machine's veteran master, cite technician and date).

Nineteen realistic repair conversations were retained with deterministic document IDs, context labels, tags such as `failure_class:sensor_drift` and `outcome:confirmed_fix`, and metadata, so seeding is idempotent. Hindsight extracts typed `world` and `experience` facts, links entities into a graph, and consolidates repeats into `observation` results — the proof counts and quotes the UI shows.

Live questions call Hindsight's `recall()`, whose four parallel strategies — semantic, BM25 keyword, graph traversal and temporal search — fuse and rerank into typed memories. That is why *"What did Suresh do when the Air Compressor overheated last summer?"* and *"Who fixed the start-up jams and how many times?"* both work. When the expert answers an Exit Interview question or a technician confirms a fix, Veteran calls `retain()` to write that back into Hindsight.

On top of Hindsight, a small reasoning layer grades evidence, builds calibrated differential hypotheses from a Beta-Binomial outcome ledger, picks the single most informative follow-up question, abstains conservatively when a failure mode has never been recorded, and verifies every cloud-written answer against the evidence. On our 20-question golden set — direct recall, multi-hop, temporal and abstention cases — Veteran scores **20/20** with **100% citation coverage**, both live (Hindsight Cloud + cloud LLM) and offline.

## Who it is for

Small and mid-size factories, workshops, field-service firms and facility teams that keep machines running with a handful of experienced technicians and no CMMS. If losing one person would mean weeks of slower diagnosis, Veteran is for your floor.

## Try it and read the code

Veteran is live at [veteran-hindsight.vercel.app](https://veteran-hindsight.vercel.app). Ask the Filling Machine about a startup jam, then ask about fill-volume drift to see it refuse to guess. The source, evaluation and docs are at [github.com/Abhiram-000/veteran](https://github.com/Abhiram-000/veteran).

**Honest limits:** the 20-question golden set is curated for this three-machine demo corpus rather than a public benchmark; the deployed serverless demo keeps short-lived runtime feedback in `/tmp`; and Hindsight consolidation is eventually consistent, so the seed runs ahead of the demo. None of that changes the product's core promise.

When a 30-year technician retires, his memory should not walk out with him. With Hindsight, the next technician can inherit it — cited, calibrated and still improving.

*Live demo: [veteran-hindsight.vercel.app](https://veteran-hindsight.vercel.app) · [Repo](https://github.com/Abhiram-000/veteran) · [Hindsight docs](https://hindsight.vectorize.io/) · [Hindsight on GitHub](https://github.com/vectorize-io/hindsight) · [What is agent memory?](https://vectorize.io/what-is-agent-memory)*
