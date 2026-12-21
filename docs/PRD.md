# Polaris product requirements

Polaris is a local-first study planner for electronics and communication engineering students. It connects today's study time with a shared syllabus, exam-specific practice and revision history. [Try the app](https://polaris-kappa-sand.vercel.app/) or [view the phone and desktop preview](polaris-preview.png).

## Problem and goal

A student preparing for GATE EC and RRB JE can study one topic for both exams, take a mock on another site and keep mistakes in a separate notebook. A single completion percentage hides which exam needs more practice. Separate trackers make the student repeat the same updates.

The goal is to help the student choose a useful next action, start a timed session in under a minute and leave with an accurate record of what they studied and which exam they practiced for. Missed sessions should produce a realistic next choice.

## Students and their needs

| Student | Need | Product response |
| --- | --- | --- |
| First-time visitor | Try the product without surrendering personal data | Start with an empty guest workspace, guided setup or an isolated demo. |
| Multi-exam candidate | Reuse theory and revision while keeping results distinct | Customize a shared ECE checklist, pin one primary exam and record practice against a chosen track. |
| Student with limited time | Know what fits between other commitments | Show the next deadline, confirmed work, available minutes and a plan the student can review. |
| Returning learner | Keep old records and finish interrupted work | Review existing progress once, recover Focus and draft answers, restore backups and assign older attempts later. |
| Student switching devices | Decide what belongs in an account | Use optional sign-in, preview guest work and confirm what to add. |

## Exam coverage

The [catalog](../content/exam-tracks.json) supplies seven independent checklists for GATE EC, RRB JE Electronics and Allied, UPSC ESE Electronics and Telecommunication, SSC JE Telecom, ISRO ICRB, DRDO RAC and BARC OCES/DGFS. A checklist describes study coverage. Eligibility and exam schedules require an official notice for the relevant cycle.

Preserve personal target dates. Leave unknown dates blank and label tentative dates. Use local calendar days and show a clear state for today and past targets. Every track supports outside practice. Availability of built-in questions depends on verification and publication rights.

## Core study loop

1. **Set up.** Select exams, a primary exam and study days. Change these later in Settings. If an existing student has no primary exam, suggest one and wait for confirmation.
2. **Choose.** Today keeps the primary exam visible beside the nearest deadline. Honor a confirmed booking first. For an open slot, prioritize an upcoming exam or mock, then an unfinished topic shared by selected exams, an unreviewed flag and finally an unfinished single-exam topic.
3. **Study.** Accept a mission or start a free Focus run. Keep one active run and let the student resume it. The phone header links to Focus. A completed session records actual time and offers a next step.
4. **Practice.** Choose an exam when more than one covers the topic. Enter the question count and optional result. A set with unchecked answers remains unscored. Flag a mistake or log a retry against the same exam.
5. **Review.** Tracker shows theory, revision and practice evidence. Review suggested mastery, revise a topic, undo an accidental revision or confirm the next slot. A student's choices must survive reload.

## Feature requirements and acceptance checks

| Area | Behavior to verify |
| --- | --- |
| Planner | Preview upcoming slots before confirming. A missed booking suggests the next free slot. Changing availability preserves completed minutes and requests consent before moving an incompatible confirmed booking. |
| Missions | A redraw leaves topic status intact. Include mastered topics only when requested. Explain an empty pool. Label drafts and show scope, study steps, practice, expected outcome and a timed check when available. |
| Focus | Derive time from saved timestamps. Allow finishing after the deadline. At least 10% left earns `beat` by default. The remaining on-time window earns `met`. An overdue finish earns `missed`. Mission credit requires the checklist and a passed test. Keep abandonment separate. |
| Practice and drafts | Built-in scoring uses verified keys and the paper rules. Label unverified items. Retain open sets until submission or discard. Merge independent changes across signed-in devices and ask about competing answers. |
| Mistakes | Reviewing a flag adds zero attempts. Retrying adds one new linked attempt. A flag on a device-only mock requires explicit consent before syncing the pair. |
| Sheets | Read a worked calculation on a phone, pin a formula and reveal a recall block. Keep long equations legible and hidden answers out of keyboard navigation. |
| Habits | Count minutes, questions and revision events automatically or record a manual routine. Scope practice to one exam or all exams. Study days are the default, with a custom schedule per habit. |
| Habit history | Preserve past schedules. Apply availability changes to future dates. Show partial progress or no check-in. Accept dated practice and manual entries. Offer a voluntary increase after meeting the target on four of five scheduled days. |
| Skills | Derive intelligence, time management, self-discipline, curiosity, focus and resilience from activity using [skill configuration](../content/config/skills.json). Use a floor of level one and explain changes without shaming the learner. |
| Study guide | Provide a weekly summary and slot plan locally. Confirm the booking in Today before starting Focus. Device AI is optional. Block coaching during a timed exam, including an open exam draft. |
| Settings and backup | Support all eight themes, primary exam changes and reviewed JSON imports. Reimporting v2 events cannot double-count an attempt. Preserve unresolved legacy exam assignments. |

## Mastery decision

[Mastery evidence](../src/domain/mastery.ts) combines shared theory and three distinct revision days with results for one exam and topic. Take eligible scored sets from newest to oldest until they cover at least 40 questions. Include the full last set and require at least 90% accuracy. Both built-in and scored outside practice can count. Exclude retries and unscored work. Offer the decision to the student and allow a manual override.

For a test case, take two recent scored sets of 25 and 20 questions for the same exam and topic. With 41 correct, the accuracy check passes at 41/45. With 40 correct, it fails at 40/45. A retry on another day cannot change either result. An attempt for a second exam affects only that exam's evidence.

## Success metrics

These are evaluation criteria. Collect evidence in an agreed study or with synthetic test data. The app has no default analytics collection. Do not present targets as observed student outcomes.

| Measure | Definition and decision |
| --- | --- |
| Time to start | Measure from a configured Today screen to a running timer. Investigate journeys taking a minute or more. |
| Weekly engagement | Count distinct local study dates in the last seven days. Keep a rest day separate from a missed scheduled day. |
| Session completion | Divide completed missions by started missions. Report on-time completions and abandoned runs separately. A zero denominator means no evidence. |
| Exam progress | Compare eligible correct and scored counts per exam and topic. Always display the sample size. |
| Continuity | Expect every controlled reload to recover the active session. Confirm exact minutes and one attempt after restore and sync. Any lost or duplicate record fails the rehearsal. |

## Scope and trust

Video courses, marketplaces, public leaderboards and social comparisons are outside the current release. Motivational copy must never shame a student. Use supplied quotes with attribution and source, or original reviewed copy. Do not publish owner data, invent exam dates or treat a supplied answer key as verified.

See [design](DESIGN_SYSTEM.md), [implementation](ARCHITECTURE.md), [data and recovery](DATABASE.md), [security](SECURITY.md) and [test scenarios](TESTING.md).
