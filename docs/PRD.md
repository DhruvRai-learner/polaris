# Polaris: Product Requirements

Status: draft for owner approval. Written 2026-11-21. Read this first, then ARCHITECTURE.md.

## 1. Mission

Polaris is a study website for Indian engineering exam aspirants. It turns each syllabus topic into a mission with a deadline, so a student starts, finishes and measures the work instead of drifting.

The product answers one question each day: what should I study next, and can I finish it in the time I set?

## 2. Audience

- **Now:** the owner, preparing for GATE ECE (and later RRB JE and SSC JE, see section 4).
- **Later:** other ECE aspirants who want to learn something useful instead of wasting study time.
- The data model and security rules assume many users from day one. The feature set assumes one.

## 3. Problem

- Study plans live in spreadsheets, PDFs and separate mock-test sites, so tracking and practice never meet.
- Open-ended study sessions invite procrastination. A session with a visible deadline does not.
- Previous-year questions (PYQs) from different sources carry answer keys that disagree with their own explanations. A tracker that scores against a wrong key teaches wrong answers.

## 4. Exam scope

| Exam | Branch | MVP status | What is known | What is unknown |
|---|---|---|---|---|
| GATE 2027 | ECE (paper code EC) | In MVP | Exam window starts 6 Feb 2027 per IIT Madras. Official EC syllabus lists Computer Organization under Digital Circuits. | The day and session of the EC paper. Owner enters it once known. |
| RRB JE CBT-1 | ECE track | After GATE core works | A prior build holds 700 questions in 7 shifts, 100 questions each, +1 / -1/3 marking, 90 minutes. | Whether its answer keys and subject labels are correct. Treated as unverified until the owner verifies. Exam dates are entered by the student. |
| SSC JE | To confirm | Not started | One source (Adda247) says SSC JE has no ECE post, only Civil, Electrical and Mechanical. | Which branch the owner will sit. Do not build SSC JE content until this is answered. |

Other exams are added after the product is stable. OIR (SSB) question files exist but are out of scope.

## 5. Goals, non-goals, anti-goals

**Goals**
- A student can open Polaris, see days remaining, draw a mission and start its timer in under a minute.
- Every score the product shows is computed only from verified answer keys.
- Progress syncs between phone and laptop.

**Non-goals (for now)**
- Video lectures, live classes, a marketplace, a discussion forum.
- Leaderboards and any feature that compares students. (Revisit when other students exist.)
- Exams beyond the three listed.

**Anti-goals** (failure even if the code works)
- A student feels shamed by a missed deadline or a level drop.
- The product shows a number it cannot trace to a source (invented counts, invented streaks, invented testimonials).
- The game layer hides the study. Missions must end in real practice, not in badge collecting.

## 6. Core features

### 6.1 Days remaining
- Each exam target has a date, a label and a source: `official` or `student`.
- GATE ships with the IIT Madras window start (2027-02-06) labelled "exam window opens". The student replaces it with their paper day, and once set the paper day drives the count.
- RRB JE and SSC JE dates are entered by the student.
- Day count uses calendar days in the student's local timezone. Exam day shows "Today". Past dates show "Passed".
- **Acceptance:** changing the date updates every place the count appears without reload; an empty date shows a prompt to enter one, not a guess.

### 6.2 Random topic picker and missions
The picker draws a topic and presents it as a mission card with fixed sections:

1. Why this topic is worth learning
2. Scope: what is in and what is out for this exam
3. How to start
4. Study steps
5. Practice: a set of PYQs for this topic
6. Outcome: what the student can do afterwards
7. Test: a short timed check

Rules:
- Default pool: topics not marked Mastered. A switch includes Mastered topics for revision.
- The student can redraw. Accepting a mission starts its deadline timer.
- A mission's par time is computed from its steps and question count (see DATABASE.md, `Mission.parMinutes`), and the student may tighten it, never loosen it past the par.
- Mission text is **draft** until the owner reviews it. Draft missions show a visible "Draft, not reviewed" label.
- **Acceptance:** drawing never changes a topic's status; the pool count matches the tracker; an empty pool explains why and offers the revision pool.

### 6.3 Deadline timer (replaces the classic pomodoro)
- A focus session has a task and a time limit: "Can I finish this in 1 h 15 min or less?"
- Sources of a limit: a mission's par time, or a student-typed limit for a free task.
- A classic 25/5 pomodoro stays available as a preset for students who want it.
- The timer runs from timestamps (`startedAt`, `deadlineAt`), so it survives reloads, sleep and tab throttling.
- Missions and free tasks are one feature with two sources of a limit (a `run` in DATABASE.md). One run is active at a time.
- Outcomes: **beat** (finished with at least 10 percent of the limit left), **met** (finished before the deadline with less left), **missed** (finished after the deadline). The 10 percent is configurable. A run can also be **abandoned**.
- Finish is always allowed. A mission earns skill credit only when its study checklist is complete and its test meets the pass percent; otherwise it is recorded with no credit, so tapping Finish at once cannot inflate any skill.
- When the deadline passes the student sees one motivational line (see 6.7). Missing never removes a level by itself.
- **Acceptance:** closing and reopening the tab mid-session shows the correct remaining time; the finish button works after the deadline; a mission finished with an incomplete checklist earns no credit.

### 6.4 PYQ practice
- Practice by topic and by full paper.
- Exam mode (timed, no solutions until submit) and practice mode (solution on demand).
- Marking follows the exam's rules from `content/exams/*.json`: for GATE, MCQ negative marking of 1/3 for one-mark and 2/3 for two-mark questions, none for NAT or MSQ. RRB JE: +1, -1/3. Both must be confirmed against the current official notice before release.
- Each question has an answer status: `verified`, `source-key`, `needs-review`, `none`. Only `verified` counts toward scores and skill points. The others are practice-only and labelled. Imports write `source-key` at best. The owner marks a paper verified by running `scripts/verify-questions` after checking its keys, which stamps who and when and locks a content hash.
- **Acceptance:** a paper with unverified keys shows "X of Y questions scored" next to the result; a question with no answer never shows a fake correct option.

### 6.5 Trackers
- Subject and topic tracker seeded from the owner's workbook (11 subjects, 39 topics): lectures done and total, revision rounds, formula-sheet status, confidence, status and notes are typed by the student. PYQ counts are the sum of work done outside Polaris (typed) and attempts inside Polaris on verified questions (derived), shown with both parts labelled.
- Status changes only when the student changes it. After a mission test is passed, the app offers "Mark as mastered?" and the student decides.
- The tracker shows the pace needed: remaining lectures divided by days remaining to the exam target, with the working shown. There is no separate plan to maintain.
- Totals are computed from topic rows. Where the workbook's own totals disagree with its rows (they do today: 302 / 632 against 69 / 338), the product shows the computed value and a note that the source differs.
- Mock-test log: label, date, score, max score, time, mistakes by kind (silly, concept).

### 6.6 Skills (the achievements layer)
Six skills, each with levels, each derived from real activity in a rolling window so levels rise and fall without any arbitrary punishment.

| Skill | Rises with | Window reading |
|---|---|---|
| Intelligence | Correct answers on verified PYQs | Recent correct verified answers |
| Time management | Missions finished at or under par | Share of recent missions beaten or met |
| Self-discipline | Distinct study days | Study days in the last 30 days |
| Curiosity | Missions started from the picker on topics not yet begun | Recent new-topic missions |
| Focus | Finished sessions with little time away from the tab | Recent clean sessions |
| Resilience | Correct re-attempts of earlier mistakes; returning after a gap of 3 or more days | Recent comebacks |

- Level tables and window lengths live in `content/config/skills.json`, not in code.
- Level is never below 1. A fall is shown as a plain number change, with no red alarm and no loss language.
- Qualities from the owner's list that need other people (respect, teamwork, communication) wait for multi-student features.
- Milestone badges that never fall (first mission, first full paper) are optional and come after MVP.
- **Acceptance:** the same event log always produces the same levels (pure function); with no activity for the window length every skill sits at level 1.

### 6.7 Motivation lines
- Shown when a deadline is missed, and optionally on level change.
- Two sources in `content/motivation.json`: real quotes with author and a source link, and short original lines in a casual, internet-native voice (for example "aura -999, but the topic is still there, go again").
- Quotes with no checkable source are excluded. Original lines tease the miss, never the student, and never comment on ability or self-worth.
- The assistant writes original lines only. The owner supplies real quotes with sources. If no line is available the app shows a plain fallback ("Time's up. The topic is still here.").

### 6.8 Accounts and sync
- Email and password, plus Google sign-in.
- Progress syncs across devices. Offline means a tab that is already open keeps working and syncs when the network returns. Opening the site with no network at all needs the installable offline app, which comes after MVP. A visible status shows "Saved", "Saving" or "Offline, will sync".
- Export and import of all personal data as JSON. Account deletion removes all stored data.

## 7. MVP and later

**MVP (in order)**
1. Shell, tokens, light and dark themes, accounts, sync status
2. Days remaining and exam targets
3. Subject and topic tracker seeded from the workbook, with the mock-test log
4. GATE ECE PYQ practice with answer-status handling
5. Missions, picker and deadline timer
6. Skills v1
7. Export, import, delete account

**Later**
RRB JE content after key verification, SSC JE after branch confirmation, notes and formula sheets, spaced revision of mistakes, installable offline app, milestone badges, multi-student features and leaderboards (needs a re-read of SECURITY.md first).

## 8. Success measures

Measured on real use only. No target number is claimed in the product or in marketing copy.

- Study days per week
- Missions started and finished, and the share finished at or under par
- Accuracy on verified PYQs over time
- Share of sessions that resume correctly after a reload (must be 100%)

## 9. Content ownership

- The owner supplies papers and answer keys. Polaris does not scrape or copy third-party question banks.
- Before any paper is shown to people other than the owner, the owner confirms the right to publish it. Until then the site is private.
- Old Polaris and the GATE ledger are reference material. Their data is imported through scripts that record where each value came from.

## 10. Open questions

1. Papers and rights: may question papers be public files? Proposed default: no. Papers are served only to allowlisted accounts (the owner) until rights are confirmed.
2. Verification: are keys the owner supplies treated as verified? Proposed default: no, `source-key` until the owner runs the verify script per paper.
3. Content inputs: which GATE papers exist, in what format, and who tags questions by topic? Proposed default: build against a small labelled fixture, tag as draft, owner reviews.
4. Mission rules: confirm the credit rule in 6.3 (checklist and passed test for credit, one run at a time).
5. Offline: is "already-open tab" enough for MVP?
6. SSC JE: which branch will the owner sit, given that ECE has no SSC JE post per one source? Proposed default: leave SSC JE as planned.
7. Which RRB JE track (technical paper) applies to the owner's branch for CBT-2?
8. Is the existing Polaris star mark (`mark.svg`) the final logo? Until confirmed, the mission marker is a plain geometric star component that can be swapped.

Scope calls made by the planner, listed so the owner can reverse them: the mock-test log is in the MVP under Tracker; bookmarks, a profile page and an exam picker are not; the assistant drafts mission text as `draft`.

## 11. Unified Multi-Track & Smart-Notes Extensions (Implemented)

- **7 Electronics Exam Tracks:** Polaris now supports multi-track preparation across GATE EC, RRB JE, UPSC ESE (E&T), SSC JE Telecom, ISRO ICRB, DRDO RAC Scientist B, and BARC (`content/exam-tracks.json`, 83 shared topics including a 55-topic Shared ECE starter list and 39 GATE crosswalk entries).
- **Engineering Mathematics Revision Sheets (`/sheets`, `/sheets/:sheetId`):** Six offline Swiss tear-sheets (Linear Algebra, Numerical Methods, Complex Variables, Differential Equations, Distributions & Statistics, Probability & Random Variables) with 12 inline geometric diagrams, 18 quick-reference tables, 48 traps, 24 active-recall quick checks, and bidirectional deep links from Today, Missions, Practice, and Multi-Exam Checklist.
- **Outside Practice & Multi-Exam Log:** Log external `Questions`, coaching `Mock`, and `Interview` sessions across any track or `Exam unassigned` with inline assignment repair inside `/practice` (`Outside Log`).
- **8 Style Atlas Themes & Dual Layouts:** Editorial hairline and Classic card layouts paired with 8 accessible WCAG AA themes, quick-switcher view transitions, Smart-Notes (blur-to-reveal active recall, Feynman gap-checks, wikilinks, Blunder Book), and optional `.env`-gated multi-device cloud sync.

## 12. Full Study Session Loop (Next Public Release)

- **Smart Today Decision Engine (`src/domain/study-planner.ts`):** Open Today slots prioritize (1) confirmed bookings, (2) nearest upcoming exam/mock milestone, (3) unfinished shared topics covered across multiple active tracks, (4) unreviewed flagged questions, and (5) unfinished single-exam topics.
- **Draft -> Confirm Study Planner & Catch-Up:** Students configure upcoming exam/mock dates and weekly weekday availability, preview a 14-day schedule draft, confirm bookings, resolve missed sessions via explicit catch-up suggestions, and review availability conflict previews without silently shifting confirmed slots or erasing logged minutes.
- **Topic Practice Logging & Append-Only Revision Undo:** Log outside practice directly from any topic row on the Multi-Exam Checklist (explicit exam choice required when shared), and undo the latest accidental revision append-only via `revisionUndo`.
- **Flagged Questions & Retry Queue:** Flag workbook or mock questions from Practice Outside Log or Tracker Mock Test Log, review with Exam Room status/exam filters, keep `Mark Reviewed` at zero added attempts, log `Retry` attempts linked via `retryOfFlagId` while keeping original mock scores/dates immutable, and approve or leave `(Mock + Flag)` pairs explicitly at sign-in.
