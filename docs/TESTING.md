# Testing Polaris

[GitHub Actions](../.github/workflows/ci.yml) runs on pushes to `main` and pull requests. Use Node 22 to reproduce CI. Run checks from the repository root. A passing jsdom workflow, a passing browser check and a successful emulator sync provide different evidence.

## 1. CI gates

```sh
npm ci
npm run typecheck
npm run lint
npm run content:check
npm run test:rules
npm test
npm run test:e2e
npm run build
npm run check:public
npm run check:contrast
npm audit --audit-level=high
```

Stop at a failure, record the failing command and diagnose its cause. Do not rerun a flaky case until it happens to pass. Keep coverage and thresholds intact. Run the affected suite again after the fix. For a dependency release, also run `npm audit --audit-level=low` and `npm audit --omit=dev --audit-level=low`. Report the results separately from the CI threshold.

| Check | What it covers |
| --- | --- |
| Typecheck and lint | Both run `tsc --noEmit` under [the root configuration](../tsconfig.json). The root excludes `tests/e2e`. |
| Content | [Validation](../scripts/validate-content.ts) checks content schemas, consistency and copy. Review source links, duplicates, answer status, verification metadata, hash changes and draft labels when importing content. |
| Rules | [test-rules.ts](../scripts/test-rules.ts) checks local invariants and rules text. It does not launch Firebase emulators. |
| Unit and component | [Vitest](../vitest.config.ts), Testing Library and jsdom, including colocated tests. |
| End-to-end workflows | [Vitest E2E](../vitest.e2e.config.ts) runs `tests/e2e/**/*.e2e.test.{ts,tsx}` under jsdom. Browser rendering is checked separately. |
| Production build | The prebuild step bundles math fonts. TypeScript and Vite build `dist/`. Review [the public bundle scan](../scripts/check-public-bundle.ts) and [contrast checks](../scripts/check-contrast.ts). |

## 2. Unit and integration cases

| Subject | Required cases |
| --- | --- |
| Calendar | Today, tomorrow, passed target, leap day, local midnight and different time zones. Preserve personal dates and missing defaults. |
| Picker and Focus | Repeatable draws, empty and revision pools, one active run, pause, resume, reload, sleep, overdue finish and stale runs. Round step plus practice and test time up to five minutes with a five-minute minimum. Test both sides of the 10% outcome boundary and incomplete mission credit. |
| Scoring | MCQ penalty by marks, no negative NAT or MSQ marking where specified, unanswered and unverified items, partial eligibility and visible scored count. Test unanswered separately from wrong. |
| Mastery | Shared theory, distinct revision dates, 39 versus 40 questions, 89% versus 90%, complete final sets, retries, manual override and independent exams. |
| Skills and habits | Deterministic levels, floor of one, rolling windows, study-day changes, dated entries, four successes out of five scheduled days and declined progression. |
| Planner | Confirmed slots, nearest milestone, shared topic, flag and single-exam fallback. Check missed sessions and approval before moving a booking. |
| Storage | v1 snapshot recovery, v2 replay twice, malformed JSON, oversize file, missing exam, denied storage, quota failure and demo isolation. |

Both Vitest configurations isolate files and use one worker. [The shared matchMedia fixture](../tests/match-media.ts) supports motion and theme tests in jsdom. Resolve controls before timing the actual click. [The interaction test](../tests/e2e/core-routes-invariants.e2e.test.tsx) asserts the DOM result and a response below 400 ms for the theme, practice tab and root-cause choice.

## 3. Rendering and accessibility

| State | What to verify |
| --- | --- |
| Loading | Announce progress and prevent duplicate submission. Keep an accessible name on busy controls. |
| Empty | Explain what is missing and offer an action such as setup, choosing another filter or logging outside practice. |
| Error | Preserve entered values. Associate inline errors with fields. Offer a safe retry or cancellation. Invalid imports leave data unchanged. |
| Ready | Confirm the correct exam, topic, dates and counts. Reload and compare. Keep keyboard focus in a sensible place. |

Test Tab and Shift+Tab, Enter, Space, arrow navigation, Escape and focus return. Exclude hidden recall content and inert elements from focus. Verify visible focus, 44px targets, reduced motion, browser zoom and readable text at narrow widths. Check all eight themes with the contrast script. Record actual screen-reader checks separately from automated assertions.

## 4. Browser rehearsal with Playwright

Build first, then run `node preview.mjs` and open [the preview](http://127.0.0.1:4173/). Use a separate Playwright installation or browser testing environment. The project has no Playwright npm script. Use fresh isolated profiles, synthetic data and local clocks for deterministic dates. Never deploy a test-mode build to expose private paper fixtures.

Run Chromium on phone and desktop layouts. Include Firefox and WebKit before release. Exercise 320, 390, 768 and 1280px and the 700/701 and 768/769 boundaries. Try both light and dark. Collect page, console and HTTP errors and check for page overflow after fonts settle.

1. Open Today, launch and dismiss search and setup, and exercise the mobile sheet or collapsed desktop rail. Confirm phone shortcuts and the header Focus action. Check deep links after reload.
2. Choose GATE EC and RRB JE. Pin one, add an upcoming mock for the other, and review the explanation. Confirm a suggested slot. Open a mission, mark study steps, start Focus, pause, reload and finish. Check actual elapsed minutes in Tracker.
3. Log one scored outside set on a shared topic. Confirm it appears once under the chosen exam. Leave another set unscored. Flag a question, mark it reviewed and retry. Inspect attempt counts and mastery after each action.
4. On the compact Practice toolbar, open Practice options. Test multiplication, memory store and recall, angle units and Escape. In a permitted test fixture, check timed mode, coaching lock, submission, unverified labels and a root-cause choice.
5. Open Sheets and select **Inverting amplifier gain**. Inspect math fonts, fractions and diagrams. Toggle recall and check keyboard access to hidden answers. Visit Skills, Tracker and Settings.
6. Export both formats. Import a prior release snapshot into a fresh profile, reapply a v2 backup twice and compare stable IDs, study minutes and exam assignment. Reject a corrupt backup and recheck the data.

Use [the public session rehearsal](../tests/e2e/public-session-rehearsal.e2e.test.tsx), [habit scenarios](../tests/e2e/habits.e2e.test.tsx) and [revision sheet workflows](../tests/e2e/revision-sheets.e2e.test.tsx) as automated companions.

## 5. Firebase emulators

Run Auth on `127.0.0.1:9099` and Firestore on `127.0.0.1:8080` with the repository rules. In a local development build only, set the four [Firebase client variables](../.env.example) to synthetic configuration with a `demo-` project ID and enable `VITE_POLARIS_EMULATOR=true`. Verify both emulator connections first. Do not use production accounts.

- Sign in from two isolated profiles. Before guest consent, check that the second profile has no guest practice. Confirm transfer, sync again and verify exactly one practice record. Repeat the decline and mock-plus-flag cases independently. Sign out.
- Attempt cross-account reads with isolated test identities. Check owner creation, event ID mismatch, oversize body, immutable event updates, conditional deletion, draft revision increments and restricted paper access against [the rules](../firestore.rules).
- Edit different answers offline, then make competing edits to one answer. Reconnect in both orders. Defer, reload and resolve the conflict. Submit once. Repeat with discard and confirm a stale edit cannot reopen the draft.

## 6. Release evidence and rollback

Record revision, command, result, browser, viewport, theme, action, observed result and anything skipped. Distinguish emulated layouts from physical phones. Include a physical phone and desktop and phone screen-reader checks in the manual checklist. Independently compare the countdown to a calendar and sample changed verified keys against their official sources. Record missing coverage without claiming full accessibility compliance.

For rollback, keep the prior revision and a private backup. Preserve the original event IDs and storage keys. Check the matching profile's `polaris.adaptive.v1` recovery fields when returning to the newer build. Device-only practice drafts are separate from the JSON progress export.

## 7. Documentation checks

Verify relative links from each document, commands against [package.json](../package.json), examples against source and the release sequence against CI. Run `git diff --check`. Keep proposals clearly labeled and avoid placing private paths, tokens or real student data in examples.

## 8. Antislop audit

The project uses After mode. Build first, then review. Record each finding in `anti-slop/audit-NNN-YYYY-MM-DD.md` with its rule, priority and reason. Use Hard Gate, Purpose Gate and Quality Locks for high, medium and low priority. The owner chooses numbered fixes. Record follow-up outcomes in `audit-NNN-followup-YYYY-MM-DD.md` and include delivery evidence with the release.
