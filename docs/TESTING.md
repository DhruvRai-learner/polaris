# Polaris: Testing

Status: draft for owner approval. Test locations follow ARCHITECTURE.md.

## 1. What a pass means

A release is ready when:
1. Automated tests pass (unit, component, rules, e2e).
2. `npm run content:check` passes.
3. The manual checklist in section 7 is done and recorded.
4. The antislop Delivery Gate report exists with evidence for every item.

No performance number or accessibility conformance claim is reported unless it was measured and the method is stated.

## 2. Unit tests (Vitest)

Everything in `src/domain` is pure and gets example-based tests. Required cases:

| Area | Cases |
|---|---|
| Scoring | Negative marking for 1-mark and 2-mark MCQ; no negative for NAT and MSQ; unanswered scores zero; only `verified` answers count; unverified answers are counted as `unscoredCount`. |
| Days remaining | Same day returns 0; day before returns 1; past dates are negative; month and year boundaries; leap day; student in a different timezone than the server. |
| Timer | Remaining time computed from `deadlineAt`; correct after a simulated reload and after the clock jumps forward (sleep); outcome `beat`, `met`, `missed` at the boundaries; finish after deadline still allowed. |
| Run lifecycle | One active run at a time; `beat` at and above the configured share left and `met` just below it; `missed` after the deadline; finish with an incomplete checklist or failed test gives `credit = none`; abandon after 24 hours past the deadline on next open; free tasks and missions share the same code. |
| Par time | Formula from DATABASE.md; rounding up to 5 minutes; student may tighten but not loosen past par. |
| Picker | Pool excludes mastered by default; includes with the switch; empty pool returns null; seeded random is repeatable; drawing never mutates input. |
| Skills | Same events give same levels; no events give level 1; levels fall when events age out of the window; floor at level 1; config change changes thresholds with no code change. |
| Import and export | Valid file round-trips; invalid file changes nothing; wrong `schemaVersion` is rejected with a message. |

## 3. Content tests

`npm run content:check` runs in CI and before every release. It fails on:

- Schema violations in any file under `content/`
- Duplicate ids
- A `verified` answer without `verifiedBy`, `verifiedOn` or a matching content hash
- `needs-review` or `none` answers that carry a value or lack `reviewNotes`
- An answer label that is not among the options
- A mission without `reviewStatus`
- A quote without author and source link
- An exam pattern or marking rule without `officialSource`
- Em dashes and banned marketing words in user-facing strings

For each imported paper the check also prints counts by answer status, so a paper with many unverified keys is visible before release.

## 4. Component tests (Testing Library)

- Each component's states: default, loading, empty, error, disabled.
- Keyboard: Tab order, Enter and Space on buttons, Escape closes dialogs, arrow keys move tabs.
- The question view renders KaTeX and sanitised markdown, and strips script content.
- Unverified-key banner appears whenever a question is not `verified`.
- Draft missions always show the draft label.

## 5. Firestore rules tests (emulator)

- A signed-out user cannot read or write anything.
- User A cannot read or write user B's documents.
- Valid writes pass, and each invalid case fails: wrong type, out-of-range number, unknown enum, oversize string, extra fields on `profile`.
- `events` can be created but not updated, and not deleted unless `profile/main.deletionRequested` is true.
- `papers` and `questions` are readable only by allowlisted accounts and are never client-writable.
- Run in CI with the Firebase emulator suite.

## 6. End-to-end tests (Playwright, emulators)

Browsers: Chromium for every run; Firefox and WebKit before each release. Test against viewports 320, 390, 768 and 1280.

Critical flows:
1. Sign up, sign out, sign in, delete account.
2. Set an exam target date; days remaining updates; reload keeps it.
3. Draw a mission, accept it, reload mid-timer, finish, see the outcome and skill change.
4. Miss a deadline (fake clock): the motivational line appears when the deadline passes, finish still works, no level is removed by this alone. Tapping Finish at once on a mission earns no credit.
5. Practice a topic set and a full paper in both modes; result shows scored and unscored counts.
6. Edit a tracker row; offline edit syncs after reconnect.
7. Toggle theme; reload keeps it; both themes pass the contrast script.
8. Export, then import into a fresh account.
9. Keyboard only: complete flow 3 without a mouse.
10. `prefers-reduced-motion`: the draw, accept and level-up moments become instant.

Every run asserts: no console errors, no uncaught exceptions, no horizontal overflow at the listed widths, touch targets at least 44px.

## 7. Manual checklist (recorded per release)

- Click every control on every screen, in both themes, at 390px and 1280px. Record element and result (for example "Accept mission -> timer starts, no console errors"). A claim without this list is not a pass.
- Screen reader smoke test of Today, a question, and the timer on one desktop and one phone reader.
- Real device check on at least one phone. Write down model and browser.
- Compare days remaining against an independent calendar.
- Read three verified questions against the official source.

## 8. Antislop audit

The owner chose After mode: build first, then audit.

- Audit file: `anti-slop/audit-NNN-YYYY-MM-DD.md` with numbered findings, each citing the rule (R-xx), priority (Hard Gate high, Purpose-Gate medium, Quality Locks low) and one-line reason.
- The owner picks numbers to fix. Unmentioned numbers are not touched. Fixes are followed by `audit-NNN-followup-YYYY-MM-DD.md`.
- The Delivery Gate report accompanies every release.

## 9. CI order

1. Run `npm ci`, `npm run typecheck` and `npm run lint`.
2. Validate content and local rule invariants with `npm run content:check` and `npm run test:rules`.
3. Run `npm test` and `npm run test:e2e`. Both suites use Vitest with jsdom.
4. Build with `npm run build` and scan the result with `npm run check:public`.
5. Run `npm run check:contrast` for all eight themes and `npm audit --audit-level=high`.

### Browser and emulator checks for the adaptive release

Run these separately from CI. Use fresh browser profiles and fictional work.

- Serve `dist` with `node preview.mjs 5198`. With no public paper approval, Practice must open the outside log. Check 320, 390, 700, 701, 768, 769, 1024 and 1280 pixel widths. Check search, Escape, four phone tabs and keyboard access to the rail.
- Enter and exit the demo. The original profile must be unchanged. Complete setup, pin GATE EC and add a nearer RRB JE mock. Confirm a 25-minute Boolean algebra booking, return from the timer shortcut and finish once. Close the summary and verify zero attempts. Log one scored RRB JE set, reload and verify unchanged GATE practice.
- Mark a linked sheet revised, undo it and inspect both checklists. Follow each Skills action. Try a legacy restore twice, a malformed backup and a failed storage write. Check the original data and IDs after each.
- For device sync use a local demo Firebase project with Auth on port 9099 and Firestore on 8080. In development only, use `VITE_POLARIS_EMULATOR=true` with a project ID beginning with `demo-` and synthetic Firebase configuration. Keep the production database untouched.
- In two isolated profiles on the same test account, open one set. Disconnect both, edit different answers and make competing edits to question 2. Reconnect in each order. Defer the conflict, reload, resolve and submit. Check one practice event for that draft ID. Repeat with discard and an offline edit, then verify a second account cannot read that document.
- To roll back a screen, preserve the storage keys and immutable event records. A legacy client may omit the upgraded fields. The newer client recovers decisions and scored evidence from `polaris.adaptive.v1` for the same profile. Keep a full JSON backup before switching builds. Device-only drafts stay in the browser and are separate from the progress export.

A failure stops the pipeline. Do not retry a flaky test into a pass: fix the cause or quarantine it with a note in the pull request.

## 10. Known limits to state in release notes

Say which browsers and devices were actually tested. Say that screen-reader testing was a smoke test, if it was. Do not claim WCAG conformance without an external audit.

## 11. Unified 7-Track, Revision Sheets, Cloud-Sync & Full Study Session Coverage

- `tests/domain/exam-tracks.test.ts`, `tests/domain/study-planner.test.ts`, `tests/data/backup-v2-migration.test.ts`, `tests/data/cloud-sync.test.ts`, `tests/features/multi-track-ui.test.tsx`, `tests/features/question-flags-retry.test.tsx`, `tests/features/today-session-flow.test.tsx`, `tests/features/planner-catchup-conflicts.test.tsx`, `tests/features/RevisionSheetsView.test.tsx`, `tests/e2e/seven-track-unified.e2e.test.tsx`, `tests/e2e/revision-sheets.e2e.test.tsx`, and `tests/e2e/public-session-rehearsal.e2e.test.tsx` verify multi-track projections, 4-tier Today recommendations, catch-up & availability conflict preservation, topic practice & revision undo, question flagging & retries, paired guest merge consent, backup idempotency, and cold-reload persistence.
- `scripts/test-rules.ts` (`npm run test:rules`) and `scripts/check-public-bundle.ts` (`npm run check:public`) assert `.env`-off safety, owner-only create-only `studyEvents` rules, zero personal emails/credentials/private workbook leaks in `dist/`, alongside `npm run check:contrast`, `npm run content:check`, and live Chromium inspection (`node preview.mjs`).
