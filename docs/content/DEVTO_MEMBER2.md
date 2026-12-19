---
title: Why Our Maintenance Copilot Says "I Don't Know" — And Why That's the Feature
published: false
description: How we made a Hindsight-powered maintenance agent abstain on unseen faults, calibrate its hypotheses, and verify every cloud-written answer against memory.
tags: ai, agents, llm, python
cover_image: REPLACE_WITH_02-answer.png
canonical_url:
---

A new technician walks up to the filling machine and types one question: *"The fill volume is drifting down across the shift. What calibration offset should I use?"*

A generic LLM will answer instantly. It will suggest a plausible offset, a procedure, maybe a tolerance — all invented. In a factory, that confident wrong number costs downtime, wasted product, or worse.

Our agent's answer was different: *"I don't know — this isn't in Filling Machine's memory yet, and I won't guess. I've logged it as an Open Question for Suresh."*

That sentence was the hardest thing we built. The team I work with built **Veteran**, a memory-first maintenance copilot on [Hindsight](https://hindsight.vectorize.io/). The idea: the retiring technician, Suresh, simply talks about his 31 years of repairs; Hindsight stores it as structured memory per machine; a new technician asks in plain language and gets the veteran's own fix, with citations. I worked on the reasoning layer — the part that decides when the agent is allowed to speak, what it thinks is likely, and when the only honest answer is "I don't know."

## The easy part is answering

It helps to see what Hindsight gives us before reasoning starts. We keep one isolated memory bank per machine (`asset-fl-3`, `asset-im-4`, `asset-ac-2`) and configure each bank with a `retain_mission` (extract measurements, diagnostic steps, fixes, safety rules, technician, date, outcome), an `observations_mission` (merge repeated fixes into durable beliefs with proof counts; supersede contradictory advice but keep the history) and a `reflect_mission` (answer as that machine's veteran master, cite the technician and date).

When a question arrives, Hindsight's `recall()` runs semantic, BM25 keyword, graph and temporal retrieval in parallel and returns typed memories — `experience`, `world` and consolidated `observation` results. For a startup jam it returns three confirmed star-wheel sensor gap fixes from Suresh, a safety rule, and the old "reset the PLC" note that the newer confirmed rule explicitly supersedes.

A model can turn that into fluent prose. The question is whether it should.

## Where confidence comes from

Before answering, the pipeline grades evidence and builds a differential:

- **Evidence grading** — recalled memories are scored by outcome type, proof count, recency, keyword overlap and agreement with the question.
- **Hypotheses** — an 11-class failure taxonomy is scored from keyword hits, evidence hits, confirmed-memory counts and a **Beta–Binomial outcome ledger** (`α = 1 + confirmed`, `β = 1 + failed`), then softmaxed into probabilities.
- **One best question** — when two hypotheses are close, the agent asks the single taxonomy question for the rival class instead of a list of six.

The core of the decision is small enough to keep in one function:

```python
def diagnose(query, memory, asset_id=None):
    aid = resolve_asset(query, asset_id)
    evidence, backend = memory.recall(aid, query)
    ranked = _class_ranking(query, aid, evidence, memory)  # keyword + evidence + Beta prior -> softmax
    top_cls, top_post, top_info = ranked[0]
    abstained = top_info["confirmed"] == 0                 # never guess an unrecorded fault
    answer = None if abstained else _compose_answer(aid, top_cls, query, memory)
    return Diagnosis(...)
```

The UI shows the output as a service docket with a confidence meter, a `GROUNDED` or `ABSTAINED` stamp, the probability bars, and an evidence ledger where every row carries the technician, the date and the memory source.

## The hard part: choosing to abstain

An abstention rule that only checks the highest-scoring class is not enough. Our first version asked Hindsight for eight similar memories and ranked classes from them. Ask about an unrecorded fault — fill-volume calibration drift — and semantic recall still returns the closest thing it can find: eight star-wheel sensor memories. Those evidence hits were enough to push the known class to the top. The agent answered confidently from the wrong memory.

The fix was a second, conservative guard. If **the class with the strongest keyword match has zero confirmed memories on this asset**, the symptom might be something nobody has ever recorded here, no matter what semantic neighbors recall returns. So we abstain and file the gap for the Exit Interview. The same question that used to get a confident wrong answer now says "I don't know," logs an Open Question, and points the technician to the Risk Radar.

On our 20-question golden set, that rule is the difference between 4/4 correct abstentions and 0/4.

## Trust the cloud model? Verify it

We wanted the final answer to sound like a senior technician, so the grounded draft is sent to a cloud LLM (Arena's `claude-sonnet-5-5`) to phrase. But we never accept that prose unchecked. A deterministic grounding verifier rejects a cloud answer if:

- any decimal measurement in it does not exist in the retrieved evidence (no invented `1.8 mm`),
- a safety or do-not rule from the evidence is missing (`lockout/tagout`, `do not reset`, `fault log`),
- it preserves less than 60% of the content words of the latest confirmed memory, or
- it is too short, too long, or a refusal.

Fail any check and the agent returns the deterministic grounded draft instead. The reasoning trace says which path was taken. In practice the cloud answer passes most of the time — live evaluation with Hindsight Cloud and the cloud LLM is **20/20**, with 16/16 grounded answers, 4/4 correct abstentions and 100% citation coverage — and when it doesn't, the fallback is invisible to the technician but visible to us.

![Risk Radar and Exit Interview](REPLACE_WITH_03-risk.png)
*The Risk Radar turns gaps into a handover score. Answering one gap question retains a new verified memory and drops the score from 71% to 64% live.*

## What I learned

- **Abstention feels worse in a demo and earns more trust than any confident answer.** The blank "I don't know" card is the moment people lean in.
- **Memory needs a willingness to contradict itself.** Keeping the old "reset the PLC" note in history instead of deleting it made the system worth trusting. Hindsight's observation model is built for exactly that.
- **Cloud prose needs a deterministic gate.** The grounding verifier is maybe 40 lines of code and removes an entire class of "the model made up a number" failures.
- **Honest limits:** our golden set is curated for the demo corpus (3 machines, 19 seed sessions, 20 questions) rather than a public benchmark; Hindsight consolidation is eventually consistent; and the deployed serverless demo stores short-lived runtime feedback in `/tmp`. None of that changes the core design, but we say it out loud.

Veteran is small enough to try in a browser. Ask the filling machine about a startup jam and watch the cited answer, the 98% confidence and the evidence cards. Then ask about fill-volume drift and watch it refuse to guess.

![Cited answer with evidence cards from Hindsight Cloud](REPLACE_WITH_02-answer.png)
*Every answer links back to recalled Hindsight memories: technician, date, outcome.*

*Live demo: [veteran-hindsight.vercel.app](https://veteran-hindsight.vercel.app) · [Repo](https://github.com/Abhiram-000/veteran) · [Hindsight docs](https://hindsight.vectorize.io/) · [Hindsight on GitHub](https://github.com/vectorize-io/hindsight) · [What is agent memory?](https://vectorize.io/what-is-agent-memory)*
