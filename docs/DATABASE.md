# Polaris: Data model

Status: draft for owner approval. Depends on ARCHITECTURE.md section 4.

## 1. Two stores

| Store | Holds | Edited by | Validated by |
|---|---|---|---|
| `content/` JSON in the repo | Exams, syllabus, questions, missions, motivation lines, skill config | Owner, through reviewed changes and import scripts | Zod schemas in `src/data/content/schemas.ts`, run by `npm run content:check` |
| Cloud Firestore | Everything a student creates | The student, through the app | Zod at the edge, plus `firestore.rules` |

## 2. Content entities

### Exam
`id` (`gate-ece`, `rrb-je-ece`, `ssc-je`), `name`, `branch`, `status` (`active`, `planned`), `pattern` (questions, minutes, sections), `marking` (`correct`, `negativeByMarks`), `officialSource` (URL and date checked), `defaultTarget` (`date`, `label`, `source`).

Patterns and marking are recorded with the source and the date they were checked. A value without a source fails the content check.

### Subject and Topic
Subject: `id`, `examId`, `name`, `tier`, `weightageNote`, `sourceTotals` (optional: the totals the workbook printed, with sheet and row, kept only so the app can show where the source disagrees with the computed value).
Topic: `id`, `subjectId`, `name`, `lectureTotal` (optional, from the owner's plan), `order`, `sourceNote`.

The seed for GATE comes from the owner's workbook: 11 subjects (including General Aptitude and Engineering Mathematics) and 39 topics. Its ids are frozen as version 1 so the owner's progress maps onto them. The official GATE 2027 EC syllabus is compared against the seed and each mismatch is recorded in `sourceNote` for the owner to resolve before questions are tagged (Computer Organization sits under Digital Circuits there). The 64-chapter list the owner shared from practicepaper.in is a possible finer tag set for questions later, mapped many-to-one onto topics. It is not part of v1.

### Paper
`id`, `examId`, `title`, `year`, `shift`, `durationMinutes`, `questionCount`, `source` (who supplied it, when), `contentVersion`.

### Question
```
id            unique, stable: <paperId>-q<number>
paperId, number
type          mcq | msq | nat
subjectId     required
topicId       nullable until tagged; tagging is reviewed
stem          markdown with KaTeX
options       [{ label, text?, image? }]   (empty for nat)
answer        { value, status, verifiedBy?, verifiedOn?, contentHash? }
  status      verified | source-key | needs-review | none
  value       label(s) or number/range; null when status is needs-review or none
  contentHash hash of stem, options and answer.value, written only by scripts/verify-questions
marks         { correct, negative }
solution      markdown, optional
image         optional asset path for figures
imageAlt      text description of the figure; required whenever image is set
sourceRef     { page, note }
reviewNotes   free text; mandatory when status is needs-review
noteTier      optional Ahrens+PARA tier (permanent, literature, mistake-trap, rapid-revision)
feynmanIntuition  optional plain-intuition check (excluded from contentHash)
trapNote      optional mistake/trap warning (excluded from contentHash)
recallPrompts optional [{ prompt, answer }] closed-book active recall items (excluded from contentHash)
```

Rules enforced by the content check:
- `answer.status = verified` requires `answer.value`, `verifiedBy`, `verifiedOn` and `contentHash`. Only `scripts/verify-questions` writes these: the owner runs it per paper after checking keys, and it stamps the fields and the hash. Import scripts never write `verified`.
- `needs-review` and `none` require `answer.value = null` and a non-empty `reviewNotes`.
- Ids are unique within their entity type. A mission's id equals its topic's id on purpose.
- An option label that appears in `answer.value` must exist in `options`.
- If a verified question's stem, options or answer changes, its hash no longer matches and the check fails until the owner verifies it again.

### Mission
`id` (`<topicId>`), `topicId`, `reviewStatus` (`draft`, `reviewed`), `why`, `scope` (in, out), `startHere`, `studySteps` [{ title, body, estimateMinutes }], `practice` ({ topicId filter, questionCount, secondsPerQuestion }), `outcome`, `test` ({ questionCount, secondsPerQuestion, passPercent }), `source` (who wrote it), `parMinutes` (derived), plus optional Smart-Notes fields: `noteTier` (`permanent`, `literature`, `mistake-trap`, `rapid-revision`), `feynmanIntuition`, `commonTraps` (string[]), `recallPrompts` ([{ prompt, answer }]), and `soiSummary` ({ coreClaim, boundaryConditions, connectedConcepts }).

`parMinutes` = sum of study step estimates + practice `questionCount` x practice `secondsPerQuestion` / 60 + test `questionCount` x test `secondsPerQuestion` / 60, rounded up to 5 minutes. The formula lives in `domain/missions` and is unit tested. Step estimates are estimates and are labelled as such in the UI.

### Motivation line
`id`, `kind` (`quote` or `line`), `text`, `author` (required for quote), `sourceUrl` (required for quote), `tone`, `reviewStatus`.

### Skill config
`content/config/skills.json`: for each skill, the event kinds that feed it, the window in days, the points per event, and the level thresholds. Tunable without a code change.

## 3. User entities (Firestore)

All paths sit under `users/{uid}`. Only the signed-in owner of the uid can read or write them (see SECURITY.md).

| Path | Fields |
|---|---|
| `profile/main` (doc) | `displayName`, `createdAt`, `theme` (`system`, `light`, `dark`, `swiss-tear-sheet`, `vintage-engineering`, `carbon-obsidian`, `editorial-ivory`, `bipolar-monochrome`, `fountain-pen`), optional `layoutMode` (`hairline`, `card`), `activeExamIds`, `deletionRequested` (boolean, set only by the delete-account flow), `schemaVersion` |
| `targets/{examId}` | `date` (YYYY-MM-DD), `label`, `source` (`official`, `student`), `paperDay` (optional), `updatedAt`. The countdown uses `paperDay` when set, otherwise `date`. |
| `topicProgress/{topicId}` | Typed by the student: `lecturesDone`, `revisions` (r1, r2, r3 booleans), `formulaStatus`, `confidence`, `status` (`not-started`, `in-progress`, `mastered`), `notes`, `externalPyqAttempted`, `externalPyqCorrect` (work done outside Polaris, as in the workbook), `updatedAt`, plus optional Smart-Notes fields: `noteTier`, `feynmanNote`, `boundaryConditions`, `recallPrompts` ([{ prompt, answer }]). Derived, never stored: PYQs attempted and correct inside Polaris, counted from `attempts` on verified questions only. The tracker shows the sum and labels the parts. Status changes only when the student changes it. |
| `mocks/{id}` | `label`, `date`, `score`, `maxScore`, `minutes`, `sillyMistakes`, `conceptMistakes`, `action` |
| `attempts/{id}` | `examId`, `paperId` or `topicId`, `mode` (`exam`, `practice`), `contentVersion`, `startedAt`, `submittedAt`, `answers` [{ questionId, response, timeSpentSeconds, markedForReview }], `scoredCount`, `scoredTotal`, `unscoredCount` |
| `runs/{id}` | One timer feature, two kinds. `kind` (`mission` or `free`), `topicId` (mission only), `taskLabel` (free only), `startedAt`, `deadlineAt`, `finishedAt`, `limitMinutes`, `parMinutes` (mission only), `outcome` (`beat`, `met`, `missed`, `abandoned`), `credit` (`full` or `none`), `studyChecklist`, `practiceAttemptId`, `testAttemptId`, `awayMs` |
| `events/{id}` | `kind`, `at`, `payload`; append-only log that feeds skills. Create-only for the client, except delete while `profile/main.deletionRequested` is true. |
| `bookmarks/{questionId}` | `createdAt` |
| `customBlunders/{id}` | Tracker blunder entries (`id`, `source`, `sourceId`, `subject`, `errorType`, `title`, `note`, `resolved`, `canDelete`, `createdAt`), plus optional Smart-Notes fields: `noteTier` (`mistake-trap` default), `fixHeuristic`, and `rederivationPrompt`. |

Derived values (not the source of truth, rebuildable): skill levels, topic accuracy, study-day counts. They may be cached in `derived/skills` with a `computedFrom` event count.

## 4. Event kinds

`question_answered` (verified only, `correct` boolean, `marks`), `run_started` (`kind`, `topicWasNew` for missions), `run_finished` (`kind`, `outcome`, `credit`, `awayMs`), `run_abandoned`, `study_day` (one per local day with any activity), `mistake_retried` (`correct`), `comeback` (gap in days).

Run rules (shared by missions and free tasks):
- One active run at a time.
- Finish is always allowed. `credit` is `full` only when, for a mission, the study checklist is complete and the test attempt meets `passPercent`. For a free task, credit is `full` when the student finishes. Otherwise `credit` is `none` and the run still appears in history.
- `beat` means finished with at least the configured share of the limit left (default 10 percent, in `skills.json`). `met` means finished before the deadline with less than that left. `missed` means finished after the deadline; the missed line shows when the deadline passes.
- `abandoned` is set when the student presses Abandon, or on the next app open when a run is more than 24 hours past its deadline and unfinished.
- Time management credit needs `credit = full`. Curiosity uses `topicWasNew`. Focus uses `awayMs`.

Skills are a pure function: `levels = computeSkills(events, config, now)`.

## 5. Indexes

Defined in `firestore.indexes.json`. Expected: `events` by `kind` and `at`; `attempts` by `examId` and `submittedAt`; `runs` by `finishedAt`. Add only when a query needs one.

## 6. Versioning and migration

- `schemaVersion` on `profile`. A migration is a pure function from version n to n+1 with a test using a saved fixture.
- Content changes bump `contentVersion` on the affected paper. Old attempts keep the version they used, and the review screen says when a key changed since the attempt.

## 7. Backup, export, delete

- Export writes one JSON file with every user collection and `schemaVersion`.
- Import validates against the same Zod schemas, shows a summary and asks for confirmation. Every collection except `events` is replaced. Events are merged by id: existing events are never deleted and events with a known id are skipped, so skills stay consistent with the log. An invalid file changes nothing.
- Delete account sets `profile/main.deletionRequested`, deletes all documents under `users/{uid}` (the rules allow event deletion only in that state), then deletes the auth record. No server function is needed.

## 8. Importing the owner's existing data

| Source | Script | Notes |
|---|---|---|
| `GATEECESyllabusTracker.xlsx` | `scripts/import-workbook.ts` | Writes the syllabus seed into `content/`. Keeps source sheet and row on each record and the printed totals in `sourceTotals`. The owner's personal progress is written to a file in the export format, which the owner loads through Settings, Import. No admin credentials and no personal data in the repo. |
| Old Polaris question bank (700 RRB JE questions) | `scripts/import-papers.ts` | Imports with `answer.status = source-key` at best. The old file's "verified" wording is not evidence. |
| Owner-supplied GATE papers and keys | `scripts/import-papers.ts` | Imports as `source-key`. The owner then runs `scripts/verify-questions` per paper. |

## 9. Multi-Track Taxonomy & `schemaVersion: 2` Event Stream

- **Static taxonomy (`content/exam-tracks.json`):** Defines the 7 tracks (`gate-ec`, `rrb-je`, `upsc-ese`, `ssc-telecom`, `isro-sc`, `drdo-b`, `barc`), 83 canonical ECE topics (55 marked `starter: true`), exam stages, verified official source links, and 39 `gateTopicCrosswalk` entries mapping GATE EC syllabus IDs bidirectionally to shared ECE topic IDs.
- **Append-only `TrackStudyEvent` (`v2`) stream (`users/{uid}/studyEvents/{eventId}` & local `trackEvents`):** Event kinds: `select`, `study`, `revision`, `revisionUndo` (`targetEventId`), `topic` (custom add/rename/split), `hide`, `practice` (`Questions | Mock | Interview | Attempt`, optional `topic`, `isRetry`, `retryOfFlagId`), `assign` (`record` -> `exam`), `flag` (`sourceKind`: `outside-practice | mock-log | question`, `sourceId`, `questionRef`), `flagReview` (`flagId`, `reviewed`), `milestone`, `milestoneRemove`, `availability`, `booking`, `bookingAction` (`accept_catchup | decline_catchup | keep_conflict | move_conflict`), `studySession` (idempotent `runId` minute ledger), and chunked `legacy` archives (`<= 40000` chars/part) reconstructed read-only under `"Original records from earlier Polaris versions"` in Settings.
- **Compatibility:** Both `schemaVersion: 1` (with optional `selectedTrackIds`, `trackEvents`, `MockLogEntry.exam`, auto-converting historical pre-v2 snapshots non-destructively via `convertV1ToTrackEvents` and `parseTrackEventsResilient` even when `practice.topic` or `mock.exam` are omitted) and `schemaVersion: 2` (`{ schemaVersion: 2, events }`) validate cleanly and merge append-only by ID.
