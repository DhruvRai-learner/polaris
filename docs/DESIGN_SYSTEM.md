# Polaris design system

[Constellation V2 preview](polaris-preview.png) · [Tokens](../src/styles/tokens.css) · [Shell](../src/app/Shell.tsx) · [Layout](../src/styles/layout.css) · [Math styles](../src/styles/study-math.css)

## Brand identity

Lead with the study decision. Today pairs a compact constellation countdown with the pinned exam and nearest deadline. Keep the next study action visible above the phone navigation. Use forest green, warm paper, restrained gold and legible figures. Avoid decorative grids, neon effects, purple gradients, stock illustrations and invented data.

Use [the supplied artwork](../public/brand/) at its original aspect ratio. The expanded rail pairs the compass-star and wordmark. The collapsed rail uses the small star. The gold star over the i belongs to the wordmark artwork. Do not reconstruct it with live text. The countdown uses `Constellation-gold.svg` as decoration and carries its information in accessible text.

| Theme | Logo variant |
| --- | --- |
| Light and other light themes without an exception | `primary` |
| Dark themes without an exception | `reverse` |
| Swiss Tear Sheet and Bipolar Monochrome | `black` |
| Carbon Obsidian | `white` |

Use `alt="Polaris"` on a stand-alone wordmark. Give redundant decorative stars an empty alt attribute. Reserve primary emphasis for the action the student can take now.

## Color tokens

Set `data-theme` on the document. Components consume semantic variables so the same markup works in light, dark, Swiss Tear Sheet, Bipolar Monochrome, Carbon Obsidian, Vintage Engineering, Editorial Ivory and Fountain Pen. Use [the theme registry](../src/domain/themes.ts) for IDs and labels.

| Token | Light | Dark | Purpose |
| --- | --- | --- | --- |
| `--paper` | `#f8f5ec` | `#003d31` | Page |
| `--surface` | `#fffdf7` | `#10382e` | Dialogs, sheets and solid panels |
| `--sage` | `#e8efe3` | `#144237` | Quiet emphasis |
| `--ink` | `#10382e` | `#fffdf7` | Headings and body |
| `--muted` | `#56655b` | `#c1d4c8` | Secondary text |
| `--line` | `#dfdbcd` | `#356057` | Decorative separators |
| `--border-interactive` | `#7c8176` | `#7a9f90` | Visible control boundaries |
| `--green` / `--on-green` | `#07553f` / `#fffdf7` | `#efc56d` / `#003d31` | Primary fill and foreground |
| `--gold` / `--gold-text` | `#efc56d` / `#89601a` | `#efc56d` / `#efc56d` | Decoration and readable gold copy |
| `--constellation-sky` | `#003d31` | `#052b24` | Compact countdown background |

Pair `--accent` with `--on-accent`. Use the foreground variants `--correct-text`, `--wrong-text`, `--review-text` and `--missed-text` with an explicit status label. A student must be able to distinguish an unscored attempt from a wrong answer without color.

## Typography

[Local fonts](../public/fonts/) supply Cormorant Garamond for editorial headings and Manrope for controls and reading. Use `--font-heading` and `--font-body` so individual themes can override the stack. Use `--font-mono` and tabular numerals for timer digits and aligned results. Preserve the bundled KaTeX fonts, glyph spacing and math baselines inside calculations.

| Role | Size / line height in px | Typical use |
| --- | --- | --- |
| `display` | 40 / 48 | Date or main figure |
| `h1` | 32 / 40 | Page title |
| `h2` | 24 / 32 | Section heading |
| `h3` | 19 / 26 | Topic or panel title |
| `body` | 16 / 24 | Explanations and forms |
| `small` | 14 / 20 | Secondary details |
| `label` | 13 / 18 | Compact labels |

Use `--text-body` with `--lh-body` and the matching role aliases for other sizes. Respect `--measure-max` of 70ch for long prose. Contain wide equations within the note and keep the document width stable. Never transform line breaks inside rendered SVG paths.

## Spacing, radius and elevation

Use an 8px rhythm for the major layout. The existing token scale has a 4px base for finer alignment.

| Use | Tokens | Values |
| --- | --- | --- |
| Inline details | `--space-1`, `--space-2`, `--space-3` | 4, 8, 12px |
| Controls and groups | `--space-4`, `--space-5`, `--space-6` | 16, 20, 24px |
| Sections and outer space | `--space-7` through `--space-10` | 32, 40, 56, 80px |
| Corners | `--radius-control`, `--radius-card`, `--radius-modal` | 4, 8, 14px |

The hairline layout uses dividers and transparent panels. Card mode switches the panel tokens to a solid surface with a border and large radius. Use `--shadow-lift` sparingly for floating layers. Preserve opaque dialog and coach backgrounds.

## Components and Lucide icons

| Component | Interaction contract |
| --- | --- |
| [Button](../src/ui/Button.tsx) | Primary, secondary, quiet or danger. Use action labels, visible disabled states and a 44px minimum hit area. |
| [Dialog](../src/ui/Dialog.tsx) and mobile sheet | Name the surface, move focus in, cycle through enabled controls, exclude inert descendants, close on Escape and restore focus. |
| [Tabs](../src/ui/Tabs.tsx) | Expose selected state, keyboard movement and panel relationships. Preserve the selected view when switching to a phone selector. |
| [FieldError](../src/ui/FieldError.tsx) and [StateBlock](../src/ui/StateBlock.tsx) | Label inputs, connect errors with `aria-describedby` and `aria-invalid`, and give an actionable recovery step. |
| [ActiveRecall](../src/ui/ActiveRecall.tsx), [WikilinkText](../src/ui/WikilinkText.tsx) and [SmartNoteCallout](../src/ui/SmartNoteCallout.tsx) | Keep hidden answers inert, preserve unresolved links as readable text and distinguish a mistake from a hint. |
| Focus | Show time remaining or overdue in numbers and words. Signal the last 10% with a text cue and keep Finish usable after the deadline. |

The current shell uses inline SVGs in `NavIcon` and shared components such as [StarMarker](../src/ui/StarMarker.tsx). Lucide is an optional visual reference for simple line icons. No Lucide package is installed. Reuse the existing shapes and stroke treatment. Give icon-only buttons accessible names and hide redundant SVGs from assistive technology.

## Breakpoints

| Width | Layout to check |
| --- | --- |
| 320–360px | Allow wrapping, preserve the primary action, keep text and dialogs inside the viewport. |
| Up to 640px | Practice uses a section selector. Practice options exposes the calculator and scope controls. |
| Up to 700px | Tracker switches to its compact view selector. Verify both 700px and 701px. |
| Up to 768px | Today, Missions, Practice and Tracker occupy the bottom navigation. Use the header timer for Focus and the menu for other destinations. |
| From 769px | Desktop rail collapses to 56px and expands to 184px through 1100px, then 200px. Test short screens at 680px and 560px height. |
| Wide screens | Respect the 1120px content token where applicable. Use the extra space for related study information and readable line lengths. |

## Motion, accessibility and voice

- Use [Motion preferences](../src/ui/motion.tsx) and [theme selection](../src/ui/selectTheme.ts) for interruptible transitions. The normal UI duration token is 180ms. Provide immediate changes for reduced motion or unsupported view transitions. Avoid ambient loops.
- Keep the Focus ring tied to timestamp-derived progress. Timer digits stay still. A missed session offers a new slot without shaming the student.
- Use native buttons, links and labels. Follow visual order in the keyboard sequence. Preserve the 2px ring and 2px offset. Support zoom. Give question diagrams useful descriptions.
- Target 4.5:1 contrast for normal text and 3:1 for large text and essential boundaries. Run `npm run check:contrast` across all eight themes, then inspect real controls in context.
- Use short, specific copy such as “Start Focus” or “Choose an exam”. For loading, empty and error states, say what is happening and what the learner can do. Avoid emoji, sales language and em dashes.
