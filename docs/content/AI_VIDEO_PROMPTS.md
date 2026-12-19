# Veteran — AI video generation prompts (Veo 3 / Sora 2 / Kling / Runway)

> **What counts for submission:** the Content Guide asks for a **2–5 min screen recording + voiceover** of the real app on YouTube. Use the AI-generated scene as an optional 10–15 s intro hook or for social clips — never as a replacement for the real screen demo (see `VIDEO_SCRIPT.md`).
> **Avoid the event name** in every published title, caption, video and description.

## Prompt order that works across models
`[Subject] + [Action] + [Camera / lens] + [Lighting / mood] + [Style / film stock] + [Technical specs]`
Put the subject and action first; camera and lighting after. Specify negative constraints at the end.

---

## 1. The hero trailer — "The Last Shift" (five 6–8 s shots, stitch in edit)

Common settings for every shot: **16:9, cinematic, 24 fps, 4K, ARRI Alexa look, anamorphic 35mm, shallow depth of field, warm tungsten industrial lighting with amber highlights and cool teal shadows, subtle film grain, realistic Indian factory, no on-screen text, no watermarks, no extra fingers.**

### Shot 1 — The last shift (7 s)
> A 60-year-old Indian maintenance technician with grey hair, weathered hands and a worn navy-blue uniform with orange safety stripes stands alone on a dim pre-dawn factory floor, gently resting one palm on the steel nameplate of a bottling line filling machine. Dust floats in a shaft of warm tungsten light, a thin wisp of pneumatic steam rises, rows of packaging machines recede into darkness. He looks at the machine like an old friend. Slow low-angle dolly in, wide 24mm lens, orange safety light accents reflecting in the metal, cinematic film grain, 24fps, 4K, 16:9, no text.

### Shot 2 — The hidden memory (6 s)
> Extreme macro close-up of the same weathered hand sliding a feeler gauge into a small star-wheel sensor gap on the stainless machine. As his fingers move, delicate glowing amber lines like an engineering blueprint and a memory graph bloom across the metal surface, tiny nodes of light connecting to faint outlines of dates, gauge measurements and tool silhouettes floating in the air above the machine. Slow orbit right, 85mm macro lens, shallow focus, warm amber glow on brushed steel, dark background, cinematic, realistic, 24fps, 4K, 16:9, no readable text.

### Shot 3 — The empty nameplate (6 s)
> Next morning, cool blue-grey dawn light. A young Indian technician in a new clean uniform stands nervous in front of the same filling machine, holding a smartphone with a simple light-coloured chat screen. A small red warning beacon blinks on the machine; the conveyor is stopped. A blank paper note is taped to the machine where the veteran's name used to be. Slow push-in, medium-wide 35mm lens, teal shadows with a single warm practical light, cinematic realism, 24fps, 4K, 16:9, no readable text.

### Shot 4 — The Veteran answers (7 s)
> Over-the-shoulder close-up of the young technician reading his smartphone: a clean warm-white "service report" card on screen with a green stamp-like label, a glowing confidence bar, and short lines of cited text; soft amber light spills from the screen onto his face and the machine beside him. His eyes widen with relief. He glances up as the red beacon clicks to a calm green and the conveyor starts moving again. Gentle push-in, 50mm lens, shallow depth of field, warm screen glow against cool factory teal, cinematic, realistic, 24fps, 4K, 16:9, no readable text.

### Shot 5 — Risk drops (6 s)
> Wide shot of an industrial control-room wall in a clean modern factory; a huge circular orange-red gauge neon ring shows 71%, then a stream of warm amber particles flows from the left into the ring and the glowing arc unwinds clockwise to 64%, shifting to calm green; the surrounding steel panels are polished and realistic with soft reflections. Slow pull-back, 28mm lens, cinematic teal-and-amber colour grade, dramatic practical lighting, 24fps, 4K, 16:9, no readable numbers or text (number added in edit).

### Shot 6 — The handover (7 s)
> Poetic split composition on the factory floor: on the left the retiring veteran with 31 years in his eyes stands in warm golden light; on the right the young technician stands in cool teal light in front of the same humming filling machine. A single thin thread of glowing amber light connects the veteran's hand to the young technician's hand, looping through the machine between them. Camera rises gently upward, 35mm anamorphic, warm-versus-cool colour contrast, dust motes in light, cinematic, emotional, realistic, 24fps, 4K, 16:9, no text. Leave negative space at the top for the title "VETERAN".

### One-shot condensed prompt (10–15 s, if you only generate one clip)
> A 60-year-old Indian veteran technician in a worn navy uniform touches the steel nameplate of a bottling-line filling machine in a dim pre-dawn factory floor; glowing amber blueprint lines bloom from his hand across the machine. Cut on motion to a young technician in the same spot the next morning holding a phone glowing warm white; the red machine beacon turns green; a glowing ring of light behind them shifts from orange to calm green. Final wide image: the old and young technician facing each other across the machine, connected by a thin thread of amber light. Anamorphic 35mm, slow controlled camera moves, warm tungsten + teal palette, film grain, cinematic realism, 24fps, 4K, 16:9, no text, no logos.

### Negative prompt (append to every generation)
> text, captions, subtitles, logos, watermarks, cartoon, anime, distorted hands, extra fingers, melted faces, oversaturated neon purple, cyberpunk, sci-fi space, glossy plastic UI, camera shake, rapid cuts, flicker, low resolution.

---

## 2. The explainer prompt — so anyone understands it in 60 seconds

Use with an AI video tool that supports narration, or build with screen images + a voiceover. **No jargon, no event name.**

> A 70-second cinematic explainer film with calm Indian-English male voiceover and warm, clean motion-graphic style. Palette: warm steel-paper off-white, deep petrol green, safety orange accents. Beat 1 (0–10 s): quiet factory floor at dawn, an older technician stands by a filling machine; VO: "This factory runs because of one man. He has fixed this machine for thirty-one years." Beat 2 (10–22 s): close-ups of his notebook-free, unwritten knowledge — a feeler gauge, a glance at a gauge, a hand tightening a locknut; VO: "None of it is written down. In 90 days, he retires." Beat 3 (22–35 s): a young technician stares at a stopped machine and a red 71% gauge; VO: "A new technician starts every breakdown from zero. Knowledge leaves when the expert does." Beat 4 (35–50 s): sleek light interface appears — a question typed, a cited answer card with a green stamp, evidence lines, a 98% confidence bar; VO: "Veteran is a memory-first maintenance copilot built on Hindsight. The expert simply talks; every repair becomes a cited, searchable memory. Ask a question and it answers with the technician, the date and the exact fix." Beat 5 (50–62 s): a missing-knowledge card turns into a question in a handover room, the expert types an answer, the risk gauge arcs down from 71% to 64%; VO: "It even interviews the retiring expert about what it doesn't know — before they walk out the door." Beat 6 (62–70 s): old and young technician hands framed over a warm machine, title card: "VETERAN — Your plant's memory never retires." Soft ambient music, no people talking to camera, clean modern motion graphics mixed with realistic factory footage, 16:9, 4K, 24fps.

---

## 3. Thumbnail prompt (Nano Banana / image model, 16:9)
> Viral 16:9 tech YouTube thumbnail, photorealistic: left side a 60-year-old Indian factory technician in navy coveralls, warm gold light, right side a young technician in a clean uniform under cool teal light, both beside a stainless steel filling machine; between them a glowing amber thread shaped like a circuit connecting an old steel nameplate to a smartphone showing a clean off-white service card with a green "GROUNDED" stamp. Centered bold condensed sans-serif text: "VETERAN". Small corner text: "71% → 64%". High contrast, readable at small size, warm tungsten vs teal palette, subtle film grain, no other text, no logos.

If the image model garbles small text, generate it with only "VETERAN" and add the rest in Canva/Figma.

## 4. YouTube metadata
- **Title options:** `The 30-year technician retired. We taught an AI to keep what he knew.` / `This AI interviews your retiring expert before they leave` / `Veteran — the memory-first maintenance copilot (Hindsight + cloud AI)`
- **Description:** 2–3 lines about the problem + what Veteran does + repo `https://github.com/Abhiram-000/veteran` + Hindsight links (`https://hindsight.vectorize.io/`, `https://github.com/vectorize-io/hindsight`, `https://vectorize.io/what-is-agent-memory`). No event name.
- **Tags:** agent memory, Hindsight, maintenance copilot, AI agents, knowledge management, industrial AI, FastAPI, React.
