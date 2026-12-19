# Veteran — 3-minute demo video script (the required screen-recording)

**This is the video the Content Guide requires:** 2–5 min, 1080p, public on YouTube, screen recording + voiceover. For AI-generated cinematic intro/social prompts see `AI_VIDEO_PROMPTS.md`.
**Never say the event name** in the video, title or description.

## Before recording
- Start: `.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000` → open http://127.0.0.1:8000 full screen (browser zoom ~110%, notifications off).
- Clean seed state for the best risk drop: delete `data/local_memories.json data/ledger.json data/band_log.jsonl`, restart server (Hindsight Cloud still holds the 19 seed docs), and **don't** press "That worked" or submit the interview before recording. Initial risk = **71%** → after one exit-interview answer **64%**.
- Open Band desktop handover room in a second window for the cutaway.
- Record with OBS/Loom at 1080p, mic on. Record the same flow twice and pick the better one.

## Script (~2 min 50 s)

### 0:00–0:25 — Hook & problem
*Screen: the new Overview landing (home). Click **Ask the Veteran** → Filling Machine selected.*
> "This is a filling machine in a small factory. One technician, Suresh, has kept it running for 31 years. In 90 days he retires — and almost none of what he knows is written down. Every breakdown after that starts from zero. We built Veteran to make sure his memory doesn't leave with him — a memory-first maintenance copilot built on Hindsight."

### 0:25–1:00 — Ask the Veteran (memory + cloud AI at work)
*Click the chip "The filling machine keeps jamming at startup. What should I check first?" Wait ~2 s.*
> "A new technician asks what any new technician would ask. Without memory, an AI gives a generic checklist. Veteran recalls this machine's own history from Hindsight Cloud: check the star-wheel sensor gap first — Suresh fixed it three times, in February, June and November 2026. It adds the hard rule: do not reset the PLC, it wipes the fault log. And safety first: lockout/tagout before opening the guard. The answer is phrased by a cloud model — Arena's sonnet 5.5 — and only accepted after a grounding check against memory."
*Point at evidence ledger and confidence.*
> "Every claim has an evidence card from Hindsight: technician, date, outcome. Confidence is 98%, and the differential panel shows sensor drift at 100% against mechanical wear and clogging — calibrated from a Beta outcome ledger, not invented by the prompt. The reasoning trace shows exactly how it got there."

### 1:00–1:20 — Honest abstention
*Click the chip "The filling machine fill volume is drifting down across the shift. What offset?"*
> "When the memory has never seen a failure mode, it does not guess. It abstains — 'I don't know, logged as an open question for Suresh' — and treats that as a knowledge gap."

### 1:20–1:45 — Machine Memory
*Click "Machine Memory" tab.*
> "This is the machine's living memory. Repeated fixes are consolidated into beliefs with proof counts: star-wheel sensor drift is confirmed three times, with quotes from each date. Old advice — 'reset the PLC' from 2025 — is kept as superseded history, replaced by the newer confirmed rule. Below is the full service record timeline, including an exit-interview session and a safety rule."

### 1:45–2:15 — Risk Radar + Exit Interview
*Click "Risk Radar" tab.*
> "That gap becomes a management number. The Knowledge Risk Radar scores every machine on single-technician dependency, coverage, staleness and missing modes. The filling machine is at 71% handover risk — 100% of confirmed knowledge is held by Suresh, two failure modes were never recorded, and downtime exposure is ₹31,950 an hour."
*Select the calibration-drift gap, type an answer as Suresh, e.g. "Zero the load cell with an empty bottle, then set the offset to +2.4 g. Don't touch the pump stroke unless the offset is off by more than 1 g." Click "Save answer to memory".*
> "Now the agent interviews Suresh before he leaves. Watch the risk score drop from 71% to 64% the moment the answer is retained as verified memory in Hindsight — and the gap list shrink."
*Click "Send question to Band" — cut to Band desktop room showing the message.*
> "The handover brief and questions also post into a Band AI room where the agent, the manager and the retiring expert share the same space."

### 2:15–2:30 — It learns from outcomes
*Back to Ask tab — ask the same startup-jam question again or use the previous result, click "That worked".*
> "When a technician confirms a fix, that outcome is retained as an experience fact — the proof count goes from three to four and the priors update. A failed fix is remembered too, so it's never suggested again."

### 2:30–2:40 — Built for every sub-industry
*Click "Industry Packs" tab.*
> "The demo is packaging and filling, but that's just a data pack. Plastics, food, pharma, automotive, textiles, printing, facilities — same memory engine, same reasoning, same risk radar. Swap machines, failure modes and conversations; no code changes."

### 2:40–2:55 — Proof & close
*Click "Evaluation" tab.*
> "On a 20-question golden set — direct recall, multi-hop, temporal and abstain cases — it scores 20 out of 20 with 100% citation coverage, both with Hindsight live and offline. Stack: Hindsight Cloud for memory, Arena cloud model for phrasing, FastAPI and React, Band for handover. Everyone else built a chatbot that remembers; we built the agent that saves what's about to be forgotten."

## 5 title options (YouTube)
1. The 30-year technician retired. We taught an AI to keep what he knew.
2. This AI interviews your retiring expert before they leave
3. I built a memory-first maintenance agent with Hindsight
4. Your plant's memory never retires — Veteran demo
5. 71% of this factory's knowledge lives in one man. Watch the risk score drop.
