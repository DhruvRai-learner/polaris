# Polaris: Architecture

Status: draft for owner approval. Depends on PRD.md. Data shapes live in DATABASE.md.

## 1. Stack decisions

| Layer | Choice | Reason |
|---|---|---|
| Build | Vite | Fast dev loop, plain static output, no server to run. |
| Language | TypeScript, strict | Question and mission data is the product. Types catch broken records at build time. |
| UI | React with function components | Largest pool of documented patterns for AI coding agents and libraries. This is a call made by the planner, not by the owner. |
| Routing | React Router | Standard, file-light. |
| State | Zustand for client state, Firestore for persisted user data | Small API, no boilerplate. |
| Validation | Zod | One schema validates content files at build and user data at the edge. |
| Math display | KaTeX | GATE questions need equations. |
| Backend | Firebase Auth and Cloud Firestore, hosted on Firebase Hosting | Accounts, sync and offline cache without running a server. |
| Styling | Plain CSS with design tokens (CSS custom properties), 8 themes, and `hairline` / `card` layout modes | See DESIGN_SYSTEM.md. No utility-class framework. |
| Motion | `motion` (`LazyMotion` + `domAnimation` + `MotionConfig reducedMotion="user"`) for UI drawers, modals, and tabs; inline SVG `stroke-dashoffset` CSS transitions for Focus timer | Timer rings remain zero-dependency; UI transitions respect reduced motion. |
| Tests | Vitest, Testing Library, `vitest.e2e.config.ts` E2E suite, Chrome DevTools live audit, Firebase rules check | See TESTING.md and UI_REDESIGN_PLAN.md. |

Versions are pinned in the lockfile at project start. Do not upgrade major versions without an ADR note in this file.

## 2. Layers and boundaries

```
UI (features, components)        src/features, src/ui, src/app
   |  calls
Domain (pure TypeScript)         src/domain
   |  asks for data through interfaces
Data (adapters)                  src/data  (content loader, Firestore repositories)
```

Rules:
- `domain` has no React, no Firebase, no `Date.now()` called inside functions (time is passed in). This keeps scoring, skills, countdown and picker testable.
- `ui` never imports from `data` directly. It reads through hooks in `features/*` that call repositories.
- `data` is the only place that knows Firestore paths or content file locations.
- Cross-feature imports go through a feature's `index.ts`.

## 3. Repository layout

```
polaris/
  docs/                      the eight planning docs
  content/                   static, versioned, validated at build
    config/skills.json
    exams/<exam-id>.json
    syllabus/<exam-id>.json
    questions/<exam-id>/<paper-id>.json
    missions/<exam-id>/<topic-id>.json
    motivation.json
  src/
    app/                     routes, providers, shell
    features/                missions, practice, tracker, focus, skills, countdown, profile, settings
    domain/                  scoring, skills, missions, picker, countdown, timer, themes, smart-notes
    data/                    content/, firestore/, storage/
    ui/                      shared components (Button, Dialog, Tabs, Badge, KaTeXView, MathMarkdown, ActiveRecall, SmartNoteCallout, WikilinkText, FieldError, StarMarker, StateBlock)
    styles/                  tokens.css, base.css, layout.css
  scripts/                   validate-content, check-contrast, verify-questions, test-rules, bundle-katex-fonts, import-papers, import-workbook, publish-papers
  tests/e2e/
  firestore.rules
  firestore.indexes.json
  firebase.json
```

## 4. Content versus user data

- **Content** (exams, syllabus, missions, motivation lines, skill config) is JSON in the repo. It is reviewed through the normal change process, validated by `npm run content:check`, and shipped as static files, split into one chunk per exam.
- **Question papers are different.** They stay in the repo as the source of truth but are **not** part of the public hosting build, because static files on Hosting are readable by anyone with the URL. Proposed default (decision pending, PRD open question 1): `scripts/publish-papers` writes papers and questions into Firestore collections `papers` and `questions`, readable only by allowlisted accounts and writable only by that script using admin credentials kept outside the repo. The allowlist holds the owner until rights are confirmed. This stays on the free Firebase plan. Development uses a small fixture marked as fixture.
- **User data** (targets, progress, attempts, sessions, skill events) lives in Firestore under the user's own path.
- Every attempt stores the `contentVersion` of the paper it used, so fixing an answer key later never rewrites history silently.

## 5. How a request moves

Example: accept a mission.

1. The student presses "Draw a topic". `features/missions` asks `domain/picker` for a topic, passing the tracker rows and a random source.
2. The picker returns a topic id. The UI loads that mission file from the content loader and shows the card.
3. The student presses "Accept mission". The feature creates a `Run` of kind `mission` with `startedAt` and `deadlineAt` (from `domain/timer`) and writes it through the `runs` repository.
4. The timer view reads `deadlineAt` and renders remaining time from the current clock on each frame tick. Nothing counts seconds in memory.
5. On finish, `domain/missions` computes the outcome (`beat`, `met`, `missed`), `domain/skills` receives the event, and the repository appends it to the event log. Skill levels are recomputed from the log, not stored as the source of truth.

## 6. Offline and sync

- Firestore offline persistence is on. The shell shows one of: Saved, Saving, Offline (will sync).
- Content files are cached by the browser. Offline means an already-loaded tab keeps working and syncs later. Opening the site with no network needs a service worker, which comes after MVP (PRD open question 5).
- Conflicts: one student, several devices. Event-log writes are append-only so they never conflict. Settings and tracker rows use last write wins with a client timestamp.

## 7. Time

- Store instants as UTC ISO strings. Store exam dates as `YYYY-MM-DD` with no time.
- Days remaining compares local calendar dates, not 24-hour blocks.
- Domain functions take `now` as an argument.

## 8. Errors and states

Every data-backed screen implements four states: loading, empty, error, ready. Each names the cause and the next action. Error boundaries wrap each route. Firestore failures never block reading cached data.

## 9. Not decided here

- Hosting domain name
- Whether and when to add a service worker (see section 6)
- Analytics: off by default. Adding any needs a note in SECURITY.md first.

## 10. Reference material

The old Polaris build, the GATE ECE ledger and the OIR mock files are reference only. Port data through scripts in `scripts/`. Do not copy their code wholesale: the old build is a 164 KB single page with plain script tags and a hardcoded owner name.

## 11. Multi-Track Catalog, Lazy Cloud Adapter & Bundle Splitting

- `src/data/content/exam-tracks-catalog.ts` loads `content/exam-tracks.json` independently of `loader.ts` (keeping Node CLI checks free of Vite `import.meta.glob` macros and keeping entry bundles small).
- `vite.config.ts` splits `vendor`, `katex`, `motion`, `cloud` (`firebase` / `@firebase`), `revision-sheets`, and `missions-content` chunks cleanly with zero CDN dependencies.
- `src/data/firestore/firebase-client.ts` and `cloud-sync.ts` lazily dynamic-import `firebase/app`, `firebase/auth`, and `firebase/firestore/lite` strictly when all four `VITE_FIREBASE_*` environment variables are configured; unconfigured offline builds make zero network calls.
- `src/domain/exam-tracks.ts` and `src/domain/backup.ts` keep `deriveTrackWorkspaceState`, `convertV1ToTrackEvents`, and `validateBackupJson` (supporting both `schemaVersion: 1` and `schemaVersion: 2`) pure and deterministic.
