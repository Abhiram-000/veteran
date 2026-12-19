# Final Submission — copy/paste pack

Fill the Final Project Submission Form as **Team Leader only** (once per team):
https://forms.gle/7P6UU6i7Yje7wE8j9

Every team member fills the Profile Review Form:
https://forms.gle/oPr1ga2WYzjrmZzf9

Deadline: **December 19, 11:59 PM**. One submission per team. Only the team leader submits.

---

## Copy-paste answers

**Project title**
Veteran — Your plant's memory never retires

**Tagline**
The memory-first maintenance copilot that saves a retiring technician's 31 years of know-how before it walks out the door — with citations, calibrated confidence, a knowledge risk score, and proactive exit interviews.

**Short description (~120 words)**
Small factories depend on one veteran technician. When he retires, decades of diagnostic knowledge leave with him: 92% of organizations do not consistently capture retiring-staff knowledge, 42% of institutional knowledge is unique to one person, and 80% of repair time is diagnosis. Enterprise tools need AR, video, sensors and a CMMS — small shops have none of that. Veteran is a memory-first maintenance copilot built on Hindsight. The expert just talks; every repair becomes structured memory (symptom → measurement → diagnosis → fix → safety rule → date → outcome). A new technician asks a question and gets a cited answer from the machine's own history. It abstains instead of guessing on unseen faults, quantifies handover risk (bus-factor, coverage, staleness, ₹/hour exposure), and proactively interviews the retiring expert about the gaps — mirrored to a Band AI handover room — so the risk score drops live as knowledge is saved.

**How Hindsight is used**
- Three isolated per-machine memory banks (`asset-fl-3`, `asset-im-4`, `asset-ac-2`) created with custom `retain_mission`, `observations_mission`, `reflect_mission` and disposition (skepticism 4 / literalism 4 / empathy 2).
- 19 seed conversations retained via `retain()` with deterministic `document_id`, `context`, tags (`failure_class:*`, `outcome:*`, `severity:*`, `source:*`) and metadata; runtime expert answers and outcome feedback are retained back into Hindsight Cloud.
- Live `recall()` uses Hindsight's four-way retrieval (semantic + BM25 keyword + graph traversal + temporal) fused and reranked; evidence cards show the returned typed facts and observations, with source `hindsight`.
- Observation consolidation is visible: repeated star-wheel sensor fixes merge with a proof count; old "reset the PLC" advice (partial fix, Aug 2025) is superseded by the Nov 2026 confirmed rule and preserved as history.
- Anti-hallucination: if the leading failure class has no confirmed memory on that asset, the agent abstains and files an Open Question used by the Exit Interview.
- A rebuildable local read model mirrors the corpus for deterministic citations, risk analytics, offline fallback and evaluation.

**Key technical details**
FastAPI service (OpenAPI at /api/docs), React + Vite + TypeScript SPA, Pydantic v2 types, Beta-Binomial outcome ledger, expected-information-gain follow-up question, conservative abstention, claim-level grounding, request-id/timing middleware, 8 pytest tests, Dockerfile. Evaluation: 20-question golden set (direct, multi-hop, temporal, abstain) → 20/20 passed, 16/16 answerable, 4/4 correct abstentions, 100% citation coverage. Band AI 0.6.3 desktop installed and signed in; agent `abhiram258456/veteran` + handover room configured; "Send question to Band room" posts live messages.

**GitHub repository**
https://github.com/Abhiram-000/veteran

**Demo video (YouTube)**
<PASTE YOUTUBE URL AFTER RECORDING>

**Live demo / how to run**
Live: https://veteran-hindsight.vercel.app
Local: `./scripts/run.sh` → http://127.0.0.1:8000 (`.env` with `HINDSIGHT_API_KEY`; Hindsight Cloud already seeded with 19/19 docs). Offline fallback: `MEMORY_BACKEND=local LLM_BACKEND=local ./scripts/run.sh`.

**Team**
<PASTE TEAM NAME + MEMBER NAMES>

---

## Content deliverables tracker (Content Guide)

| Who | Deliverable | Status |
|---|---|---|
| Each member | Article on Dev.to / Medium / Hashnode / Substack / LinkedIn Articles — draft ready at `docs/content/ARTICLE.md` (no mention of the event, includes Hindsight GitHub + docs + Vectorize links) | Publish → paste URL |
| Each member | LinkedIn post — draft ready at `docs/content/LINKEDIN_POST.md`; article URL in first comment, Hindsight repo link in second comment | Publish → paste URL |
| Each member | Reddit link post (r/llmdevs, r/sideproject, r/aiagents or r/aimemory) | Publish → paste URL |
| Team | 2–5 min YouTube video — script + titles + thumbnail prompt in `docs/content/VIDEO_SCRIPT.md`; screenshots in `docs/screenshots/` | Record → upload → paste URL |

Required links in the article:
- https://github.com/vectorize-io/hindsight
- https://hindsight.vectorize.io/
- https://vectorize.io/what-is-agent-memory

**Hard rule:** never write the h-word (the event name) in the article, title, body, hashtags, social post, or video. We checked the drafts — clean.
