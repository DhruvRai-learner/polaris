---
name: review-polaris-ui
description: Review the Polaris GATE ECE & 7-track ECE study app when changing Today, Missions, Focus, Sheets, Practice, Tracker, or Settings. Trace study actions, timer continuity, progress totals, and responsive navigation in the working checkout or a named deployment.
---

# Review the Polaris study interface

Establish the target first. Record the checkout and commit, or the deployment URL. Read the project's AGENTS instructions and design system. If both local and live versions exist, attach each finding to the version you actually inspected.

## Follow a study session

1. Open Today with an idle profile. Count links to each destination in the main content. Read each label as a promise and check the very next screen. A link that opens Missions should describe choosing a topic. The draw and accept actions belong to Missions.
2. In an isolated test profile, accept a mission or start a free Focus session. Return to Today, resume the timer, then reload Focus. Compare the run ID and deadline before and after. An active run should open directly and retain its original deadline.
3. Open Sheets for Engineering Mathematics (`/sheets`) and verify the 12-col Swiss layout, offline KaTeX, SVG diagrams across light and dark themes, and blur-to-reveal Quick Check interactions.
4. Open Practice for a topic with and without imported questions, plus outside practice logging. Distinguish a verified answer key from an imported source key. Check that feedback, scores, and skill events reflect that distinction.
5. In Tracker, check Syllabus Grid, 40-Day Sprint, Mock Log, Blunder Book, and Multi-Exam Checklist (`Customize my checklist`). Check that every section can be reached on a phone and with the keyboard.

## Check the numbers and the layout

- Trace mastery to topic states, lectures to topic rows, daily pace to the effective target date, and skill levels to events. Keep historical workbook cover figures identifiable as source figures.
- Inspect Today, Sheets, Practice, and Tracker at 320, 390, 768, and 1280 CSS pixels. Check visible keyboard focus, active states, light and dark themes (`Carbon Obsidian`, `Swiss Tear-Sheet`), and both layout modes (`hairline`, `card`). Scope any necessary horizontal scrolling to data tables or figure containers. Verify that navigation and primary actions fit without sideways scrolling.
- For Today's latest mock, compare the displayed date and score with the log after entering an older result and a future-dated test. A recorded zero is a valid score.

## Report findings

Lead with the issue that costs the student the most effort or changes the meaning of a result. Give its location, the observed action and outcome, the proposed change, and one reproducible acceptance check. Distinguish source inspection, local tests, and observed production behavior. Keep private prompts and personal study data out of shared evidence.
