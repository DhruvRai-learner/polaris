# Polaris: Design system

Status: draft for owner approval. Direction comes from the owner's screenshot of the earlier Polaris (cream paper, forest green, sage, a serif headline) and from the old `reference.css` tokens. This file is the direction required before any screen is built.

**Design Read:** Reading this as a study-game web app for competitive-exam students, in a warm paper-and-forest-green editorial style, dial ENERGY 2 / RHYTHM 2 / MOTION 2.

## 1. Decisions and reasons

| Decision | Reason |
|---|---|
| Warm cream paper background, white-cream surfaces | Long reading sessions. The owner picked this look from the earlier build. |
| Forest green as the only core hue, sage as its tint | One calm identity. Matches the old `--green` and `--sage`. |
| Gold as the single accent, used only for level-ups and the mission marker | The accent lands because it is rare. Zero accent would be sterile. |
| Serif headings (Lora), sans body (DM Sans) | Serif gives the "study notebook" voice. Sans keeps dense data readable. Both were in the earlier build. |
| Four-point star (from the existing Polaris mark) as the mission and level marker | Polaris is the north star. It is the one repeated motif. Pending owner confirmation of the logo (PRD open question 3). |
| Text labels in the nav, no icon set in MVP | Icons add little over words here, and a library look is a slop tell. Add icons later only where a word is weak. |
| Warm dark theme, not blue-slate | The pasted palettes (indigo, sky, teal) belong to a different identity than the screenshot. Dark mode is derived from the forest hue instead. |

## 2. Colour tokens

The old build used `#7c8275` for small muted text. On the paper background that measures 3.50:1, below the 4.5:1 minimum for body text, so Polaris uses a darker muted. The pasted semantic greens and oranges also fail as text on cream, so each status has a fill colour and a darker text colour.

Contrast ratios below were computed with the WCAG formula on 2026-11-21.

### Light

| Token | Hex | Role | Contrast |
|---|---|---|---|
| `--paper` | `#f3f1e9` | page background | |
| `--surface` | `#fffef9` | cards, inputs | |
| `--sage` | `#e4e9dc` | tint, selected rows | |
| `--line` | `#dddcd0` | hairlines | |
| `--ink` | `#283e35` | primary text | 10.14 on paper, 11.36 on surface |
| `--muted` | `#5b6358` | secondary text | 5.51 on paper, 6.17 on surface, 5.04 on sage |
| `--green` | `#284f42` | primary action, links, focus ring | 8.12 on paper, 9.09 on surface |
| `--on-green` | `#fffef9` | text on green | 9.09 |
| `--gold` | `#caa56a` | accent fill, never text | 2.04 on paper (non-text only) |
| `--gold-text` | `#7a5a1e` | text beside the accent | 5.61 on paper |
| `--correct` / `--correct-text` | `#16a34a` / `#1c6b3b` | fill / text | text 5.77 on paper |
| `--wrong` / `--wrong-text` | `#dc2626` / `#a8231f` | fill / text | text 6.35 on paper |
| `--review` / `--review-text` | `#d97706` / `#8a4b08` | fill / text | text 6.01 on paper |
| `--missed` / `--missed-text` | `#b47163` / `#8f4a3d` | missed deadline fill / text | text 5.78 on paper |

Non-text fills (progress bars, status dots) need 3:1 against their background. `--correct` on paper is 2.91 and `--review` is 2.82, so they must sit next to a text or symbol label and never carry meaning alone. Check each use.

### Dark (warm)

| Token | Hex | Contrast on `--bg` |
|---|---|---|
| `--bg` | `#121a16` | |
| `--surface` | `#1a2520` | |
| `--raised` | `#22302a` | |
| `--text` | `#ece9dc` | 14.56 |
| `--muted` | `#a4ab9b` | 7.49 |
| `--accent-green` | `#a9c79b` | 9.56 |
| `--gold` | `#d9b877` | 9.34 |
| `--correct` | `#6fd08c` | 9.35 |
| `--wrong` | `#f08a80` | 7.30 |
| `--review` | `#e7b45f` | 9.36 |
| `--missed` | `#e0a091` | 8.11 |

Primary button in dark: `#121a16` text on `#a9c79b`, 9.56.

Palette cap: neutrals (paper, surface, ink, muted, line), one core hue (green and its sage tint), one accent (gold). Status colours are semantic, not decoration.

## 3. Typography

- Headings: Lora. Body, UI, numbers: DM Sans with `font-variant-numeric: tabular-nums` on timers and counts.
- Fonts are self-hosted from `public/fonts`. No third-party font request.
- Scale: display 40/48, h1 32/40, h2 24/32, h3 19/26, body 16/24, small 14/20, label 13/18. Nothing smaller than 13px. The earlier build used 9 to 11px labels, which fail readability on a phone.
- No uppercase wide-tracked labels. Small labels use sentence case.
- Measure: body text max 70 characters wide.

## 4. Spacing, radius, elevation

- Spacing scale (4px base): 4, 8, 12, 16, 20, 24, 32, 40, 56, 80 as `--space-1` to `--space-10`. No other fixed gaps.
- Radius: 4 (inputs, chips), 8 (buttons, cards), 14 (modal, mission card). Pill shape only for the avatar. Reason: radius tells controls from containers.
- Elevation: flat by default. One shadow token (`--shadow-lift`) for modals, popovers and the mission card during a draw. Reason: lift marks the one thing above the page.
- No glass effects, no glows, no gradients. Texture: none in MVP.

## 5. Layout

- App shell: left rail (labelled groups, text only) on desktop, bottom sheet menu on phone with a visible trigger, Escape to close and focus return.
- Rail items exist only when their route exists: Today, Missions, Practice, Tracker, Focus, Skills, Settings. Items for unbuilt features are not shown.
- Content width: 1120px max, centred in the main region.
- **Rhythm 2:** pages share a skeleton (page title, one focal block, supporting blocks) but the focal block differs: Today leads with days remaining and the draw, Practice with the paper list, Tracker with a table, Skills with six levels. No page repeats a "title, subtitle, equal card grid" section.
- Screens are built around the one decision on them. Today: "what do I study next". Practice: "which paper or topic". Tracker: "what is unfinished, and how fast do I need to go".

## 6. Components

Button (primary, secondary, quiet), text input, select, checkbox, tabs, dialog, toast, progress bar, status label, countdown block, mission card, timer, question view, option list, question palette, skill meter, empty state, error state, skeleton row.

Each component ships with states: default, hover, active, focus, disabled, and loading or error where relevant. States use more than colour (weight, outline or symbol).

- Touch target 44px minimum height and width.
- Focus ring: 2px `--green` (dark: `--accent-green`) with 2px offset on every focusable element. Never removed.
- Every enabled control shows `cursor: pointer`; disabled shows `not-allowed`.

## 7. Motion (dial 2)

- UI transitions 150 to 250 ms, ease-out. Hover and focus changes only on colour, border or position by at most 2px.
- Three deliberate moments, each runs once and never loops:
  1. Topic draw: a short reel that settles on the topic (up to 1.2 s).
  2. Mission accepted: the star marker turns once (up to 600 ms).
  3. Level up: the skill meter fills and the gold marker appears (up to 800 ms).
- No ambient motion, no pulsing dots, no floating elements.
- Under `prefers-reduced-motion: reduce` all three moments become instant state changes.
- Timer digits update without animation.

## 8. Timer states

The deadline timer shows remaining time as large numerals and a plain-language line ("1 h 12 min left"). In the last 10 percent of the limit the line gains a text and symbol cue ("Almost out of time") besides the colour change. After the deadline it shows "Over by 4 min" and the finish button stays enabled.

## 9. Voice

- Plain, direct sentences. No emoji, no em dash, no marketing words (seamless, powerful, effortless, revolutionary, cutting-edge).
- Buttons say the action: "Draw a topic", "Accept mission", "Finish and score", "Submit test".
- Empty, loading and error states name the cause and the next action: "No topics left in the pool. Include mastered topics to revise?"
- Motivation lines live only in the missed-deadline and level-change surfaces. Quotes carry author and source. Original casual lines tease the miss, never the student.
- Never invent a number, name, review or achievement. Placeholder values are marked `[REAL DATA]` or left empty.

## 10. Responsive

Breakpoints at 360, 768 and 1120. Verified widths for every screen: 320, 390, 768, 1280. No horizontal page scroll. Tables scroll inside their own container with a sticky first column.

## 11. Accessibility

- Native elements first: `button` for actions, `a[href]` for navigation, real `label` on every field.
- Keyboard: Tab order follows visual order, Escape closes dialogs, arrow keys move between tabs.
- Landmarks: header, nav, main, footer. One h1 per page, no skipped levels.
- Contrast: text 4.5:1 or better, large text and non-text 3:1 or better, checked in both themes by `npm run check:contrast`.
- Zoom is never disabled.
- Images have `alt` (empty when decorative). Question figures have a text description.

## 12. Do not

Blue-purple gradients, background grids, bento mosaics, capsule badges, an eyebrow pill above headlines, decorative status dots, Lucide-style default icon sets, stock illustrations, a colour stripe on card edges, invented stats or testimonials.
