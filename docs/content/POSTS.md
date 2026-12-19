# Veteran — ready-to-post content for every platform

**Live demo:** https://veteran-hindsight.vercel.app
**Repo:** https://github.com/Abhiram-000/veteran

Rules for every platform: **never mention the event name anywhere** · English · public · your own account per member.

---

## 1) Dev.to — article (each member publishes their own)

- **Title:** `The 30-Year Technician Retired. We Taught an AI to Keep What He Knew.`
- **Tags:** `ai, agents, memory, python`
- **Canonical URL:** (leave empty on the first publish; use it if you cross-post)
- **Cover image:** `docs/screenshots/02-answer.png`
- **Body:** paste the full text of `docs/content/ARTICLE.md` (1,497 words).
- **Insert inside the body:**
  - after the intro quote → `![Veteran answer](docs/screenshots/02-answer.png)`
  - in "The Risk Radar and the Exit Interview" → `![Risk Radar](docs/screenshots/03-risk.png)`
  - in "What is next" → `![Industry packs](docs/screenshots/07-packs.png)`
- Publish → **Public** → copy the article URL.
- **Live demo link is already inside the article footer.**

**If you write a short intro line for your own post, use:**
> I built Veteran — a memory-first maintenance copilot on Hindsight. Try it live: https://veteran-hindsight.vercel.app

---

## 2) Substack — article version (each member, or team lead cross-post)

- **Title:** `The 30-Year Technician Retired. We Taught an AI to Keep What He Knew.`
- **Subtitle:** `A memory-first maintenance copilot on Hindsight that cites the retiring technician, abstains when it doesn't know, and interviews the expert before they leave.`
- **Body:** paste the full text of `docs/content/ARTICLE.md` (1,497 words). Add screenshots from `docs/screenshots/`.
- **Settings:** Public (free post, no paywall) → Publish → copy URL.
- The article already ends with: *Live demo: https://veteran-hindsight.vercel.app · Hindsight docs · Hindsight GitHub · What is agent memory?*

### Same body works for Medium / Hashnode / LinkedIn Articles
- Title + subtitle same as Substack. Public. Add `https://veteran-hindsight.vercel.app` in the first paragraph if the footer gets cut: "Try the live demo at https://veteran-hindsight.vercel.app".

---

## 3) LinkedIn — feed post (each member posts their own, from own profile)

**Exact main post (718 characters — under 800):**
```
A factory's best technician just retired. 31 years of fixes went with him.

We built Veteran: a memory-first maintenance copilot on Hindsight.

Before: "the filling machine jams at startup" → a generic checklist.
After: it answers with Suresh's own three confirmed fixes, dated citations, and a safety rule — and abstains when memory has never seen the fault.

It then scores handover risk per machine and interviews the retiring expert about the gaps. The risk score drops 71% → 64% live when his answer is saved.

Stack: Hindsight Cloud · cloud LLM · FastAPI · React · Band
Live demo: https://veteran-hindsight.vercel.app
Code: https://github.com/Abhiram-000/veteran

#AIAgents #Hindsight #AgentMemory #AIMemory #LLM
```

**First comment:**
```
Full write-up: <YOUR ARTICLE URL>
```

**Second comment:**
```
Here's a link to Hindsight if you want to check it out: https://github.com/vectorize-io/hindsight
```

*(If `@Code.in` autocompletes, add it in the first comment: "Written with @Code.in".)*
After posting: **… → Copy link to post** → send the URL to the team leader.

---

## 4) X / Twitter (optional, same member can post)

**Single post (under 280 chars):**
```
A factory's best technician retired. 31 years of fixes left with him.

We built Veteran: a memory-first maintenance copilot on Hindsight.

Before: generic checklist.
After: his own 3 confirmed fixes, cited — risk drops 71% → 64% live.

https://veteran-hindsight.vercel.app
```

**Reply 1:**
```
Full write-up: <YOUR ARTICLE URL>
```

**Reply 2 (optional):**
```
Code: https://github.com/Abhiram-000/veteran — Hindsight memory + a cloud LLM grounded to the evidence.
```

---

## 5) Reddit — Link post (each member picks ONE: r/llmdevs, r/sideproject, r/aiagents, r/aimemory)

- **Post type:** Link post
- **Title:**
```
The 30-year technician retired. We taught an AI to keep what he knew.
```
- **URL:** your published article URL

**First comment after posting:**
```
Live demo: https://veteran-hindsight.vercel.app
Built with Hindsight memory — retain/recall plus consolidated observations with proof counts — and a cloud LLM whose answer is checked against the retrieved memories. It answers with technician + date citations, abstains on unseen faults, and scores handover risk per machine.
Repo: https://github.com/Abhiram-000/veteran
```
Copy the Reddit thread URL → send it to the team leader.

---

## 6) YouTube — one per team (public, 2–5 min)

- **Title:** `The 30-year technician retired. We taught an AI to keep what he knew.`
- **Description (exact):**
```
A small factory's filling machine has run for 31 years because one technician, Suresh, knows every fix. In 90 days he retires — and none of it is written down. Veteran is a memory-first maintenance copilot built on Hindsight: the expert talks, every repair becomes cited memory, new technicians get grounded answers with technician + date, and the agent interviews the expert about missing knowledge before it walks out the door.

Try it live: https://veteran-hindsight.vercel.app
Code: https://github.com/Abhiram-000/veteran
Hindsight: https://github.com/vectorize-io/hindsight
Docs: https://hindsight.vectorize.io/
What is agent memory: https://vectorize.io/what-is-agent-memory

Chapters:
0:00 The problem
0:25 Ask the Veteran — cited answer from Hindsight + cloud-phrased answer
1:00 Honest abstention on an unrecorded fault
1:20 Machine Memory — proof counts and superseded advice
1:45 Knowledge Risk Radar + Exit Interview (71% → 64% live) + Band
2:15 Outcome learning ("That worked" → proof 3× → 4×)
2:30 Industry Packs — one engine, every sub-industry
2:40 Evaluation 20/20 + stack
```
- **Tags:** `AI agents, Hindsight, agent memory, maintenance copilot, industrial AI, knowledge management, FastAPI, React`
- **Visibility:** Public → thumbnail via `docs/content/AI_VIDEO_PROMPTS.md` → copy watch URL.

---

## 7) Optional extras (extra reach, not required)

**Hacker News (Show HN):**
- Title: `Show HN: Veteran – a memory-first maintenance copilot on Hindsight`
- URL: your published article URL
- First comment: `Live demo: https://veteran-hindsight.vercel.app — repo: https://github.com/Abhiram-000/veteran. Happy to answer questions about the Hindsight memory design or the abstention rules.`

**Bluesky / Threads / Instagram caption:**
```
A factory's best technician retired — 31 years of fixes went with him.

We built Veteran: a memory-first maintenance copilot on Hindsight. It cites the expert's own confirmed fixes and drops handover risk 71% → 64% when he answers what it didn't know.

Live: https://veteran-hindsight.vercel.app
#AIAgents #Hindsight #AgentMemory
```

**Hindsight Community Slack:** share repo + live link + article + a short note on the banks/observations design.

---

## What the team leader puts in the Final Submission Form
| Field | Value |
|---|---|
| GitHub Repository | `https://github.com/Abhiram-000/veteran` |
| Social Media Post on LinkedIn | team lead's LinkedIn post URL |
| Article link | team lead's article URL |
| Video Link | YouTube watch URL |
| Reddit Post Link | Reddit thread URL |
| FEEDBACK | copy from `docs/SUBMISSION.md` |
