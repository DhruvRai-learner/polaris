# Polaris: Design system

Status: updated for R1-R4 (8-theme Style Atlas, 0-card editorial hairline layout, Smart-Notes cognitive layer, UX laws, and interruptible motion). Direction preserves the original Polaris warm cream paper, forest green, sage, and serif headline identity while expanding into eight WCAG AA verified themes (`light`, `dark`, and `study` categories).

**Design Read:** Reading this as a study-game web app for competitive-exam students, in an editorial paper-and-ink style with optional 0-card hairline rhythm, dial ENERGY 2 / RHYTHM 2 / MOTION 2.

## 1. Decisions and reasons

| Decision | Reason |
|---|---|
| Warm cream paper (`light`) and warm forest dark (`dark`) as defaults, plus six Style Atlas themes across `light`, `dark`, and `study` categories | Long reading sessions across varied lighting environments without blue-purple slop palettes. |
| Single primary accent per theme (`--green` aliased as `--accent`, paired with `--on-green` / `--on-accent`), plus `--gold` for level-ups and the mission marker | Accent lands because it is rare. Zero purple or royal-blue gradients anywhere. |
| Per-theme `--font-heading` (`Lora` or `DM Sans`) + `--font-body` (`DM Sans`) + `--font-mono` (`tabular-nums`) | Serif gives editorial notebook voice for study themes; geometric sans sharpens technical sheet themes; monospace keeps timers, NAT inputs, hex codes, and scores aligned. |
| Four-point star (from the existing Polaris mark) as the mission and level marker | Polaris is the north star. It is the one repeated motif. |
| Text labels in nav and Smart-Notes callouts, zero UI emojis | Library icon sets and UI emojis clutter dense engineering prep. Plain text, `Badge`, and `[[wikilinks]]` keep meaning crisp. |
| Optional 0-card hairline layout (`data-layout="hairline"`) alongside classic cards (`data-layout="card"`) | Hairline dividers and Fibonacci proportional grids reduce box clutter while letting users toggle classic bordered surfaces. |

## 2. Colour tokens

All eight concrete themes (`light`, `dark`, `swiss-tear-sheet`, `bipolar-monochrome`, `carbon-obsidian`, `vintage-engineering`, `editorial-ivory`, `fountain-pen`) share exact semantic CSS custom property names in `src/styles/tokens.css`. `--accent` aliases `--green` and `--on-accent` aliases `--on-green` for backward compatibility. `--border-interactive` provides `>= 3.0:1` UI boundary contrast for form controls independently of subtle `--line` hairlines.

### Polaris Light (`light`, category: `light`)

| Token | Hex | Role | Contrast |
|---|---|---|---|
| `--paper` | `#f3f1e9` | page background | |
| `--surface` | `#fffef9` | surfaces, inputs, modals | |
| `--sage` | `#e4e9dc` | tint, selected rows | |
| `--line` | `#dddcd0` | hairlines | |
| `--border-interactive` | `#7c8176` | form input and control boundaries | 3.53 on paper, 3.95 on surface |
| `--ink` | `#283e35` | primary text | 10.14 on paper, 11.36 on surface |
| `--muted` | `#5b6358` | secondary text | 5.51 on paper, 6.17 on surface, 5.04 on sage |
| `--green` (`--accent`) | `#284f42` | primary action, links, focus ring | 8.12 on paper, 9.09 on surface |
| `--on-green` (`--on-accent`) | `#fffef9` | text on accent | 9.09 |
| `--gold` | `#caa56a` | accent fill, never text | non-text only |
| `--gold-text` | `#7a5a1e` | text beside the gold accent | 5.61 on paper |
| `--correct` / `--correct-text` | `#16a34a` / `#1c6b3b` | fill / text | text 5.77 on paper |
| `--wrong` / `--wrong-text` | `#dc2626` / `#a8231f` | fill / text | text 6.35 on paper |
| `--review` / `--review-text` | `#d97706` / `#8a4b08` | fill / text | text 6.01 on paper |
| `--missed` / `--missed-text` | `#b47163` / `#8f4a3d` | missed deadline fill / text | text 5.78 on paper |
| `--focus-ring-color` | `#284f42` | keyboard focus outline | 8.12 on paper, 9.09 on surface |

Non-text fills (progress bars, status dots) need `3:1` against their background or must sit next to a text or symbol label (`*-text` tokens `>= 4.5:1`) and never carry meaning alone.

### Polaris Dark (`dark`, category: `dark`)

| Token | Hex | Contrast on `--paper` (`#121a16`) |
|---|---|---|
| `--paper` | `#121a16` | |
| `--surface` | `#1a2520` | |
| `--sage` | `#22302a` | |
| `--line` | `#2d3e37` | |
| `--border-interactive` | `#657a6f` | 3.85 (3.44 on surface) |
| `--ink` | `#ece9dc` | 14.56 |
| `--muted` | `#a4ab9b` | 7.49 |
| `--green` (`--accent`) | `#a9c79b` | 9.56 |
| `--on-green` (`--on-accent`) | `#121a16` | 9.56 on `--green` |
| `--gold` / `--gold-text` | `#d9b877` / `#d9b877` | 9.34 |
| `--correct` / `--correct-text` | `#6fd08c` / `#6fd08c` | 9.35 |
| `--wrong` / `--wrong-text` | `#f08a80` / `#f08a80` | 7.30 |
| `--review` / `--review-text` | `#e7b45f` / `#e7b45f` | 9.36 |
| `--missed` / `--missed-text` | `#e0a091` / `#e0a091` | 8.11 |
| `--focus-ring-color` | `#a9c79b` | 9.56 |

### Six Style Atlas Themes (`light`, `dark`, and `study` categories)

All six Style Atlas themes use the exact same semantic token set, pass all 26 WCAG 2.1 checks per theme (`>= 4.5:1` text, `>= 3.0:1` focus and interactive borders), and contain zero purple or royal-blue hues or gradients:

| Token | `swiss-tear-sheet` (`light`) | `bipolar-monochrome` (`light`) | `carbon-obsidian` (`dark`) | `vintage-engineering` (`study`) | `editorial-ivory` (`study`) | `fountain-pen` (`study`) |
|---|---|---|---|---|---|---|
| `--paper` | `#f7f7f5` | `#fafafa` | `#111315` | `#efe8d6` | `#f6f1e7` | `#f2efe8` |
| `--surface` | `#ffffff` | `#ffffff` | `#191c20` | `#faf6eb` | `#fffdf8` | `#fcfbf7` |
| `--sage` | `#ecece8` | `#e9e9e9` | `#23272d` | `#e1d9c3` | `#ebe2d6` | `#e3dfd5` |
| `--line` | `#d4d4ce` | `#cfcfcf` | `#343942` | `#cfc5aa` | `#dcd0c2` | `#d1ccc0` |
| `--border-interactive` | `#767670` | `#6e6e6e` | `#676f7d` | `#7c7460` | `#82726d` | `#757d87` |
| `--ink` | `#111111` | `#0a0a0a` | `#f1f0ec` | `#25231e` | `#2a2220` | `#1d2733` |
| `--muted` | `#52524e` | `#4d4d4d` | `#a3a8b0` | `#575245` | `#61534f` | `#525b66` |
| `--green` (`--accent`) | `#b91c1c` | `#171717` | `#e0a952` | `#1e5650` | `#7a1f2b` | `#6e3b1e` |
| `--on-green` (`--on-accent`) | `#ffffff` | `#ffffff` | `#111315` | `#faf6eb` | `#fffdf8` | `#fcfbf7` |
| `--gold` / `--gold-text` | `#c48a1a` / `#7c5206` | `#a38246` / `#6b501c` | `#d4b475` / `#e5c787` | `#c4954b` / `#734f14` | `#c59b52` / `#735116` | `#c29855` / `#705019` |
| `--correct` / `--correct-text` | `#15803d` / `#14532d` | `#166534` / `#14532d` | `#6fd08c` / `#6fd08c` | `#1f7a44` / `#165b32` | `#1c6b3b` / `#165930` | `#1c6b3b` / `#165930` |
| `--wrong` / `--wrong-text` | `#b91c1c` / `#991b1b` | `#b91c1c` / `#991b1b` | `#f08a80` / `#f08a80` | `#b83227` / `#8c2118` | `#b91c1c` / `#8c1818` | `#b91c1c` / `#8c1818` |
| `--review` / `--review-text` | `#b45309` / `#78350f` | `#b45309` / `#78350f` | `#eab65d` / `#eab65d` | `#b86b11` / `#7d4406` | `#b45309` / `#7a3b08` | `#b45309` / `#7a3b08` |
| `--missed` / `--missed-text` | `#9f483b` / `#7c2d12` | `#8f4a3d` / `#73352b` | `#e0a091` / `#e0a091` | `#9c5646` / `#783b2e` | `#9e5346` / `#78382e` | `#9e5346` / `#78382e` |
| `--focus-ring-color` | `#b91c1c` | `#171717` | `#e0a952` | `#1e5650` | `#7a1f2b` | `#6e3b1e` |

Palette cap per theme: neutrals (`paper`, `surface`, `ink`, `muted`, `line`, `border-interactive`), one core hue (`green`/`accent` and its `sage` tint), one accent (`gold`). Status colours are semantic, not decoration.

## 3. Typography

- **Font Stacks:**
  - `--font-serif`: `'Lora', Georgia, 'Times New Roman', serif`
  - `--font-sans`: `'DM Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`
  - `--font-mono`: `ui-monospace, 'SFMono-Regular', 'Cascadia Mono', 'Segoe UI Mono', Menlo, Consolas, 'Liberation Mono', monospace`
- **Per-Theme Pairing (`--font-heading` / `--font-body`):**
  - `light`, `dark`, `vintage-engineering`, `editorial-ivory`, `fountain-pen`: `--font-heading: var(--font-serif);` and `--font-body: var(--font-sans);`
  - `swiss-tear-sheet`, `bipolar-monochrome`, `carbon-obsidian`: `--font-heading: var(--font-sans);` and `--font-body: var(--font-sans);`
- **Monospace Continuity (`tabular-nums`):** All countdown numerals, timer digits, NAT numeric inputs, calculator expressions and readouts, date inputs, numeric table cells, password/secret inputs, and color hex codes use `font-family: var(--font-mono); font-variant-numeric: tabular-nums;`.
- **Self-Hosted & Offline:** `Lora` and `DM Sans` are self-hosted from `public/fonts` (declared once in `tokens.css` with `.woff2` listed first). KaTeX CSS and fonts are self-hosted with zero third-party requests under `font-src 'self'`.
- **Scale:** display 40/48, h1 32/40, h2 24/32, h3 19/26, body 16/24, small 14/20, label 13/18. Nothing smaller than 13px.
- **No uppercase wide-tracked labels:** Small labels use sentence case (`text-transform: none`).
- **Measure:** body text max 70 characters wide.

## 4. Spacing, radius, elevation

- Spacing scale (4px base): 4, 8, 12, 16, 20, 24, 32, 40, 56, 80 as `--space-1` to `--space-10`. No other fixed gaps.
- Radius: 4 (inputs, chips), 8 (buttons, cards), 14 (modal, mission card). Pill shape only for the avatar. In `data-layout="hairline"`, section containers flatten to `0` radius with `1px solid var(--line)` top/bottom editorial rules.
- Elevation: flat by default. One shadow token (`--shadow-lift`) for modals, popovers, and the mission card during a draw.
- No glass effects, no glows, no gradients.

## 5. Layout

- App shell: left rail (labelled groups, text only, plus compact theme/layout quick switcher) on desktop, bottom sheet menu on phone with a visible trigger, `aria-modal="true"`, `Tab`/`Shift+Tab` focus trap, `Escape` to close, and focus return.
- Rail items exist only when their route exists: Today, Missions, Practice, Focus, Tracker, Skills, Settings.
- Content width: 1120px max, centred in the main region.
- **Layout Modes (`data-layout="hairline|card"`):** Hairline mode uses 0-card open sections separated by `1px solid var(--line)` rules; card mode wraps major sections in `--surface` containers.
- **Rhythm 2 & Fibonacci Grids:** Pages share a skeleton (page title, one focal block, supporting blocks) using asymmetric Fibonacci splits (`1.618fr : 1fr` or `5:8` on desktop, single column on narrow screens) tailored to each screen's decision rather than repeating an equal card grid.

## 6. Components

Button (primary, secondary, quiet), text input, select, checkbox, tabs, dialog (with `Tab`/`Shift+Tab` focus trap and focus return), toast, progress bar, status label, countdown block, mission card, timer, question view, option list, question palette, skill meter, empty state, error state, skeleton row, `FieldError` (inline validation), `ActiveRecall` (blur-to-reveal + `Reveal All / Hide All`), `SmartNoteCallout` (Feynman Gap-Check & Mistake/Trap), `WikilinkText` (deterministic `[[wikilink]]` chip + unresolved fallback), and `NoteTier` badge (`Permanent / Atomic`, `Literature`, `Mistake / Trap`, `Rapid-Revision Visual`).

Each component ships with states: default, hover, active, focus, disabled, and loading or error where relevant. States use more than colour (weight, outline, or symbol).

- Touch target 44px minimum height and width on every interactive button, tab, select, input, and checkbox hit label.
- Focus ring: 2px `--focus-ring-color` with 2px offset on every focusable element. Never removed.
- Inline validation: form fields validate with `aria-invalid="true"`, `aria-describedby`, and `--wrong-text` inline errors alongside any summary `role="alert"` banner.
- Every enabled control shows `cursor: pointer`; disabled shows `not-allowed`.

## 7. Motion (dial 2)

- **Interruptible UI Transitions (`motion/react` `LazyMotion` + `domAnimation` + `<MotionConfig reducedMotion="user">`):** Drawers, `Dialog` modals, `Tabs` indicators, and `ActiveRecall` disclosures use origin-aware, interruptible spring/ease transitions (150 to 250 ms) that retarget cleanly on rapid open/close or tab switches.
- **Zero-Dependency SVG Timer Invariant:** The Focus countdown ring (`FocusView`) strictly uses an inline SVG `<circle>` driven by `stroke-dashoffset` CSS transitions and immutable timestamps (`startedAt`, `deadlineAt`), with zero external animation libraries. Timer digits update without motion.
- Three deliberate moments, each runs once and never loops:
  1. Topic draw: a short reel that settles on the topic (up to 1.2 s, `.mission-card--settling`).
  2. Mission accepted: the star marker turns once (up to 600 ms).
  3. Level up: the skill meter fills and the gold marker appears (up to 800 ms).
- No ambient motion, no pulsing dots, no floating elements.
- Under `prefers-reduced-motion: reduce`, `<MotionConfig reducedMotion="user">` and the global CSS media query make all transitions and deliberate moments instant state changes.

## 8. Timer states

The deadline timer shows remaining time as large `--font-mono` `tabular-nums` numerals and a plain-language line ("1 h 12 min left"). In the last 10 percent of the limit the line gains a text and symbol cue ("Almost out of time") besides the colour change. After the deadline it shows "Over by 4 min" and the finish button stays enabled.

## 9. Voice

- Plain, direct sentences. No emoji, no em dash, no marketing buzzwords (enforced by `scripts/validate-content.ts`).
- Buttons say the action: "Draw a topic", "Accept mission", "Finish and score", "Submit test", "Reveal All", "Hide All".
- Empty, loading and error states name the cause and the next action: "No topics left in the pool. Include mastered topics to revise?"
- Motivation lines live only in the missed-deadline and level-change surfaces. Quotes carry author and source. Original casual lines tease the miss, never the student.
- Never invent a number, name, review or achievement. Placeholder values are marked `[REAL DATA]` or left empty.

## 10. Responsive

Breakpoints at 360, 768 and 1120 (plus single-column collapse at 960px for Practice two-pane). Verified widths for every screen: 320, 390, 768, 1280. No horizontal page scroll (`scrollWidth <= innerWidth`). Tables scroll inside `.table-container` with a sticky first column.

## 11. Accessibility

- Native elements first: `button` for actions, `a[href]` for navigation, real `label` on every field.
- Keyboard: Tab order follows visual order, `Dialog` and mobile sheet trap `Tab`/`Shift+Tab`, `Escape` closes dialogs/sheets and restores focus, arrow keys move between tabs.
- Landmarks: header, nav, main, footer. One h1 per page, no skipped levels.
- Contrast: text 4.5:1 or better, large text and non-text UI boundaries (`--focus-ring-color`, `--border-interactive`) 3:1 or better, checked across all 8 themes by `npm run check:contrast`.
- Zoom is never disabled.
- Images have `alt` (empty when decorative). Question figures have a text description.

## 12. Do not

Purple or royal-blue gradients, decorative background grids, bento mosaics, capsule badges, an eyebrow pill above headlines, decorative status dots, Lucide-style default icon sets, UI emojis, stock illustrations, a colour stripe on card edges, invented stats or testimonials.

## 13. Revision Tear-Sheets, Grouped Tracker Tabs & View Transitions

- `/sheets` and `/sheets/:sheetId` implement Swiss Editorial Tear-Sheets using inline SVG technical figures (sanitised with math separated cleanly from HTML transforms), specification grids, comparison tables, trap matrices, and blurred `ActiveRecall` quick checks.
- `/tracker` organizes its 8 views (`Syllabus Grid`, `Multi-Exam Checklist`, `40-Day Sprint`, `30-Day Plan`, `Test Series`, `Mock Test Log`, `Blunder Book`, `Trajectory & Weightages`) in grouped desktop tab rows (`Tabs` with `group` & `panelId`) and an accessible `<select>` switcher below `700px`.
- Theme switching (`selectTheme.ts`) uses native View Transitions radial ink-spread animation when supported and respects `prefers-reduced-motion: reduce`.
