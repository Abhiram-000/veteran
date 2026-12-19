# Veteran Design System

Source of truth for the Veteran web app. Generated with the `ui-ux-pro-max`, `frontend-design`, `ui-ux-kit`, `spacing-skill` and `motion-ref` skills; implementation lives in `frontend/src/styles.css` and `frontend/src/ui.tsx`.

## Concept

**The service docket.** Veteran is an industrial maintenance tool, so the interface is modelled on the physical artefacts of a plant floor: the machine nameplate, the stamped service docket, the ruled paper log, and the safety-orange mark of a hazard tag.

- **Surface profile:** dashboard / app hybrid for plant managers and technicians.
- **Space Read:** app dashboard · balanced · STEP 8 · DENSITY 6 · RIGOR 8 · one 8px spacing scale, cards separated by surface contrast, dense data rows in mono.
- **Palette strategy:** Restrained — warm steel-paper neutrals carry 60%, raised paper surfaces 30%, safety orange ≤10% used only for primary action, active tab underline, and the hazard arc.

## Colors (tokens in `:root`)

| Token | Value | Role |
|---|---|---|
| `--canvas` | `#e9eae3` | Warm steel-paper page background (32px blueprint grid at 4.5% ink) |
| `--surface` | `#fbfbf7` | Cards, dockets, inputs |
| `--surface-2` | `#f1f1ea` | Secondary wells, ghost rows |
| `--ink` | `#14201c` | Primary text, primary button fill (contrast 16.15:1 on surface) |
| `--ink-2` | `#2f3d37` | Secondary text |
| `--muted` | `#55645d` | Support text (6.01:1 on surface, 5.15:1 on canvas) |
| `--line` / `--line-strong` | `#d4d7cd` / `#b0b8ac` | Dividers and input outlines |
| `--accent` / `--accent-deep` / `--accent-soft` | `#e2571f` / `#a8380d` / `#fbe9db` | Safety orange: primary accent, text-safe tone (6.25:1), soft callout fills |
| `--confirm` / `--confirm-soft` | `#146a4b` / `#e2f2ea` | Confirmed fix, grounded stamp, risk drop |
| `--danger` / `--danger-soft` | `#ad2a1f` / `#f9e4e0` | High risk, failed fixes, errors |
| `--warn` / `--warn-soft` | `#8a5a05` / `#fbf0d6` | Abstained, thin evidence, warnings |
| `--steel` / `--steel-2` | `#17231e` / `#1f2f28` | Nameplate masthead and Risk Radar instrument panel |
| `--steel-text` / `--steel-muted` | `#edf0e8` / `#9fb0a6` | Text on steel (14.07:1 / 7.13:1) |

All body/support pairs pass WCAG AA ≥ 4.5:1 (verified numerically in the session log).

## Typography

- **UI / body:** IBM Plex Sans (400/500/600/700) — industrial heritage, high legibility, not Inter.
- **Data / machine identifiers / labels:** IBM Plex Mono (400/500/600) — only where the content is genuinely machine data: risk scores, dates, IDs, formula, status lamps. Never used as decorative eyebrows.
- **Scale:** view H1 26px/1.15 (−0.02em), section 15–16px/700, ledger body 19px/1.55 (answers), body 14px, small 12.5px, micro 11px mono labels. No body text below 16px for prose; 13–14px only in dense ledger rows.

## Layout

- App shell: dark nameplate masthead → machine context strip → tab bar (Ask the Veteran · Machine Memory · Risk Radar · Evaluation) → view.
- Max width 1240px; 24px gutters desktop, 16px mobile.
- **Ask** uses a service-docket composition: the answer is a ruled paper docket with a rotated stamp (`Grounded` / `Abstained`), confidence meter, answer text, follow-up callout and outcome buttons. Below it: differential hypotheses + reasoning trace (side stack) and an evidence ledger with date gutter.
- **Machine Memory:** stat tiles → belief ledger cards with proof stamps and superseded history → chronological service records.
- **Risk Radar:** dark instrument panel (SVG ring gauge + KPIs + formula) beside the Exit Interview card; Band handover room and fleet table below.
- **Evaluation:** stat tiles, per-question table with pass/fail stamps.

## Components

Buttons (`btn`, `btn-primary` ink fill, `btn-outline`, `btn-confirm` green, `btn-quiet`), stamps (`good|bad|warn|ink|muted`), confidence meter, hypothesis bars, evidence entries, proof stamps, risk gauge, gap selector buttons, risk-drop readout, band log, fleet table, error banner, loading docket skeleton, empty states, inline callouts. All interactive elements have hover, active, disabled and `:focus-visible` states and ≥44px targets.

## Motion

- One orchestrated entrance per result: the docket slides/fades in (260ms, cubic-bezier(0.2, 0.7, 0.2, 1)); the stamp lands with a short spring scale (260ms delay 80ms); bars grow from zero with `transform: scaleX` (480–500ms).
- Loading skeleton shimmer communicates progress; spinner for the Ask action.
- Only `transform` and `opacity` animate. `prefers-reduced-motion: reduce` disables all durations.
- Hover/active transitions are 120–160ms; no ambient animation.

## Accessibility & UX rules applied

- Keyboard: tabs are arrow-navigable (`ArrowLeft`/`ArrowRight`), `Ctrl/Cmd + Enter` submits a question, visible focus rings via `:focus-visible` (orange outline, 2px offset).
- Labels are visible above inputs or `sr-only`; placeholders are never the only label. Buttons show working verbs ("Saving to memory…", "Consulting memory…").
- Empty, loading and error states are explicit and actionable (error banner includes Reload).
- Responsive at 390px, 768px, 1440px; no horizontal overflow measured at 390px (`scrollWidth 375 ≤ innerWidth 390`).
- No emoji as icons; inline SVG icon set in `ui.tsx`. No gradients on text, no glass, no card-in-card nesting, no side-stripe accents.

## Adversarial check (summary)

- *Concept test:* palette + docket + stamp + nameplate are specific to a plant-floor maintenance ledger; not a generic dark SaaS dashboard.
- *Weakest part fixed during review:* Risk Radar stamp stretched full-width in the flex column and the panel had dead space — pinned the stamp left and added the risk formula footer.
- *Known limitation:* Google Fonts loads over the network; the stack falls back to Segoe UI / system sans and system mono when offline.
