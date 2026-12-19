# The Old Rule Said Reset the PLC. Hindsight Knows Which Rule Is Current.

### What building per-machine memory banks with Hindsight taught us about contradictions, proof counts, and why memory is not a search index

Two notes from the same technician, fifteen months apart.

August 2025: *"Reset the PLC after a jam — it clears the alarm."*

November 2026: *"Do NOT reset the PLC first. It wipes the fault log. Check the star-wheel sensor gap."*

A vector search index returns both notes side by side and calls it retrieval. A veteran technician knows which rule is current. That difference is the whole reason we built our memory layer on [Hindsight](https://hindsight.vectorize.io/).

We built **Veteran**, a memory-first maintenance copilot for small factories. A retiring technician — Suresh, 31 years on the floor — simply talks about his repairs. Hindsight stores that knowledge per machine. A new technician asks in plain language and gets the veteran's own confirmed fix, with citations, a confidence score and an evidence ledger. The agent abstains when it has never seen the fault, scores the handover risk of every machine, and interviews the expert about the gaps before he retires.

I worked on the Hindsight memory design. Here is what that actually looked like.

## One isolated bank per machine

Hindsight memory banks are isolated containers, so we gave every machine its own: `asset-fl-3` for the Bottle Filling Machine, `asset-im-4` for the Injection Molding Machine, `asset-ac-2` for the Air Compressor. What is known about the compressor should never leak into an answer about the filler.

Each bank is created with its own configuration:

- `retain_mission` — extract the symptom, machine state, measurements, diagnostic steps, root cause, fix, parts, safety rules, technician, date and outcome.
- `observations_mission` — merge repeated fixes into durable beliefs with proof counts, keep the newest confirmed outcome current, and preserve superseded advice.
- `reflect_mission` — answer as that machine's 31-year master: cite the technician and date, never invent part numbers, safety first.
- a skeptical, literal disposition with moderate empathy — a shop-floor tone rather than a polite chatbot.

Our seed corpus is 19 realistic repair conversations. Each one is retained as a `Name (timestamp): text` document with a deterministic `document_id`, a `context` such as `repair_session` or `exit_interview`, tags like `failure_class:sensor_drift` and `outcome:confirmed_fix`, and metadata for the technician and outcome. Deterministic IDs make re-seeding idempotent, and the tags make a machine's history filterable.

```python
client.retain(
    bank_id="asset-fl-3",
    content=transcript,                    # "Suresh (2026-11-14T09:12:00+05:30): ..."
    context="repair_session",
    document_id="asset:fl-3:repair:2026-11-14:suresh",
    tags=["symptom:jam_at_startup", "failure_class:sensor_drift", "outcome:confirmed_fix"],
    metadata={"asset": "Filling Machine", "technician": "Suresh"},
)
```

## Retain extracts facts, not chunks

We did not want a pile of transcripts. Hindsight processes each retained document into typed memories and linked entities — `world` facts ("the star-wheel sensor gap should be 1.2 mm"), `experience` facts ("Suresh adjusted the gap from 2.5 mm to 1.2 mm and the jam cleared") and consolidated `observation` results.

That structure shows up in the UI as an evidence ledger. Every row carries the technician, the date, the outcome type and a `hindsight` badge. When a new technician reads "check the star-wheel sensor gap first", they can see it came from three confirmed repairs in February, June and November 2026 — not from a language model's imagination.

## Recall is four searches, not one

A question to Veteran goes through Hindsight's `recall()`, which runs four retrieval strategies in parallel — semantic similarity, keyword search, graph traversal through linked entities, and temporal search — then fuses and reranks them. Different questions need different arms:

- *"What did Suresh do when the Air Compressor overheated last summer?"* needs temporal retrieval.
- *"Who fixed the Filling Machine startup jams and how many times?"* needs facts linked to a machine, a person and dates.
- *"Can I reset the PLC when the filling machine jams?"* needs the superseding rule, not the older note.

Because the graph links entities, two facts that were never stored in the same document can still answer a question together. And because the API returns typed memories with context, metadata and timestamps, the UI can cite them instead of dumping a blob.

## Observations turn repeats into beliefs

This is the part a plain vector store cannot do. The filling machine's startup jam was fixed three times over nine months. Instead of three near-identical chunks competing for the top of a search, the belief is consolidated: **star-wheel sensor gap drift, confirmed ×3**, with the evidence quotes and the history attached.

When a technician clicks "That worked", a new experience fact is retained and the proof count goes from ×3 to ×4. When someone clicks "It failed", that is retained too, so the agent can steer away from an approach that already disappointed. The observation is refined rather than overwritten — a belief with receipts.

![Machine Memory belief ledger](REPLACE_WITH_04-memory.png)
*The belief ledger: proof counts, quotes, first seen / last confirmed and the superseded advice kept below.*

## Contradictions should be superseded, not deleted

The old "reset the PLC" note is still in memory. Deleting it would erase how the team learned the rule; treating it as current would make the agent dangerous. Hindsight observations keep the newest confirmed outcome as the active belief while preserving the older advice as history.

That is why our answer to "Can I reset the PLC?" says **"Do NOT reset the PLC first — it wipes the fault log"** with a citation, and why the Machine Memory tab shows the old note folded away under "Superseded advice kept in history". The contradiction became a feature instead of noise.

## Memory is written back, not just read

Veteran is not read-only memory. Two paths write back into Hindsight:

1. **Exit Interview.** The agent detects failure modes with no confirmed memory on a machine and turns them into targeted questions for the retiring expert. When Suresh answers one in the app, the answer is retained as a verified fact, a new observation appears, and the machine's handover risk drops from **71% to 64%** live. The same question that was previously abstained now returns a cited answer.
2. **Outcome feedback.** "That worked" and "It failed" are retained as experience facts. The proof count and the risk calculation update, so the memory keeps improving after the expert has left.

The Knowledge Risk Radar is computed directly from that memory: single-technician dependency, coverage of critical failure modes, staleness and missing modes. Memory stops being a chatbot feature and becomes a management number — ₹31,950 per hour of downtime exposure for the filling machine at 71% risk.

![Knowledge Risk Radar](REPLACE_WITH_03-risk.png)
*Answering one gap question retains verified memory and drops handover risk from 71% to 64% live.*

## What we learned (including what did not work)

- **Semantic recall noise is real.** Ask about a failure mode nobody ever recorded, and `recall()` still returns the eight closest memories — which pushed a known class to the top. We added a conservative guard: if the class with the strongest keyword match has zero confirmed memories on this asset, abstain and file a gap. That is the difference between 4/4 correct abstentions and 0/4 on our golden set.
- **A rebuildable local read model earns its place.** Live Hindsight recall takes roughly 1.7–2.0 seconds. We mirror the corpus locally for deterministic risk analytics, the evaluation harness and offline fallback, while Hindsight stays the source of truth. The UI tells you when it is on the mirror.
- **Consolidation is eventually consistent.** For a demo you must seed early and poll, or the observation you want to show has not been written yet. The chat UX teaches you patience.
- **Honest limits:** our 20-question golden set is curated for this three-machine corpus, not a public benchmark. The deployed serverless demo keeps short-lived runtime feedback in `/tmp`. Hindsight's observation model handles our contradictions well, but a noisy transcript still needs a clean extraction mission.

## Try it

Veteran is live at [veteran-hindsight.vercel.app](https://veteran-hindsight.vercel.app) — ask the Filling Machine about a startup jam, then ask about fill-volume drift and watch it refuse to guess. The source is on [GitHub](https://github.com/Abhiram-000/veteran).

Memory is not a search index. With Hindsight it can be a living record of what a machine's best technician knew, which rule is current today, and what the next technician still needs to ask.

*Live demo: [veteran-hindsight.vercel.app](https://veteran-hindsight.vercel.app) · [Repo](https://github.com/Abhiram-000/veteran) · [Hindsight docs](https://hindsight.vectorize.io/) · [Hindsight on GitHub](https://github.com/vectorize-io/hindsight) · [What is agent memory?](https://vectorize.io/what-is-agent-memory)*
