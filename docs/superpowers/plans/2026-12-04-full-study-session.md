# Polaris Full Study Session Release Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver the next public Polaris release covering a complete end-to-end study loop across all 7 electronics tracks: Smart Today session recommendations, Draft->Confirm study planner with catch-up & availability conflict handling, topic-level practice logging with explicit exam choice, append-only revision undo, question flagging & retry tracking, full-session backups, paired mock+flag guest-work merge consent, and a verified public bundle rehearsal.

**Architecture:** Extend Polaris's existing append-only `TrackStudyEvent` (`v2`) event stream and `deriveTrackWorkspaceState` reducer in pure TypeScript (`src/domain/`) alongside a new pure scheduling engine (`src/domain/study-planner.ts`). Persist every new study, plan, booking, session, revision-undo, flag, review, and retry record inside `storageAdapter` and `firestore/cloud-sync.ts` (strictly `.env`-gated, batch `<= 40`), so both offline guests and multi-device signed-in users share one deterministic state projection across Today, Tracker, Focus, Practice, and Settings.

**Tech Stack:** TypeScript (strict), React 19, Vite 6, Zod, Vitest + Testing Library (`npm test` & `npm run test:e2e`), Headless Chromium CDP + `node preview.mjs`, optional `firebase/auth` & `firebase/firestore/lite`.

**Spec:** Approved product requirements & build order (Steps 1-6) in current conversation; `.agents/rules/blueprint-invariants.md`, `.agents/rules/exam-ergonomics.md`, `docs/DESIGN_SYSTEM.md`.

## Global Constraints

- Support all 7 tracks (`gate-ec`, `rrb-je`, `upsc-ese`, `ssc-telecom`, `isro-sc`, `drdo-b`, `barc`); study states and revisions share across exams covering the same `topicId`, while each practice attempt belongs strictly to ONE exam track (`null` only for legacy unassigned imports until repaired).
- Firestore `studyEvents` rules remain create-only (`allow update: if false`); never mutate/delete remote events—represent revision undo, flag review, booking moves, and session completions as append-only events.
- Preserve completed sessions, logged minutes, original mock scores, and original mock dates across edits, retries, and availability changes.
- Zero external network calls when `.env` Firebase vars are unset; zero UI emojis; `>= 44px` interactive targets; WCAG AA contrast (`npm run check:contrast`); `useInRouterContext()` guards on `<Link>` inside panels mounted standalone in tests; zero TypeScript annotations in `.mjs` scripts (`preview.mjs`).
- Two visual reference deployments (`https://polaris-study-intake-refresh.positive-cheddar.workers.dev/#/tracker` and `https://polaris-study-gc2mx9.fluff-chungkingosaurus.workers.dev/`) could not be live-inspected yet because Chrome remote debugging timed out (`Allow remote debugging?` needed); inspect them via existing `browser` subagent `b7a9dc7c` before Task 2/3 UI polish if remote debugging is enabled, or proceed directly with Polaris's unified Swiss Editorial Hairline/Card design system.

## Review Focus

1. **Double-counting practice across shared tracks:** Logging 10 shared `Boolean algebra` questions from `Shared ECE starter list` when both `GATE EC` and `RRB JE` are selected MUST fail inline without an explicit exam choice and, once `RRB JE` is chosen, MUST credit `+10` to `RRB JE` only (`+0` to `GATE EC`). (Pinned in Task 1 tests.)
2. **Reading or marking a flag reviewed vs. logging a retry:** Clicking `Mark Reviewed` or viewing solutions emits only `flagReview` and adds zero attempts and never edits the parent mock's score/date; logging a retry creates one `Retry` practice record linked via `retryOfFlagId` without changing the original mock's score or date. (Pinned in Task 2 tests.)
3. **Reload / re-finish idempotency on Focus & Missed Bookings:** Refreshing `/focus` mid-run or finishing a suggested session MUST log session minutes once (`studySession` keyed cleanly per run/booking), and declining a Thursday catch-up move MUST leave Monday's missed booking & Tuesday's mock prep unchanged across reloads. (Pinned in Tasks 3 & 4 tests.)
4. **Availability removal vs. confirmed bookings:** Removing Thursday from weekly availability MUST NOT auto-delete or silently shift a confirmed Thursday booking; it preserves completed minutes, keeps still-valid bookings, and raises an explicit conflict preview awaiting user confirmation. (Pinned in Task 4 tests.)
5. **Paired Mock+Flag Guest Consent isolation:** Leaving Mock `M1` and Study `S1` on device as guest work (`Leave on device`), later flagging `Q7` on `M1`, then signing in MUST surface the `(M1 + Flag)` pair together without pulling `S1`; declining leaves neither on the second device, and confirming across an interrupted sync uploads only `M1` + its flag while `S1` remains local-only on device. (Pinned in Task 5 tests.)

---

### Task 1: Log Practice & Revisions From a Topic + Revision Undo

**Files:**
- Modify: `src/domain/types.ts` (add `revisionUndo` event kind, `latestRevisionAt` / stack metadata, `isRetry?` & `retryOfFlagId?` on `TrackPracticeRecord`/`practice` change)
- Modify: `src/data/content/schemas.ts` (extend `TrackEventChangeSchema` with `revisionUndo`, optional `isRetry`, `retryOfFlagId`)
- Modify: `src/domain/exam-tracks.ts` (extend `deriveTrackWorkspaceState` with ordered revision history stack per topic for exact undo restoration + `getTopicAttemptStatsByExam`)
- Modify: `src/data/storage/storage-adapter.ts` (add `undoLatestSharedTopicRevision(topicId)` & `getTopicAttemptStats(topicId, examId)`)
- Modify: `src/features/tracker/MultiTrackChecklistPanel.tsx` & `MultiTrackChecklistPanel.css`
- Test: `tests/domain/exam-tracks.test.ts`, `tests/features/multi-track-ui.test.tsx`

**Interfaces:**
- Consumes: `getTopicsForTrack`, `storageAdapter.addOutsidePracticeLog`, `storageAdapter.incrementSharedTopicRevision`
- Produces:
  - `storageAdapter.undoLatestSharedTopicRevision(topicId: string): TrackStudyEvent | null`
  - `deriveTrackWorkspaceState` returning `revisionHistory: Map<string, string[]>` & `latestRevisionAt: Map<string, string>` (plus `revisions: Map<string, number>`)

- [ ] **Step 1: Write failing domain & UI tests for Check 1**
  - In `tests/domain/exam-tracks.test.ts`: select `gate-ec` & `rrb-je`, append 2 revisions + 1 `revisionUndo` -> count drops from 2 to 1 and `latestRevisionAt` reverts to revision 1's timestamp.
  - In `tests/features/multi-track-ui.test.tsx`: from `Shared ECE starter list`, open `"Log practice"` on `Number systems and Boolean algebra`, verify validation requires explicit exam choice when both `gate-ec` & `rrb-je` are active, log 10 questions (7 correct) for `rrb-je`, verify RRB JE topic attempts = 10 & GATE EC = 0; click `+1 Rev`, verify both tracks show +1 rev; click `"Undo rev"`, reload component, verify both revision counts revert and the 10-question practice record remains.
- [ ] **Step 2: Run tests to verify failure**
  - Run: `npx vitest run tests/domain/exam-tracks.test.ts tests/features/multi-track-ui.test.tsx`
- [ ] **Step 3: Implement domain reducer, schema, storage, and Checklist topic practice drawer + undo UI**
- [ ] **Step 4: Re-run tests + `npm run typecheck`**

---

### Task 2: Flag Questions, Mark Reviewed, Log Retries & Mixed-Version History Read

**Files:**
- Modify: `src/domain/types.ts` (add `QuestionFlag`, `FlagSourceKind = 'outside-practice' | 'mock-log' | 'question'`, `flag` & `flagReview` event kinds, optional `exam?: ExamTrackId | null` on `MockLogEntry`)
- Modify: `src/data/content/schemas.ts` (add `flag`, `flagReview` schemas; add `parseTrackEventsResilient` helper so older/mixed histories never drop valid records)
- Modify: `src/domain/exam-tracks.ts` (project `flags: Map<string, QuestionFlag>` and link retry `practice` events by `retryOfFlagId` into per-flag `retryRecordIds`)
- Modify: `src/data/storage/storage-adapter.ts` (add `addQuestionFlag`, `setFlagReviewed`, `logFlagRetry`, preserving parent mock score/date)
- Create: `src/features/practice/FlaggedQuestionsPanel.tsx` & `FlaggedQuestionsPanel.css`
- Modify: `src/features/practice/OutsidePracticeSection.tsx`, `src/features/practice/PracticeView.tsx`, `src/features/tracker/TrackerView.tsx` (inline `"Flag question"` triggers from Outside Practice rows & Tracker Mock Test Log rows + `Flagged & Retries` view with Exam Room review filters: `All`, `Needs Retry / Unreviewed`, `Reviewed`, `By Exam`)
- Test: `tests/features/question-flags-retry.test.tsx`

**Interfaces:**
- Produces:
  - `storageAdapter.addQuestionFlag(input: { sourceKind: FlagSourceKind; sourceId: string; exam: ExamTrackId | null; topic?: string; questionRef: string; note?: string }): QuestionFlag`
  - `storageAdapter.setFlagReviewed(flagId: string, reviewed: boolean): TrackStudyEvent`
  - `storageAdapter.logFlagRetry(input: { flagId: string; date: string; count: number; correct?: number; label?: string }): TrackPracticeRecord`

- [ ] **Step 1: Write failing tests for Check 2**
  - Flag `Q7` in an RRB mock (`sourceKind: 'mock-log'`), call `Mark reviewed`, assert RRB practice attempt count is unchanged and mock score/date are untouched; call `Log retry`, assert exactly 1 new RRB attempt labelled `Retry` links to `Q7` and parent mock score/date remain identical after remount/reload; assert legacy `studyEvents` missing new kinds coexist cleanly.
- [ ] **Step 2: Run tests to verify failure**
- [ ] **Step 3: Implement flag/review/retry events, storage methods, Exam Room filters UI, and mock/practice `"Flag question"` hooks**
- [ ] **Step 4: Run `npx vitest run tests/features/question-flags-retry.test.tsx tests/data/backup-v2-migration.test.ts` & `npm run typecheck`**

---

### Task 3: Smart Today Decision Engine, Draft->Confirm Study Planner & Session Start/Finish

**Files:**
- Modify: `src/domain/types.ts` (add `StudyMilestone`, `DayAvailability`, `StudySessionBooking`, `LoggedStudySession`, new event kinds `milestone`, `milestoneRemove`, `availability`, `booking`, `studySession`, optional `bookingId?`, `sharedTopicId?`, `examTrackId?`, `flagId?` on `Run`)
- Modify: `src/data/content/schemas.ts` (Zod validation for new planner/session event kinds)
- Create: `src/domain/study-planner.ts` (pure scheduler: `computeTodayRecommendation` 4-tier priority engine, `buildScheduleDraft`, `reconcileStudyPlanEvents`)
- Modify: `src/domain/exam-tracks.ts` (integrate `milestones`, `availability`, `bookings`, `studySessions` into `TrackWorkspaceState`)
- Modify: `src/data/storage/storage-adapter.ts` (add `saveMilestone`, `removeMilestone`, `setWeeklyAvailability`, `confirmStudyScheduleDraft`, `completeStudySession`)
- Modify: `src/features/tracker/StudyPlanPanel.tsx` & `StudyPlanPanel.css` (upcoming exam/mock dates editor, weekly availability minutes per weekday, Draft -> Confirm table preserving completed/confirmed bookings)
- Modify: `src/features/countdown/CountdownView.tsx` & `CountdownView.css` ("Next Study Session" open-slot card displaying priority reason + `"Start Session"` launching `/focus` timer with linked booking/topic/flag context)
- Modify: `src/features/focus/FocusView.tsx` (record `studySession` + minutes ONCE per run via idempotent `runId`/`bookingId` key, auto-mark shared topic `Studying`/`Studied` when requested so all matching track checklists update)
- Test: `tests/domain/study-planner.test.ts`, `tests/features/today-session-flow.test.tsx`

**Interfaces:**
- Produces:
  - `computeTodayRecommendation(input: { todayLocal: string; catalog: ExamTracksCatalog; workspace: TrackWorkspaceState; targetDate?: string }): TodaySessionRecommendation`
  - `buildScheduleDraft(input: { todayLocal: string; horizonDays: number; availability: Record<WeekdayIndex, number>; milestones: readonly StudyMilestone[]; existingBookings: readonly StudySessionBooking[]; catalog: ExamTracksCatalog; workspace: TrackWorkspaceState }): StudySessionBooking[]`

- [ ] **Step 1: Write failing unit & feature tests for Check 3**
  - Test the 4 versions of the same open slot: (a) approaching RRB mock before GATE -> recommends RRB prep; (b) no upcoming date -> recommends unfinished shared topic (`boolean` or shared starter); (c) all shared topics studied -> recommends unreviewed flagged question; (d) all flags reviewed -> recommends unfinished single-exam topic.
  - Test Draft -> Confirm flow on `StudyPlanPanel`, Start Session from Today -> Finish on `/focus` -> cold reload -> logged minutes appear ONCE and shared topic checklists reflect update.
- [ ] **Step 2: Run tests to verify failure**
- [ ] **Step 3: Implement pure `study-planner.ts`, event projections, Planner UI, Today recommendation card, and Focus idempotent session completion**
- [ ] **Step 4: Run `npx vitest run tests/domain/study-planner.test.ts tests/features/today-session-flow.test.tsx tests/features/views.test.tsx`**

---

### Task 4: Missed Sessions Catch-Up & Availability Change Conflict Preview

**Files:**
- Modify: `src/domain/study-planner.ts` (pure `findMissedBookingsAndCatchUpSlots`, `evaluateAvailabilityChange`, skipping days holding existing confirmed bookings and preserving completed sessions/minutes)
- Modify: `src/domain/types.ts` & `src/data/content/schemas.ts` (`bookingAction` event kind: `accept_catchup` | `decline_catchup` | `keep_conflict` | `move_conflict` with `targetDate` & `bookingId`)
- Modify: `src/data/storage/storage-adapter.ts` (`applyBookingResolution(bookingId, action, targetDate?)`)
- Modify: `src/features/tracker/StudyPlanPanel.tsx` & `src/features/countdown/CountdownView.tsx` (Missed Session catch-up card with Accept/Decline + Availability Change conflict preview before moving a confirmed booking)
- Test: `tests/features/planner-catchup-conflicts.test.tsx`

- [ ] **Step 1: Write failing tests for Check 4**
  - Seed Monday confirmed session (missed vs `todayLocal`), Tuesday confirmed Mock Prep, Thursday free (`>= plannedMinutes`). Assert Thursday appears as catch-up suggestion. Decline -> Monday stays missed and calendar untouched. Accept -> Monday moves once to Thursday (Tuesday stays Mock Prep). Then remove Thursday from availability -> Thursday confirmed booking stays intact while conflict warning asks confirmation before moving.
- [ ] **Step 2: Run tests to verify failure**
- [ ] **Step 3: Implement catch-up detector, availability conflict previewer, `bookingAction` persistence, and interactive approval UI**
- [ ] **Step 4: Run `npx vitest run tests/features/planner-catchup-conflicts.test.tsx tests/domain/study-planner.test.ts`**

---

### Task 5: Full-Session Backup Compatibility & Paired Mock+Flag Guest Sync

**Files:**
- Modify: `src/domain/backup.ts` (verify v1 & v2 export/import preserve plans, availability, milestones, bookings, flags, reviews, retries, study sessions, and revision undos; gracefully migrate older backups lacking `topic` on practice or `exam` on mock without error)
- Modify: `src/data/firestore/cloud-sync.ts` (implement `GuestMergePair` detection: when a new guest `flag` event references a `sourceId` mock/practice previously left on device (`declinedIds`), group `[parentRecord, flag]` into a pair scoped ONLY to those two IDs while leaving unrelated declined guest items in `declinedIds`; implement `resolveGuestPairConsent(uid, pair, includePair)`)
- Modify: `src/app/Shell.tsx` (render named pair choices alongside standalone guest-work choices in the Guest Work Merge banner)
- Modify: `firestore.rules` & `scripts/test-rules.ts` (validate `studyEvents` covers new v2 kinds cleanly while enforcing size & owner create-only constraints)
- Test: `tests/data/backup-v2-migration.test.ts`, `tests/data/cloud-sync.test.ts`

**Interfaces:**
- Produces:
  - `getPendingGuestMergeItems(uid: string): { pairs: GuestMergePair[]; standalone: TrackStudyEvent[] }`
  - `resolveGuestPairConsent(uid: string, pair: GuestMergePair, includeInAccount: boolean): void`

- [ ] **Step 1: Write failing tests for Check 5**
  - Restore an older backup missing `topic` on practice and missing `exam` on mock, upgrade with planner/flag/retry/revision-undo work, export and restore twice asserting equal counts, dates, logged minutes, and links.
  - Simulate guest profile keeping Mock `M1` & Study `S1` on device (`Leave on device`), later flagging `Q7` on `M1`, signing in and declining `(M1 + Q7)` -> assert neither uploads; repeat accepting pair under an interrupted Firestore failure -> retry sync -> assert exactly `M1` and `Q7` arrive cleanly while `S1` remains local-only on device.
- [ ] **Step 2: Run tests to verify failure**
- [ ] **Step 3: Implement paired guest consent grouping in `cloud-sync.ts` & `Shell.tsx` + verify backup round-trips**
- [ ] **Step 4: Run `npx vitest run tests/data/backup-v2-migration.test.ts tests/data/cloud-sync.test.ts` & `npm run test:rules`**

---

### Task 6: Public Release Bundle Privacy Scan, Docs & End-to-End Preview Rehearsal

**Files:**
- Create: `scripts/check-public-bundle.ts` (scans built `dist/` for personal emails, `.env` Firebase credentials, service-account JSON strings, `polaris-archive/`, and private full question-bank payloads outside allowed public assets; wire `"check:public": "tsx scripts/check-public-bundle.ts"` in `package.json`)
- Modify: `package.json`, `docs/PRD.md`, `docs/DATABASE.md`, `docs/SECURITY.md`, `docs/TESTING.md`, `README.md`
- Create: `tests/e2e/public-session-rehearsal.e2e.test.tsx` (complete guest -> 7 tracks -> plan -> session -> topic practice & revision undo -> flag & retry -> export/restore x2 -> offline `.env`-off safety)

- [ ] **Step 1: Write `tests/e2e/public-session-rehearsal.e2e.test.tsx` & `scripts/check-public-bundle.ts`**
- [ ] **Step 2: Run full verification suite after final edit:**
  - `npm run typecheck`
  - `npx tsc -p tsconfig.e2e.json --noEmit`
  - `npm run content:check`
  - `npm run test:rules`
  - `npm run check:contrast`
  - `npm test`
  - `npm run test:e2e`
  - `npm run build`
  - `npm run check:public`
- [ ] **Step 3: Rehearse live preview build across phone (`390px`/`320px`) & desktop keyboard (`1280px`) via `node preview.mjs 4186` + headless Chromium CDP across all 7 tracks (plus emulator run if Firebase CLI & Java exist locally)**
