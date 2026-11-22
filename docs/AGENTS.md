# Polaris: Instructions for AI coding assistants

Read this file first, every session. It routes you to the other docs and sets the rules.

## 1. Project in one paragraph

Polaris is a study website for ECE aspirants (GATE ECE first, then RRB JE, then SSC JE once its branch is confirmed). It has days-remaining counters, trackers, PYQ practice, a random topic picker that produces missions with deadline timers, and skills that level up and down from real activity. Stack: Vite, TypeScript, React, Firebase Auth and Firestore, plain CSS tokens.

## 2. Read order

1. `docs/PRD.md`: what and why. Open questions at the end are not decided.
2. `docs/ARCHITECTURE.md`: layers, layout, flows.
3. `docs/DATABASE.md`: entities and rules for content.
4. `docs/DESIGN_SYSTEM.md`: tokens and UI rules. Read before any screen.
5. `docs/SECURITY.md`: rules, secrets, privacy. Read before touching auth, rules, import or rendering of content.
6. `docs/CODE_STYLE.md` and `docs/TESTING.md`: before writing or reviewing code.

If a task touches a topic, read that doc fully. Do not work from memory of these docs.

## 3. Workflow

1. State which docs you read and the task in one sentence.
2. If requirements are unclear and the answer changes what gets built, ask one question. Otherwise state your assumption and proceed.
3. Plan small steps. Each step leaves the app working.
4. Write the test with the code (pure domain code first).
5. Run: typecheck, lint, `content:check`, tests. Fix before moving on.
6. Run the app and click what you changed, in both themes and at 390px. Record the click-through (element and result).
7. Report what changed, what you verified, what you did not.

The R-xx references in these docs are rules from the antislop skill set (the core rules R-01 to R-40 and its UI skill). Antislop mode for this project is **After**: build to the docs, then audit as described in TESTING.md section 8. Still follow the core rules while building: ask before creating assets, no fabricated content, run the Delivery Gate before delivering.

## 4. Hard rules

- **No invented content.** Never create questions, answer keys, quotes, testimonials, statistics, names, dates or achievements. Use real data from `content/` or leave it empty with an honest placeholder (`[REAL DATA]`, "Coming soon").
- **Answer keys are sacred.** Do not edit `answer`, `options` or `stem` of any `verified` question. Import scripts may write `source-key`, `needs-review` or `none` only. Only the owner marks `verified`.
- **Only verified answers score.** Do not add code that scores any other status.
- **Mission text is draft until reviewed.** New mission files get `reviewStatus: draft` and show the draft label.
- **No assets without asking.** Do not create a logo, avatar, illustration or icon set. Use text placeholders. The existing `mark.svg` may be used once the owner confirms it.
- **Do not hardcode the owner's name** or any personal data in source.
- **No patch scripts.** Do not add features by running a script that rewrites source or CSS. Write the code where it belongs.
- **No analytics, trackers or additional third-party scripts** beyond the exceptions listed in SECURITY.md section 5, without a new approved note there.
- **No em dashes, emoji or marketing buzzwords** in user-facing text.
- **Nav items and controls must work.** No link to a page that does not exist. No button that does nothing.
- **Time is injected.** Domain functions take `now` and `random` as arguments.
- **Do not copy the old builds.** `reference/` material (old Polaris, GATE ledger, OIR files) is read-only. Port data with scripts that keep source references.

## 5. Validation checklist (before you say "done")

- [ ] Typecheck, lint and format pass
- [ ] `npm run content:check` passes
- [ ] Unit, component and rules tests pass; new behaviour has tests
- [ ] The feature has loading, empty, error and ready states
- [ ] Keyboard-only use works; focus ring is visible; Escape closes dialogs
- [ ] Both themes checked; contrast script passes
- [ ] 320, 390, 768, 1280 widths: no horizontal scroll, targets 44px or more
- [ ] No console errors during the click-through
- [ ] No fabricated numbers or text; every figure traces to data
- [ ] Reduced-motion behaviour checked
- [ ] Click-through list recorded with the result of each control
- [ ] Anything not tested is stated

## 6. When sources conflict

Priority: the owner's latest instruction, then PRD.md, then ARCHITECTURE.md and DATABASE.md, then DESIGN_SYSTEM.md, then the rest. If two docs disagree, or a task contradicts a doc, ask. Do not pick silently. Record the answer in the doc. If nobody can answer, apply the priority order, state the resolution in the pull request description, and carry on.

When a data source disagrees with itself (the workbook's totals against its rows, an answer key against its explanation), show the computed value and the conflict. Never average, guess or hide it.

## 7. Facts that change

Exam dates, patterns, marking rules and syllabi change. Before coding any of them, check the official source named in `content/exams/*.json` and record the date checked. GATE 2027: dates and syllabus come from IIT Madras (gate2027.iitm.ac.in). SSC JE has no confirmed ECE post per one source: do not build SSC JE content until the owner decides.

## 8. Style of reports

Short and plain. Lead with what changed and what was verified. List open questions last. Do not describe effort.
