# Polaris UI Redesign & Smart-Notes Upgrade Plan (R1)

Status: Approved pre-code plan for Milestones M2 through M5.
Scope: Full frontend and UI redesign of Polaris for daily production GATE/exam preparation, covering all 7 routes, the 8-theme Style Atlas system, Smart-Notes and Active Recall mechanics, UX ergonomics, and interruptible motion while preserving all existing scoring, verification, offline, and security invariants.

---

## 1. Architecture & Mapping across Routes, UI, Domain, Data & Scripts

### 1.1 Route & Module Mapping (R2, R3, R4)

| Surface / Module | Current Role | R2 (Themes & Visuals) | R3 (Smart-Notes & Active Recall) | R4 (Layout, UX Laws & Motion) |
|---|---|---|---|---|
| `src/app/Shell.tsx` | Left rail nav, mobile bottom sheet, sync status, `data-theme` sync | Apply `data-theme`, `data-theme-category`, `data-layout` on `<html>`; add quick theme/layout popover trigger in rail & mobile header | Preserve `NavLink` routing for `[[wikilink]]` targets (`/missions`, `/practice`, `/tracker`) | Remove uppercase section label (`layout.css:88-89`); add `Tab`/`Shift+Tab` focus trap, `aria-modal="true"`, body scroll lock & focus return on mobile sheet; origin-aware `motion` drawer entry/exit |
| `/` (`CountdownView.tsx`) | Hero exam countdown, target date settings, next study move, 3 summary metrics | All tokens adapt via CSS vars; `--font-mono` `tabular-nums` on countdown numerals and dates | `[[wikilinks]]` inside next study move summary if present | Fibonacci `1.618fr : 1fr` asymmetric hero split on `>= 768px`; 3-metric hairline strip; inline validation (`#target-date`, `#target-paper-day`); sentence-case `"Exam target"`; extract `CountdownView.css` |
| `/missions` (`MissionsView.tsx`) | Topic picker (`Draw a Topic`), Mission Sheet, Par time, Accept Mission | Theme-aware Mission Sheet & `NoteTier` badge (`Permanent / Atomic` default) | Migrate 6 plain `<p>`/`<li>` fields (`:389, 401-403, 409-411, 422, 447-449, 481`) to `MathMarkdown`/`KaTeXView`; add SOI Rule Scaffold, Feynman Gap-Check, Mistake/Trap callout, Active Recall `blur-to-reveal` + `Reveal All / Hide All`, `[[wikilinks]]` | Fibonacci `5:8` split inside Mission Sheet; `>= 44px` checkbox labels (`:227, 247`); remove uppercase `"Topic Mission"` (`:350-351`); inline validation on `#custom-limit`; preserve `.mission-card--drawing` and `.mission-card--settling`; extract `MissionsView.css` |
| `/focus` (`FocusView.tsx`) | Timestamp-driven SVG countdown ring, Mission checklist, Free task launcher, Finish & Score | Theme tokens on ring, checklist, and feedback banner; `--font-mono` `tabular-nums` on `52px` timer digits (`:564`) | Migrate `studySteps[i].body` (`:657-659`) to `MathMarkdown`; add optional collapsible Feynman / Active Recall reflection inside active Mission card (never blocks finish) | Preserve zero-dependency inline SVG `<circle>` + `stroke-dashoffset` (`:521-552`); `5:8` desktop split when mission checklist active; `>= 44px` abandon confirm buttons (`:455, 458`) & step labels (`:653`); inline validation on `#task-minutes`, `#test-score-input`; extract `FocusView.css` |
| `/practice` (`PracticeView.tsx`, `GateCalculator.tsx`, `DiagramModal.tsx`) | Full papers, Topic/Subject/Year/Mistakes tabs, Exam vs Practice modes, NAT/MCQ/MSQ, Calculator, Diagram zoom | Theme tokens across palette, options, status badges; `--font-mono` `tabular-nums` on `#nat-answer`, stopwatch, and calculator display | **Strictly gated on `mode === 'practice' \|\| isSubmitted`**: `Reveal All / Hide All`, `ActiveRecall` blur-to-reveal on solution steps & answer, Feynman Gap-Check, Mistake/Trap callouts paired with `mistake-root-cause-panel`, prose `[[wikilinks]]` | Fix hardcoded `1fr 280px` overflow (`:992`) with Fibonacci `minmax(0, 1.618fr) minmax(280px, 1fr)` collapsing `< 960px`; raise scope/accordion/root-cause/action/palette buttons (`:544-569, 728-743, 1125-1144, 1278-1297, 1432`) & mobile Calculator keys (`GateCalculator.tsx:428-621`) to `>= 44px`; inline validation on `#nat-answer`; extract `PracticeView.css`, `GateCalculator.css`, `DiagramModal.css` |
| `/tracker` (`TrackerView.tsx`, `SprintPanel`, `TestSeriesPanel`, `BlunderBookPanel`, `StudyPlanPanel`, `TrajectoryWeightagePanel`) | Syllabus Grid, 40-Day Sprint, Test Series, Blunder Book, Trajectory & Weightages, Mock Log, 30-Day Plan | Theme tokens across tables, sticky column, and hairline rows; `--font-mono` `tabular-nums` on numeric inputs & dates | Syllabus Grid `Notes` edit drawer/dialog (`NoteTier`, SOI fields, Feynman/Recall prompts, `MathMarkdown` + `[[wikilinks]]`); `BlunderBookPanel` `Mistake / Trap` tier badge, `MathMarkdown` rendering on `entry.note`, Symptom/Root-Cause/Fix/Re-derivation blur-to-reveal + `Reveal All / Hide All` | Hairline KPI strip + sticky-column table; raise Tracker filter selects, `Lectures Done`, `R1`/`R2`/`R3` buttons, `Formula`/`Status` selects (`:343, 361, 451, 459-500, 507, 519`), and `StudyPlanPanel` inputs/day labels (`:153, 174, 203, 221-240`) to `>= 44px`; per-field `aria-invalid`/`aria-describedby` alongside existing `role="alert"` banners; extract `StudyPlanPanel.css` & remaining Tracker inline blocks |
| `/skills` (`SkillsView.tsx`) | 6-skill rolling window meters + recent activity event stream | Theme tokens + `--gold` / `--gold-text` level badge | Optional `[[wikilink]]` support if event metadata references a topic | Fix `minmax(320px, 1fr)` overflow (`:53`) to `minmax(min(300px, 100%), 1fr)`; `3:5` desktop split; replace `.toUpperCase()` (`:190`) with sentence-case formatter; extract `SkillsView.css` |
| `/settings` (`SettingsView.tsx`) | Profile display name, Light/Dark/System buttons, Export/Import backup, Sign Out, Delete Account | Full Style Atlas 8-theme switcher with `All` / `Light` / `Dark` / `Study` category filters, swatch chips with `< 400ms` click-to-copy hex feedback, `hairline` vs `card` layout toggle | Preserve backup export/import of optional `TopicProgress` & `BlunderEntry` Smart-Notes fields under `schemaVersion: 1` | Fibonacci `5:8` desktop split (Appearance & Layout on left `5`, Profile/Backup/Session on right `8`); inline validation on `#display-name`; extract `SettingsView.css` |
| `src/domain/` | Pure TS models, scoring, picker, timer, skills, backup | Add `src/domain/themes.ts` (`THEME_REGISTRY`, `UserTheme`, `ThemeCategory`, `resolveTheme`) | Add `src/domain/smart-notes.ts` (`NoteTier`, `WikilinkToken`, `parseWikilinks`, `resolveWikilink`) | Preserve pure function signatures (`scoreAttempt`, `computeSkills`, `evaluateRunCredit`, `pickTopic`, `daysRemaining`) |
| `src/data/` | Zod `schemas.ts`, `loader.ts`, `storage-adapter.ts`, `local-cache.ts` | Expand `UserThemeSchema` to 9 members; add optional `layoutMode`; update `getStoredDeviceTheme()` in `local-cache.ts` | Add optional `NoteTier` and Smart-Notes fields on `MissionSchema`, `QuestionSchema`, `TopicProgressSchema`, `BlunderEntrySchema` | Keep `USER_CACHE_KEYS` at exact length 11; keep `schemaVersion: 1` import/export backward compatibility |
| `src/ui/` | `Button`, `Dialog`, `Tabs`, `Badge`, `KaTeXView`, `MathMarkdown`, `StarMarker`, `StateBlock` | Theme-aware CSS tokens & `NoteTier` badge variants | Upgrade `MathMarkdown` with prose-only `[[wikilink]]` splitting; add `ActiveRecall.tsx`, `SmartNoteCallout.tsx`, `WikilinkText.tsx` | Add `Tab`/`Shift+Tab` trap to `Dialog.tsx`; origin-aware `motion` on `Dialog` & `Tabs`; add `FieldError.tsx`; extract `Button.css`, `Dialog.css`, `Tabs.css`, `Badge.css` |
| `src/styles/` | `tokens.css`, `base.css`, `layout.css` | Define 8 `[data-theme]` token sets, `--accent`/`--on-accent`, `--border-interactive`, `--font-mono`, `--font-heading`/`--font-body`, `[data-layout="hairline"]` | Style `.polaris-recall-occluded`, `.polaris-wikilink`, `.polaris-callout-*` using tokens only | Deduplicate `@font-face` (`.woff2` first); remove duplicate KaTeX CSS in `index.html`; remove uppercase rail title; keep `prefers-reduced-motion: reduce` fallback |
| `scripts/` | `check-contrast.ts`, `validate-content.ts`, `verify-questions.ts`, `test-rules.ts`, `bundle-katex-fonts.ts` | Expand `check-contrast.ts` to validate all 8 themes (26 pairs each = 208 checks) | Extend `validate-content.ts` to scan optional Smart-Notes fields and reject emoji ranges in `content/` | Keep `verify-questions.ts` `computeQuestionHash` unchanged |

### 1.2 Preserved Sacred Invariants (Non-Negotiable)

1. **Verified-Only Scoring (`src/domain/scoring.ts:38-141`):** `scoreAttempt()` reads only `question.answer.status`, `question.answer.value`, `question.type`, `question.marks`, and `responses[question.id]`. It must never be altered by theme, layout, or Smart-Notes changes.
2. **SHA-256 `contentHash` (`scripts/verify-questions.ts:8-15`):** `computeQuestionHash()` hashes `JSON.stringify({ stem: stem.trim(), options, value: answerValue })`. Smart-Notes metadata (`feynmanIntuition`, `trapNote`, `recallPrompts`, `noteTier`) lives outside `stem`, `options`, and `answer`, so all verified question hashes in `content/questions/gate-ece/gate-ec-2024.json` remain unchanged.
3. **Exam Mode Lock (`src/features/practice/PracticeView.tsx:1260, 1306`):** When `mode === 'exam' && !submitted`, all solution reveals, answer keys, Active Recall blur-to-reveal blocks, Feynman/Trap callouts, and `"Copy AI Prompt"` remain absent from the DOM.
4. **CBT Keystroke Isolation (`.agents/rules/blueprint-invariants.md` §3, `PracticeView.tsx`):** Page-level shortcuts (`1-4`, `Enter`, `M`, `C`, `N`, `P`) must keep checking `isModalOpen` and ignoring `INPUT`, `TEXTAREA`, and `SELECT` targets (including any inline Smart-Note editor or wikilink popover).
5. **11-Key Logout Isolation & Device Theme Persistence (`src/data/firestore/local-cache.ts:3-26`):** `USER_CACHE_KEYS` MUST remain length 11 (`tests/data/local-cache.test.ts:17`). `clearUserLocalCaches()` clears those 11 keys + 4 `TRACKER_CACHE_KEYS` on signout/delete, while `polaris.theme.v1` (and `polaris.layout.v1` if stored separately in device preferences, outside `USER_CACHE_KEYS`) is never erased.
6. **`schemaVersion: 1` Backup Compatibility (`src/data/content/schemas.ts:465-482`, `src/data/storage/storage-adapter.ts:321-404`):** Legacy `schemaVersion: 1` JSON backups (such as `seedLegacyV1Storage()` in `tests/e2e/helpers/e2e-harness.tsx:98-155`) must continue importing with zero migration failures.
7. **Zero-Dependency SVG Countdown Timer (`src/features/focus/FocusView.tsx:521-552`):** The Focus timer ring remains an inline `<svg viewBox="0 0 240 240" data-testid="focus-countdown-ring">` with `<circle data-testid="focus-countdown-circle" r={96}>` driven by `strokeDasharray`/`strokeDashoffset` and timestamp math (`startedAt`, `deadlineAt`), with zero external animation libraries driving the ring.

### 1.3 Preserved DOM, ARIA, Test ID & CSS Hook Contracts

M2 through M5 must preserve every selector and accessible label already relied upon by unit and E2E suites:

- **ARIA Roles & States:** `role="navigation"`, `role="tablist"`, `role="tab"` (`aria-selected`, `ArrowLeft`/`ArrowRight`/`Home`/`End`), `role="dialog"` (`aria-modal="true"`), `role="alert"` (`ErrorBoundary`, `StateBlock` error, Tracker form errors), `role="status"` (`StateBlock` loading/empty, `StudyPlanPanel` status), `role="progressbar"` (`aria-valuenow`, `aria-valuemin`, `aria-valuemax`), `role="img"` (Focus SVG ring), `aria-pressed` (Theme buttons, `R1`/`R2`/`R3` buttons, mistake root-cause chips).
- **`data-testid` Hooks:** `focus-countdown-ring`, `focus-countdown-circle`, `mistake-root-cause-panel`, `root-cause-conceptual_gap`, `root-cause-calculation_slip`, `root-cause-misread_trap`.
- **CSS Hooks:** `.mission-card`, `.mission-card--drawing`, `.mission-card--settling`, `.polaris-button-secondary`, `.polaris-button-danger`, `.state-block--error`, `.sr-only`, `.katex`, `.katex-display`.
- **Tested Accessible Labels & Copy:**
  - Countdown: `"Today"`, `"Edit Target Date"`, `"Target Date Settings"`, `"Official Window Start Date"`, `"Draw Next Mission"`, `"Required Daily Pace:"`
  - Missions: `"Draw a Topic"`, `/Accept mission/i` (`"Accept Mission and Start Timer"`), `?topicId=` / `?topic=` URL sync
  - Focus: `"Start a Free Study Task"`, `"Start Focus Session (25 min)"`, `"Active Session"`, `"25 min left"`, `"Resumed active timer"`, `"100% reload-safe"`, `"Mission Study Steps"`, `"Finish and Score Session"`, `"Mission Test Passed!"`, `"Mark as Mastered"`, `"Failed to Load Focus Session"`, `"Retry"`
  - Practice: `"PYQ Practice"`, `"Calculator"`, `"GATE Scientific Calculator"`, `"Toggle Degree / Radian"` (`DEG`/`RAD`), `"MS"`, `"AC"`, `"MR"`, `"Clear (C)"`, `"Close dialog"`, `"All Questions (N)"`, `"Retry Mistakes (N)"`, `"Practice Mode"`, `"Exam Mode"`, tabs `"Topic-wise"`, `"Subject-wise"`, `"Year-wise"`, `"Mistakes"`, `"Topic Practice"`, `"Subject:"`, `"Topic:"`, `"Go to Question 1..N"`, `"Copy AI Prompt"`, `"Start mission for this topic"`, `"View Year-wise Weightage Breakdown"`, `"Year-wise PYQ Weightage"`, `"Mark for Review"` / `"Marked for Review"` (preserving existing `PracticeView.tsx:1355` star symbol labels tested in `practice-r3.test.tsx`), `"Submit and Score"`, `"No Missed Questions in Queue"`
  - Tracker (`tracker-ui-helpers.ts`): tabs `"Syllabus Grid"`, `"40-Day Sprint"`, `"Test Series"`, `"Blunder Book"`, `"Trajectory & Weightages"`, `"Mock Test Log"`, `"30-Day Plan"`; semantic row/card containers (`tr` / `[role="row"]` / `article` / `li`); `R1`/`R2`/`R3` buttons; `Add Blunder`, `Log Score`, `Edit Day N`, `Mark Resolved`/`Reopen` (`/resolve/i`), `Delete`, `Preview 30-day draft`.
  - Skills: `"Skills"`, 6 skill names, `"Lvl 1"`..`"Lvl N"`.

---

## 2. 8-Theme Architecture & Verified WCAG AA Palettes (R2)

### 2.1 Theme Registry, Categories & Persistence Contract

Define `src/domain/themes.ts` as the single source of truth for theme metadata:

- **`UserTheme` (9-member union):**
  `'system' | 'light' | 'dark' | 'swiss-tear-sheet' | 'vintage-engineering' | 'carbon-obsidian' | 'editorial-ivory' | 'bipolar-monochrome' | 'fountain-pen'`
- **`ThemeCategory`:** `'light' | 'dark' | 'study'`
- **`LayoutMode`:** `'hairline' | 'card'` (default `'hairline'`, stored in device key `polaris.layout.v1` and optional `UserProfile.layoutMode`)
- **`<html>` DOM Attributes:**
  - `data-theme="<resolved-theme-id>"` (when `'system'`, resolves to `'light'` or `'dark'` via `prefers-color-scheme: dark`; note for backward compatibility, `'light'` sets `data-theme="light"` or keeps `:root` fallback equivalent so both work cleanly)
  - `data-theme-category="light|dark|study"`
  - `data-layout="hairline|card"`
- **Persistence & Logout Isolation:**
  - `polaris.theme.v1` in `src/data/firestore/local-cache.ts` accepts any valid `UserTheme` ID via `isValidUserTheme()` and remains in `DEVICE_CACHE_KEYS` (never cleared by `clearUserLocalCaches()`).
  - `UserProfileSchema` in `src/data/content/schemas.ts` accepts all 9 `UserTheme` values while preserving `schemaVersion: 1` compatibility.

| Theme ID | Display Name | Category | Heading / Body Font | Swatch Preview (`paper` / `surface` / `accent` / `gold`) |
|---|---|---|---|---|
| `light` | Polaris Light | `light` | `Lora` / `DM Sans` | `#f3f1e9` / `#fffef9` / `#284f42` / `#caa56a` |
| `dark` | Polaris Dark | `dark` | `Lora` / `DM Sans` | `#121a16` / `#1a2520` / `#a9c79b` / `#d9b877` |
| `swiss-tear-sheet` | Swiss Tear-Sheet | `light` | `DM Sans` / `DM Sans` | `#f7f7f5` / `#ffffff` / `#b91c1c` / `#c48a1a` |
| `bipolar-monochrome` | Bipolar Monochrome | `light` | `DM Sans` / `DM Sans` | `#fafafa` / `#ffffff` / `#171717` / `#a38246` |
| `carbon-obsidian` | Carbon Obsidian | `dark` | `DM Sans` / `DM Sans` | `#111315` / `#191c20` / `#e0a952` / `#d4b475` |
| `vintage-engineering` | Vintage Engineering Atlas | `study` | `Lora` / `DM Sans` | `#efe8d6` / `#faf6eb` / `#1e5650` / `#c4954b` |
| `editorial-ivory` | Editorial Ivory & Burgundy | `study` | `Lora` / `DM Sans` | `#f6f1e7` / `#fffdf8` / `#7a1f2b` / `#c59b52` |
| `fountain-pen` | Fountain-Pen Notebook | `study` | `Lora` / `DM Sans` | `#f2efe8` / `#fcfbf7` / `#6e3b1e` / `#c29855` |

### 2.2 Theme Switcher UX & Swatch Hex Copy (`SettingsView` + `Shell`)

- **`SettingsView` Appearance Section:**
  - Category filter tabs/buttons (`All`, `Light`, `Dark`, `Study`) plus `"System Default"` toggle and `"Layout Mode"` toggle (`Editorial Hairline` vs `Classic Cards`), each `>= 44px`.
  - Theme selector cards/rows show theme name, category badge, typography pairing note, and interactive color swatch chips (`paper`, `surface`, `accent`, `gold`) with visible hex codes in `--font-mono`.
  - Clicking any swatch copies its hex value using the resilient dual-strategy copy helper (`navigator.clipboard.writeText` with hidden `<textarea>` + `document.execCommand('copy')` fallback) and displays immediate confirmation (`"Copied #HEX"`) within `< 400ms` (Doherty Threshold), announcing via `aria-live="polite"`.
- **`Shell` Quick Switcher:**
  - Compact trigger (`>= 44px`) in the desktop rail footer and mobile sheet footer displaying the active theme name and opening an accessible theme/layout quick-pick popover or navigating to theme controls without leaving the current study route.

### 2.3 Complete Semantic Token Hex Matrix (Zero Purple / Royal-Blue Gradients)

To preserve 100% compatibility with existing `--green` and `--on-green` CSS references while supporting non-green Style Atlas themes, `:root` aliases `--accent: var(--green);` and `--on-accent: var(--on-green);`. New `--border-interactive` ensures form boundaries achieve `>= 3.0:1` WCAG 2.1 non-text contrast independently of subtle `--line` hairlines.

| Token | `light` | `dark` | `swiss-tear-sheet` | `bipolar-monochrome` | `carbon-obsidian` | `vintage-engineering` | `editorial-ivory` | `fountain-pen` |
|---|---|---|---|---|---|---|---|---|
| `--paper` | `#f3f1e9` | `#121a16` | `#f7f7f5` | `#fafafa` | `#111315` | `#efe8d6` | `#f6f1e7` | `#f2efe8` |
| `--surface` | `#fffef9` | `#1a2520` | `#ffffff` | `#ffffff` | `#191c20` | `#faf6eb` | `#fffdf8` | `#fcfbf7` |
| `--sage` | `#e4e9dc` | `#22302a` | `#ecece8` | `#e9e9e9` | `#23272d` | `#e1d9c3` | `#ebe2d6` | `#e3dfd5` |
| `--line` | `#dddcd0` | `#2d3e37` | `#d4d4ce` | `#cfcfcf` | `#343942` | `#cfc5aa` | `#dcd0c2` | `#d1ccc0` |
| `--border-interactive` | `#7c8176` | `#657a6f` | `#767670` | `#6e6e6e` | `#676f7d` | `#7c7460` | `#82726d` | `#757d87` |
| `--ink` | `#283e35` | `#ece9dc` | `#111111` | `#0a0a0a` | `#f1f0ec` | `#25231e` | `#2a2220` | `#1d2733` |
| `--muted` | `#5b6358` | `#a4ab9b` | `#52524e` | `#4d4d4d` | `#a3a8b0` | `#575245` | `#61534f` | `#525b66` |
| `--green` (`--accent`) | `#284f42` | `#a9c79b` | `#b91c1c` | `#171717` | `#e0a952` | `#1e5650` | `#7a1f2b` | `#6e3b1e` |
| `--on-green` (`--on-accent`) | `#fffef9` | `#121a16` | `#ffffff` | `#ffffff` | `#111315` | `#faf6eb` | `#fffdf8` | `#fcfbf7` |
| `--gold` | `#caa56a` | `#d9b877` | `#c48a1a` | `#a38246` | `#d4b475` | `#c4954b` | `#c59b52` | `#c29855` |
| `--gold-text` | `#7a5a1e` | `#d9b877` | `#7c5206` | `#6b501c` | `#e5c787` | `#734f14` | `#735116` | `#705019` |
| `--correct` | `#16a34a` | `#6fd08c` | `#15803d` | `#166534` | `#6fd08c` | `#1f7a44` | `#1c6b3b` | `#1c6b3b` |
| `--correct-text` | `#1c6b3b` | `#6fd08c` | `#14532d` | `#14532d` | `#6fd08c` | `#165b32` | `#165930` | `#165930` |
| `--wrong` | `#dc2626` | `#f08a80` | `#b91c1c` | `#b91c1c` | `#f08a80` | `#b83227` | `#b91c1c` | `#b91c1c` |
| `--wrong-text` | `#a8231f` | `#f08a80` | `#991b1b` | `#991b1b` | `#f08a80` | `#8c2118` | `#8c1818` | `#8c1818` |
| `--review` | `#d97706` | `#e7b45f` | `#b45309` | `#b45309` | `#eab65d` | `#b86b11` | `#b45309` | `#b45309` |
| `--review-text` | `#8a4b08` | `#e7b45f` | `#78350f` | `#78350f` | `#eab65d` | `#7d4406` | `#7a3b08` | `#7a3b08` |
| `--missed` | `#b47163` | `#e0a091` | `#9f483b` | `#8f4a3d` | `#e0a091` | `#9c5646` | `#9e5346` | `#9e5346` |
| `--missed-text` | `#8f4a3d` | `#e0a091` | `#7c2d12` | `#73352b` | `#e0a091` | `#783b2e` | `#78382e` | `#78382e` |
| `--focus-ring-color` | `#284f42` | `#a9c79b` | `#b91c1c` | `#171717` | `#e0a952` | `#1e5650` | `#7a1f2b` | `#6e3b1e` |

### 2.4 Verified WCAG 2.1 Contrast Matrix (26 Pairs per Theme, 208 Total, 0 Failures)

Verified using `contrastRatio` in `scripts/check-contrast.ts`. All 208 checks pass `>= 4.5:1` for text pairs and `>= 3.0:1` for focus rings and interactive borders:

| Pair (Min Ratio) | `light` | `dark` | `swiss-tear-sheet` | `bipolar-monochrome` | `carbon-obsidian` | `vintage-engineering` | `editorial-ivory` | `fountain-pen` |
|---|---|---|---|---|---|---|---|---|
| `ink` on `paper` (>=4.5) | 10.14 | 14.56 | 17.60 | 18.97 | 16.33 | 12.84 | 13.84 | 13.15 |
| `ink` on `surface` (>=4.5) | 11.36 | 12.98 | 18.88 | 19.80 | 14.99 | 14.54 | 15.32 | 14.59 |
| `ink` on `sage` (>=4.5) | 9.28 | 11.32 | 15.94 | 16.31 | 13.16 | 11.15 | 12.15 | 11.35 |
| `muted` on `paper` (>=4.5) | 5.51 | 7.49 | 7.32 | 8.10 | 7.79 | 6.37 | 6.53 | 6.00 |
| `muted` on `surface` (>=4.5) | 6.17 | 6.68 | 7.85 | 8.45 | 7.15 | 7.21 | 7.23 | 6.66 |
| `muted` on `sage` (>=4.5) | 5.04 | 5.82 | 6.63 | 6.96 | 6.28 | 5.53 | 5.73 | 5.18 |
| `on-accent` on `accent` (>=4.5) | 9.09 | 9.56 | 6.47 | 17.93 | 8.84 | 7.77 | 10.04 | 8.79 |
| `accent` on `paper` (>=4.5) | 8.12 | 9.56 | 6.03 | 17.18 | 8.84 | 6.87 | 9.06 | 7.93 |
| `accent` on `surface` (>=4.5) | 9.09 | 8.52 | 6.47 | 17.93 | 8.11 | 7.77 | 10.04 | 8.79 |
| `accent` on `sage` (>=4.5) | 7.43 | 7.43 | 5.46 | 14.77 | 7.12 | 5.96 | 7.96 | 6.84 |
| `gold-text` on `paper` (>=4.5) | 5.61 | 9.34 | 6.38 | 7.21 | 11.39 | 6.01 | 6.39 | 6.42 |
| `gold-text` on `surface` (>=4.5) | 6.29 | 8.33 | 6.85 | 7.53 | 10.46 | 6.81 | 7.08 | 7.12 |
| `gold-text` on `sage` (>=4.5) | 5.13 | 7.26 | 5.78 | 6.20 | 9.18 | 5.22 | 5.62 | 5.54 |
| `correct-text` on `paper` (>=4.5) | 5.77 | 9.35 | 8.49 | 8.73 | 9.82 | 6.67 | 7.44 | 7.30 |
| `correct-text` on `surface` (>=4.5) | 6.47 | 8.33 | 9.11 | 9.11 | 9.02 | 7.55 | 8.24 | 8.09 |
| `wrong-text` on `paper` (>=4.5) | 6.35 | 7.30 | 7.75 | 7.96 | 7.67 | 7.33 | 8.26 | 8.10 |
| `wrong-text` on `surface` (>=4.5) | 7.11 | 6.51 | 8.31 | 8.31 | 7.04 | 8.29 | 9.14 | 8.98 |
| `review-text` on `paper` (>=4.5) | 6.01 | 9.36 | 8.46 | 8.69 | 10.06 | 6.36 | 7.59 | 7.44 |
| `review-text` on `surface` (>=4.5) | 6.73 | 8.34 | 9.07 | 9.07 | 9.24 | 7.20 | 8.41 | 8.26 |
| `missed-text` on `paper` (>=4.5) | 5.78 | 8.11 | 8.74 | 8.85 | 8.52 | 6.97 | 7.76 | 7.61 |
| `missed-text` on `surface` (>=4.5) | 6.47 | 7.23 | 9.37 | 9.24 | 7.82 | 7.89 | 8.59 | 8.44 |
| `focus-ring` on `paper` (>=3.0) | 8.12 | 9.56 | 6.03 | 17.18 | 8.84 | 6.87 | 9.06 | 7.93 |
| `focus-ring` on `surface` (>=3.0) | 9.09 | 8.52 | 6.47 | 17.93 | 8.11 | 7.77 | 10.04 | 8.79 |
| `focus-ring` on `sage` (>=3.0) | 7.43 | 7.43 | 5.46 | 14.77 | 7.12 | 5.96 | 7.96 | 6.84 |
| `border-interactive` on `paper` (>=3.0) | 3.53 | 3.85 | 4.26 | 4.89 | 3.68 | 3.80 | 4.08 | 3.63 |
| `border-interactive` on `surface` (>=3.0) | 3.95 | 3.44 | 4.57 | 5.10 | 3.38 | 4.30 | 4.51 | 4.02 |

### 2.5 Offline Font, KaTeX & CSP Plan (`firebase.json` `font-src 'self'`)

1. **Deduplicate `@font-face` (`tokens.css:1-17` vs `base.css:5-19`):** Keep a single canonical `@font-face` block in `tokens.css` (and remove the duplicate block in `base.css`), listing lightweight `.woff2` (`dmsans-latin.woff2` ~37 KB, `lora-latin.woff2` ~38 KB) **before** `.ttf` (`~212-240 KB`) with `font-display: swap;`.
2. **Deduplicate KaTeX CSS (`index.html:12` vs `src/main.tsx:5`):** Keep `import 'katex/dist/katex.min.css';` in `src/main.tsx` so Vite bundles KaTeX styles and font assets uniformly across Vitest, dev, and production under `'self'`, and remove the duplicate `<link rel="stylesheet" href="/katex/katex.min.css" />` in `index.html:12` (retaining `scripts/bundle-katex-fonts.ts` in `prebuild` for self-hosted `public/fonts/katex/`).
3. **Zero-Network `--font-mono` & Per-Theme Typography Pairing:**
   - Add `--font-mono: ui-monospace, 'SFMono-Regular', 'Cascadia Mono', 'Segoe UI Mono', Menlo, Consolas, 'Liberation Mono', monospace;` (zero external requests, `font-src 'self'` compliant).
   - Add `--font-heading` (default `var(--font-serif)`) and `--font-body` (default `var(--font-sans)`) on `:root`. In `swiss-tear-sheet`, `bipolar-monochrome`, and `carbon-obsidian`, override `--font-heading: var(--font-sans);` with tighter display tracking (`-0.02em`) and stronger weights (`600-700`).

---

## 3. Smart-Notes & Active Recall Integration (R3)

### 3.1 Emoji-Free Ahrens + PARA Tier System & Blueprint Mapping

Polaris enforces zero UI emojis and zero em-dashes (`docs/DESIGN_SYSTEM.md` §9, `docs/CODE_STYLE.md` §9, `scripts/validate-content.ts:13-26`). All 12 icon-prefixed headings from the `smart-notes` blueprint reference are standardized into emoji-free Polaris text and badge labels:

| Blueprint Role | Emoji-Free Polaris Component / Label | Styling Cue |
|---|---|---|
| Source Literature Title | `Literature:` `<Title>` (`Badge`: `Literature`) | `--sage` tint + `--ink` |
| Core Thesis | `Core Thesis (Own Words)` | Editorial section heading |
| Key Claims & Cues | `Key Claims & Cues` | Hairline list |
| Permanent Notes Spawned | `Permanent Notes Spawned` | `[[wikilink]]` chips |
| Atomic Concept Title | `Concept:` `<Title>` (`Badge`: `Permanent / Atomic`) | `--green` / `--accent` marker |
| Feynman Intuition | `Feynman Gap-Check (Plain Intuition)` | Left-accent editorial callout (`--accent`) |
| Formal Rule / Boundary | `Formal Rule, Equations & Boundary Conditions` | Structured SOI block |
| Common Traps & Edge Cases | `Mistake / Trap Warning` | Left-accent callout (`--review` / `--wrong`) |
| Closed-Book Recall | `Active Recall Check (Closed-Book)` | `ActiveRecall` blur-to-reveal block |
| Connected Concepts | `Connected Concepts` | Resolved `[[wikilinks]]` strip |
| Trap Entry Title | `Trap:` `<Title>` (`Badge`: `Mistake / Trap`) | `--wrong-text` / `--review-text` |
| Rapid-Revision Output | `Rapid-Revision Visual` (`Badge`: `Rapid-Revision Visual`) | Formula sheet / trap summary |

**`NoteTier` Taxonomy (`src/domain/smart-notes.ts`):**
- `'permanent'` -> `Permanent / Atomic`
- `'literature'` -> `Literature`
- `'mistake-trap'` -> `Mistake / Trap`
- `'rapid-revision'` -> `Rapid-Revision Visual`

### 3.2 `ActiveRecall` Blur-to-Reveal & Cognitive Mechanics

- **`ActiveRecall` (`src/ui/ActiveRecall.tsx`):**
  - Renders closed-book recall items, final answer keys, and individual derivation steps occluded by default (`filter: blur(6px); user-select: none;` paired with an explicit accessible toggle button carrying `aria-expanded={isRevealed}` and descriptive label such as `"Reveal step 1"` / `"Hide step 1"`).
  - Supports click, `Enter`, and `Space` per item, plus a section-level **`Reveal All`** / **`Hide All`** toggle button (`>= 44px`).
  - Plain text remains searchable/verifiable in DOM accessibility flow only when revealed or via structured container contracts without breaking `screen.getByText(...)` assertions on rendered plain strings where tests expect visible text.
- **SOI Rule Scaffolding (`Select -> Organize -> Integrate`):**
  - Structured 3-part frame (`Core Claim in Own Words`, `Boundary Conditions`, `Connected Concepts`) used in `MissionsView` and `TrackerView` Syllabus Grid notes.
- **Feynman Gap-Check & Mistake/Trap Callouts (`src/ui/SmartNoteCallout.tsx`):**
  - Left-bordered (`3px solid var(--accent)` or `var(--review)` / `var(--wrong)`), zero-emoji editorial callouts paired directly with `PracticeView`'s `mistake-root-cause-panel` (`data-testid="root-cause-*"`) and `BlunderBookPanel` entries.

### 3.3 Route-by-Route Smart-Notes Integration & Exam Mode Proof

1. **`PracticeView` (`src/features/practice/PracticeView.tsx:1260, 1306`):**
   - **Strict Exam Mode Gate:** All Active Recall blur-to-reveal panels, `Reveal All / Hide All`, Feynman Gap-Check, Mistake/Trap callouts, and solution `[[wikilinks]]` render ONLY when `mode === 'practice' || isSubmitted`. In `mode === 'exam' && !isSubmitted`, the solution/Active Recall tree is completely omitted from the DOM, and `"Copy AI Prompt"` remains gated.
   - **Scoring & `contentHash` Integrity:** `scoreAttempt()` and `computeQuestionHash()` remain untouched.
2. **`MissionsView` (`src/features/missions/MissionsView.tsx`):**
   - Migrate all 6 plain `<p>`/`<li>` mission text sites (`:389, 401-403, 409-411, 422, 447-449, 481`) to `<MathMarkdown content={...} />` / `<KaTeXView inline />` so KaTeX equations and `[[wikilinks]]` render across all 39 missions.
   - Display `NoteTier` badge, SOI Scaffold, Feynman Gap-Check, Common Traps callout, and closed-book `recallPrompts` with `ActiveRecall` + `Reveal All / Hide All`.
3. **`FocusView` (`src/features/focus/FocusView.tsx:620-702`):**
   - Migrate `mission.studySteps[i].body` (`:657-659`) to `<MathMarkdown />`.
   - Add an optional collapsible Feynman / Active Recall reflection check inside the active Mission checklist card. Per `docs/PRD.md` §6.3, `"Finish and Score Session"` remains unconditionally enabled and `evaluateRunCredit()` is unaffected.
4. **`TrackerView` (`Syllabus Grid` at `:435-442` & `BlunderBookPanel.tsx:239-280`):**
   - Add a `>= 44px` `"Edit Note"` trigger per Syllabus Grid topic row opening a Smart-Notes editor dialog/drawer (`NoteTier`, own-words SOI summary, boundary conditions, Feynman check, recall prompts, `[[wikilinks]]`) stored inside `TopicProgress` (`polaris.topicProgress.v1`).
   - In `BlunderBookPanel`, render `entry.note` through `MathMarkdown`, tag cards with `Mistake / Trap` badge, and support optional structured Symptom / Root Cause / Fix Heuristic / Re-derivation Test fields with `ActiveRecall` blur-to-reveal + `Reveal All / Hide All` in the toolbar (preserving plain-text DOM matching for existing `workflows-scenarios.e2e.test.tsx` assertions).

### 3.4 Math-Safe `[[wikilinks]]` Parser, Deterministic Resolver & Fallback

- **Math-Safe React Pipeline (`MathMarkdown.tsx` + `WikilinkText.tsx`):**
  1. Split input into ordered segments: display math (`$$...$$`), inline math (`$...$`), and non-math prose. Never parse `[[...]]` inside math delimiters so expressions like `$x \in [[0, 1]]$` are never altered.
  2. Inside prose segments only, match `\[\[([^\[\]\n]+?)\]\]`.
  3. Render prose/math via `KaTeXView` (`inline`) and render each wikilink as a native React `<button type="button" className="polaris-wikilink">` wired to React Router `useNavigate()`.
  4. **Zero `DOMPurify` Relaxation:** `KaTeXView.tsx:54-80` keeps its strict `ALLOWED_TAGS` and `ALLOWED_ATTR` unchanged, preserving XSS protections verified in `tests/ui/KaTeXView.test.tsx`.
- **Deterministic Resolver (`resolveWikilink(rawTarget, context)` in `src/domain/smart-notes.ts`):**
  - Supports `[[topic-id]]`, `[[Topic Title]]`, `[[target|Display Label]]`, `[[mission:<id>]]`, `[[blunder:<id>]]`, and `[[subject:<id>]]`.
  - Resolution order for unprefixed targets: exact `topic.id` -> case-insensitive `topic.name.trim()` -> unique slug-normalized match -> `contentLoader.getMission(rawTarget)`.
  - Resolved routes:
    - Topic/Mission -> `/missions?topicId=<id>` (with quick popover action or direct navigation)
    - Blunder -> `/tracker?tab=blunders&blunderId=<id>`
    - Subject -> `/practice?tab=subject&subjectId=<id>`
  - **Unresolved Fallback:** Renders `.polaris-wikilink--unresolved` (`border-bottom: 1px dashed var(--muted)`, `aria-label="<label> (unlinked)"`). Activating it opens an accessible inline popover/status note (`"Unlinked reference: '<rawTarget>' does not match a syllabus topic, mission, or blunder entry."`) with a link to `/tracker`. Never throws or navigates to a 404.

### 3.5 Backward-Compatible Zod Schemas & Storage

- All new Smart-Notes fields on `MissionSchema`, `QuestionSchema`, `TopicProgressSchema`, and `BlunderEntrySchema` are strictly `.optional()`, so all 39 missions, `gate-ec-2024.json`, and `schemaVersion: 1` backups validate unchanged.
- `USER_CACHE_KEYS` in `local-cache.ts` stays at length 11 (`TopicProgress` and `BlunderEntry` hold user Smart-Notes inside existing storage collections).
- `scripts/validate-content.ts` will scan optional `feynmanIntuition`, `trapNote`, `commonTraps`, and `recallPrompts` fields and reject Unicode emoji pictograph ranges in `content/`.

---

## 4. UX Laws, Layout Redesign & Interruptible Motion (R4)

### 4.1 0-Card Hairline Layout (`data-layout="hairline|card"`) & Fibonacci Grids

- **`data-layout="hairline"` (default editorial mode) vs `data-layout="card"`:** Controlled via semantic CSS tokens (`--panel-bg: transparent` vs `var(--surface)`, `--panel-border: none` + `border-top/bottom: 1px solid var(--line)` vs `1px solid var(--line)`, `--panel-radius: 0` vs `var(--radius-lg)`).
- **Route-by-Route Fibonacci Proportions (`1:1.618` / `3:5:8`) & Overflow Fixes:**
  1. `/`: `1.618fr : 1fr` desktop hero split (`>= 768px`) + 3-metric hairline strip.
  2. `/missions`: Draw bar -> `5:8` Mission Sheet split (metadata/why/scope/outcome left, start/steps/Smart-Notes/accept right).
  3. `/focus`: Centered `240x240` inline SVG ring; `5:8` split on desktop when active mission checklist + reflection panel is shown.
  4. `/practice`: Replace hardcoded `gridTemplateColumns: '1fr 280px'` (`PracticeView.tsx:992`, mobile overflow hazard) with `minmax(0, 1.618fr) minmax(280px, 1fr)` collapsing to 1 column at `<= 960px`.
  5. `/tracker`: Hairline KPI strip + `.table-container` with `position: sticky; left: 0;` first column + `minmax(min(300px, 100%), 1fr)` blunder entries.
  6. `/skills`: Fix `minmax(320px, 1fr)` (`SkillsView.tsx:53`, overflows `320px` viewport padding) to `minmax(min(300px, 100%), 1fr)` + `3:5` activity layout on wide desktop.
  7. `/settings`: `5:8` split (Theme & Layout Switcher left, Profile/Backup/Session right).

### 4.2 Complete UX Law Remediation Inventory

1. **15 Sub-44px Touch Target Fixes (Fitts's Law `min-height: 44px; min-width: 44px`):**
   - `MissionsView.tsx:227, 247` (`Include Mastered`, `Bias toward low-confidence` checkbox `<label>` wrappers)
   - `FocusView.tsx:455, 458` (Abandon confirm `Yes, Abandon` & `Cancel` removing `minHeight: '36px'`)
   - `FocusView.tsx:653` (Mission study step `<label>`)
   - `PracticeView.tsx:544-569` (`Full Papers` / `Topic Practice` scope buttons)
   - `PracticeView.tsx:728-743` (`View Year-wise Weightage Breakdown` accordion toggle)
   - `PracticeView.tsx:1125-1144` (`data-testid="root-cause-*"` chips)
   - `PracticeView.tsx:1278, 1287, 1297` (`Show Solution and Working`, `Copy AI Prompt`, `Start mission for this topic` removing `minHeight: '40px'`)
   - `PracticeView.tsx:1432` (Question Palette buttons raised to `44px`, grid `repeat(4, minmax(44px, 1fr))` or `repeat(auto-fill, minmax(44px, 1fr))`)
   - `GateCalculator.tsx:428-621` (Keypad keys `>= 44px` even at `320px` via compact mobile dialog padding + horizontal scroll / responsive wrap)
   - `TrackerView.tsx:343, 361` (`Tier`, `Status` filter selects removing `minHeight: '36px'`)
   - `TrackerView.tsx:451` (`Lectures Done` number input)
   - `TrackerView.tsx:459-500` (`R1`, `R2`, `R3` buttons using `.tracker-r-btn` `44x44` + `aria-pressed`)
   - `TrackerView.tsx:507, 519` (`Formula Sheet`, `Topic Status` selects)
   - `StudyPlanPanel.tsx:153, 174, 203` (`Goal`, `Exam Date`, `Daily Minutes` inputs)
   - `StudyPlanPanel.tsx:221-240` (Active Study Days checkbox `<label>` wrappers)
2. **6 Uppercase Wide-Tracked Label Removals (`DESIGN_SYSTEM.md` §3):**
   - `src/styles/layout.css:88-89` (`.polaris-rail-section-title`)
   - `MissionsView.tsx:350-351` (`"Topic Mission"`)
   - `FocusView.tsx:439` (`"Active Session · Topic Mission"`)
   - `PracticeView.tsx:430` (paper/question count eyebrow)
   - `CountdownView.tsx:198` (`"EXAM TARGET"` -> `"Exam target"`)
   - `SkillsView.tsx:190` (`ev.kind.replace('_', ' ').toUpperCase()` -> sentence-case label)
3. **Monospace `--font-mono` + `tabular-nums` Continuity:**
   - Apply `font-family: var(--font-mono); font-variant-numeric: tabular-nums;` across Countdown dates/days/pace (`CountdownView.tsx:125-165, 206, 220, 239`), `#custom-limit` (`MissionsView.tsx:504-518`), `#task-minutes`/`52px` timer/`#test-score-input` (`FocusView.tsx:351-359, 564, 684-692`), stopwatch/`#nat-answer` (`PracticeView.tsx:1027, 1216-1235`), `GateCalculator` displays (`:389-417`), Tracker/Sprint/TestSeries/StudyPlan numeric & date inputs, and swatch hex codes.
4. **10 Per-Field Inline Validation Upgrades (`FieldError.tsx`):**
   - Add `aria-invalid="true"`, `aria-describedby="<id>-error"`, and inline `--wrong-text` error text on blur/submit across `CountdownView`, `MissionsView`, `FocusView`, `PracticeView` (`#nat-answer`), `TrackerView` mock modal, `SprintPanel` modal/table, `TestSeriesPanel` modal, `BlunderBookPanel` modal, `StudyPlanPanel`, and `SettingsView` (`#display-name`), while **preserving** all existing `role="alert"` top banners in Tracker modals.
5. **Focus Trap & Focus Return (`Dialog.tsx` & `Shell.tsx`):**
   - `Dialog.tsx`: Add `Tab`/`Shift+Tab` focus cycling among visible enabled focusable descendants, keeping `Escape` and `previouslyFocusedRef` restore.
   - `Shell.tsx`: Add `aria-modal="true"`, `Tab`/`Shift+Tab` focus trap, `document.body.style.overflow = 'hidden'`, initial focus move on open, and focus return to `.polaris-mobile-menu-trigger` on close.
6. **CSS Extraction (`CODE_STYLE.md` §7):**
   - Extract static inline style objects into co-located CSS files for 13 components (`Button.css`, `Dialog.css`, `Tabs.css`, `Badge.css`, `CountdownView.css`, `MissionsView.css`, `FocusView.css`, `PracticeView.css`, `GateCalculator.css`, `DiagramModal.css`, `SkillsView.css`, `SettingsView.css`, `StudyPlanPanel.css` + remaining `TrackerView.tsx` blocks), retaining inline styles strictly for runtime values (progress widths, SVG `strokeDashoffset`).

### 4.3 Motion Dependency Choice & Architecture

- **Library Choice:** `motion` (`motion/react` v12.x, React 19 compatible) using `<LazyMotion features={domAnimation}>`, `m.*` primitives, `AnimatePresence`, and `<MotionConfig reducedMotion="user">`.
- **Why `motion` over pure CSS/WAAPI:** Conditionally unmounted surfaces (`Dialog.tsx:54`, `Shell.tsx:167`, `ActiveRecall` disclosures) cannot run CSS exit transitions cleanly on unmount, and spring-based `m` transitions are natively **interruptible** on rapid toggle/route changes and **origin-aware** (`initial` -> `animate` -> `exit` from trigger context or sheet edge).
- **Bundle Budget:** `LazyMotion` + `domAnimation` + `m` adds ~4.6 KB min+gzip for the core runtime; `vite.config.ts` isolates it in `manualChunks: { ..., motion: ['motion'] }` well under `chunkSizeWarningLimit: 600`.
- **Reduced Motion & Timer Invariants:**
  - `<MotionConfig reducedMotion="user">` combined with `@media (prefers-reduced-motion: reduce)` in `base.css` guarantees instant state transitions with zero stuck opacity/transform.
  - `FocusView`'s countdown ring remains 100% zero-dependency inline SVG `<circle>` + `stroke-dashoffset` CSS transition, and `.mission-card--settling` stays intact for `missions-r4.test.tsx`.

---

## 5. Milestone Implementation Sequence & Verification Plan (R1)

### 5.1 Sequenced Execution Roadmap

- **M2 (Theme Engine, Style Atlas Switcher & Contrast Tooling):**
  - Implement `src/domain/themes.ts` (`UserTheme` 9-member union, categories, metadata), update `schemas.ts` & `local-cache.ts` (`isValidUserTheme`, `polaris.layout.v1`), define all 8 `[data-theme]` palettes + `--accent`/`--border-interactive`/`--font-mono`/`--font-heading` in `tokens.css` (deduplicating `@font-face` and removing duplicate KaTeX `<link>` in `index.html`), build `SettingsView` + `Shell` theme/layout switcher with `All/Light/Dark/Study` filters & `<400ms` swatch hex copy, and update `scripts/check-contrast.ts` to validate all 8 themes (208 checks).
- **M3 (Layout Redesign, UX Laws & Interruptible Motion):**
  - Install `motion`, configure `vite.config.ts` `motion` chunk + `<LazyMotion>` + `<MotionConfig reducedMotion="user">`, add `Tab`/`Shift+Tab` focus traps & origin-aware motion to `Dialog.tsx` and `Shell.tsx` mobile sheet + `Tabs.tsx` shared indicator, implement `[data-layout="hairline|card"]` and Fibonacci grids across all 7 routes (fixing `PracticeView` & `SkillsView` overflow), fix all 15 sub-44px targets, remove all 6 uppercase labels, enforce `--font-mono` `tabular-nums`, add `FieldError` per-field inline validation on all 10 forms, and extract the 13 CSS files.
- **M4 (Smart-Notes Cognitive Layer & Study/Practice Integration):**
  - Implement `src/domain/smart-notes.ts` (`NoteTier`, math-safe `parseWikilinks`, `resolveWikilink` + unresolved popover fallback), `ActiveRecall.tsx` (blur-to-reveal + `Reveal All / Hide All`), `SmartNoteCallout.tsx`, `WikilinkText.tsx`, and `MathMarkdown.tsx` prose-only segment splitter (keeping `DOMPurify` strict in `KaTeXView.tsx`). Integrate into `PracticeView` (strictly gated on `mode === 'practice' || isSubmitted`), `MissionsView` (including migrating 6 plain `<p>`/`<li>` fields), `FocusView` (study step math + non-blocking Feynman reflection), and `TrackerView` (`Syllabus Grid` notes editor + `BlunderBookPanel`). Extend `schemas.ts` (optional fields) and `validate-content.ts` (emoji check + optional field scan).
- **M5 (Final Verification, E2E Tiers 1-4, Tier-5 Hardening & Live Browser Audit):**
  - Complete and pass opaque-box E2E tests (`vitest.e2e.config.ts`), execute Tier-5 adversarial hardening, pass all 8 CLI gates, and complete live Chrome DevTools MCP audit across viewports and themes.

### 5.2 Automated CLI Verification Matrix

Every milestone gate and final M5 signoff runs all 8 commands from the repository root:

1. `npm run typecheck` (`tsc --noEmit`, strict + `noUncheckedIndexedAccess`)
2. `npx tsc -p tsconfig.e2e.json --noEmit` (E2E TypeScript validation)
3. `npm run check:contrast` (all 8 themes, `>= 4.5:1` text, `>= 3.0:1` UI)
4. `npm run content:check` (all 39 missions, `gate-ec-2024.json` verified hashes, zero emojis/em-dashes/banned words)
5. `npm run test:rules` (5 MB guard, `schemaVersion` check, append-only events)
6. `npm test` (Vitest unit & component suite, including new M2-M4 coverage)
7. `npx vitest run --config vitest.e2e.config.ts` (Tiers 1-4 opaque-box E2E suite + Tier-5 hardening)
8. `npm run build` (`prebuild` KaTeX font bundling + `tsc && vite build`, offline asset & chunk verification)

### 5.3 Live Chrome DevTools MCP Inspection Checklist (M5)

Run against `vite preview` serving `dist/` via `chrome-devtools` MCP:
1. **Responsive Viewports & Zero Overflow:** Inspect `320x800`, `390x844`, `768x1024`, and `1280x800` across all 7 routes (`/`, `/missions`, `/focus`, `/practice`, `/tracker`, `/skills`, `/settings`), verifying `document.documentElement.scrollWidth <= window.innerWidth` (tables scroll inside `.table-container`).
2. **Theme & Layout Matrix:** Switch across `light`, `dark`, and `study` themes (all 8 themes) in both `hairline` and `card` layouts; verify KaTeX rendering, swatch copy feedback, and Focus SVG countdown ring.
3. **`prefers-reduced-motion: reduce` Emulation:** Emulate reduced motion and confirm `Shell` mobile sheet, `Dialog` modals, `Tabs`, Mission settle, and `ActiveRecall` disclosures transition instantaneously with zero stuck opacity or transform.
4. **Computed Touch Target Audit:** Measure `getBoundingClientRect()` on interactive controls (`button, a, input, select, [role="tab"]`) across routes to confirm `>= 44px` minimum hit targets.
5. **Console & CSP Network Cleanliness:** Confirm 0 console errors, 0 React warnings, 0 failed network requests, and 0 external font/CDN requests violating `firebase.json` CSP `font-src 'self'`.
