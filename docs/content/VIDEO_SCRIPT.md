# Veteran — 3-minute demo video script (screen recording + voiceover)

**Before recording**
- Start the app: `.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000` → open http://127.0.0.1:8000 (full screen, browser zoom 110%, notifications off, font big enough to read).
- Start with the clean seed state: remove `data/local_memories.json data/ledger.json data/band_log.jsonl` if you previously tested, and restart the server (Hindsight Cloud still has the 19 seed docs). Do NOT click "That worked" or submit an interview before recording if you want the clean risk drop — or accept the updated numbers and narrate them accurately.
- Have the Band desktop app open on the handover room (`29b7b56a-def6-44df-873a-d6de64e1b572`) in another window so you can cut to it.
- Record with OBS/Loom at 1080p. Practice once.

---

## Script (~2 min 45 s)

### 0:00–0:30 — Intro & problem
*Screen: app home / Ask the Veteran tab.*
> "This is Suresh. He's kept this factory's machines running for 31 years — the filler, the injection molder, the compressor. In 90 days he retires, and almost nothing he knows is written down. We built Veteran to make sure his memory does not leave with him. It's a memory-first maintenance copilot built on Hindsight."

### 0:30–1:05 — The answer (memory at work)
*Action: click the sample chip "filling machine keeps jamming at startup. What should I check first?" Wait ~2 s for the answer.*
> "A new technician asks what any new technician would ask. Without memory, an LLM gives a generic checklist. Veteran recalls this machine's own history from Hindsight Cloud: the star-wheel sensor gap — Suresh fixed it three times, in February, June and November 2026. It adds the hard rule: do not reset the PLC, it wipes the fault log. And safety first: lockout/tagout before opening the guard."
*Point at the evidence cards and the confidence bar.*
> "Every claim has an evidence card: technician, date, confirmed outcome. Confidence is 98%, and the differential panel shows sensor drift at 100% against mechanical wear and clogging — those probabilities are calibrated from a Beta outcome ledger, not invented by the prompt. The reasoning trace shows exactly how it got there."

### 1:05–1:25 — Honest abstention
*Action: click the chip "Filling Machine fill volume is drifting down across the shift. What offset?"*
> "Here's what matters more: when the memory has never seen this failure mode, it does not guess. It abstains — 'I don't know, I've logged it as an Open Question for Suresh' — and treats that as a knowledge gap."

### 1:25–1:55 — Risk Radar
*Action: click "Risk Radar & Exit Interview" tab.*
> "That gap becomes a management number. The Knowledge Risk Radar scores every machine on single-technician dependency, coverage, staleness and missing failure modes. Filling Machine is at 71% handover risk — 100% of its confirmed knowledge is held by Suresh, two failure modes have never been recorded, and the downtime exposure is ₹31,950 per hour. Molding Machine and Air Compressor are better, but Air Compressor still has an electrical gap."

### 1:55–2:25 — Exit Interview live
*Action: select the calibration-drift gap question, type an answer in the textarea, e.g. "Zero the load cell with an empty bottle, then set the offset to +2.4 g. Do not touch the pump stroke unless the offset is off by more than 1 g." Click "Save answer to memory".*
> "Now the agent interviews Suresh before he leaves. I'll answer as Suresh. The moment it's saved, it is retained as verified memory in Hindsight — watch the risk score drop from 71% to 64% live, and the gap list shrink. If I re-ask that drifting question now, it answers from Suresh's cited memory instead of abstaining."
*Action: go back to Ask tab, ask the drifting question again (type it) — show it now answers.*

### 2:25–2:45 — Band + outcome loop + close
*Action: back to Risk Radar; button "Send question to Band room"; cut to the Band desktop room showing the agent + user and the handover brief message.*
> "The handover lives in a Band AI room where the agent, the manager and the retiring expert share the same space. And every confirmed fix teaches it more: 'That worked' bumps the proof count and updates the priors; 'It failed' is remembered so it's never suggested again."
*Cut back to the Evaluation tab.*
> "On our 20-question golden set — direct recall, multi-hop, temporal and abstain cases — it scores 20 out of 20 with 100% citation coverage. Stack: Hindsight Cloud, FastAPI, React, Band. Everyone else built a chatbot that remembers; we built the agent that saves what's about to be forgotten."

---

## 5 title options (YouTube)
1. The 30-year technician retired. We taught an AI to keep what he knew.
2. This AI interviews your retiring expert before they leave
3. I built a memory-first maintenance agent with Hindsight
4. Your plant's memory never retires — Veteran demo
5. 71% of this factory's knowledge lives in one man. Watch the risk score drop.

## Thumbnail prompt (Nano Banana, 16:9)
"Bold 16:9 tech thumbnail: split screen. Left: silhouette of a senior factory technician (Suresh) standing beside a packaging line filler machine, warm amber light. Right: dark modern dashboard showing a red '71%' risk gauge dropping to '64%' green, and a chat bubble 'Check star-wheel sensor gap — Suresh · confirmed 3×'. Text overlay: 'YOUR PLANT'S MEMORY NEVER RETIRES'. High contrast, readable at small size, no extra logos."
