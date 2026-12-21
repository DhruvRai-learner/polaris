# Polaris architecture

Polaris serves a React application from Vercel. A student can complete a study session in a browser with no account. Firebase adds identity and cross-device sync when configured. The local workspace remains the starting point.

[Product requirements](PRD.md) · [Data model](DATABASE.md) · [Security boundaries](SECURITY.md) · [Release checks](TESTING.md)

## System overview

```mermaid
flowchart LR
    V[Vercel static files] --> B[Browser and React Router]
    B --> F[Feature components]
    C[Versioned study content] --> F
    F <--> D[Domain functions]
    F <--> S[Storage adapter]
    S <--> L[(Browser localStorage)]
    B -. optional sign-in .-> A[Firebase Auth]
    A --> Y[Account sync]
    S <--> Y
    Y <--> R[(Firestore with owner rules)]
    F -. optional study help .-> M[Browser model]
```

[App.tsx](../src/app/App.tsx) mounts the shell, motion provider and per-route error boundaries. Today lives at `/`. Other routes are `/missions`, `/focus`, `/practice`, `/sheets`, `/sheets/:sheetId`, `/tracker`, `/skills` and `/settings`. Unknown paths return to Today. [Vercel routing](../vercel.json) sends deep links to the SPA entry. A rewrite supplies HTML and grants no database access.

## Stack and responsibilities

| Layer | What runs here |
| --- | --- |
| Delivery | Vite builds `dist/`. Vercel serves it. [preview.mjs](../preview.mjs) exercises the built SPA locally. Firebase Hosting also has a configuration in the repository. |
| Browser | React 19, React Router, TypeScript, CSS tokens, Motion and local SVGs. KaTeX and DOMPurify handle mathematical content. |
| Validation | Zod validates public content, imports, events and practice drafts. [Schemas](../src/data/content/schemas.ts) and [types](../src/domain/types.ts) define data contracts. |
| Study logic | Domain functions project an event history into a workspace and compute recommendations, exam mastery and habits. Pass dates and random sources explicitly where results depend on them. |
| Persistence | [StorageAdapter](../src/data/storage/storage-adapter.ts) manages local state. [Cloud sync](../src/data/firestore/cloud-sync.ts) and [draft sync](../src/data/firestore/draft-sync.ts) use Firebase Auth and Firestore Lite. |
| AI | The study guide computes weekly summaries and plans locally. [StudyAssistant](../src/features/study-coach/StudyAssistant.tsx) can use a supported browser model. There is no server-side prompt relay. |

This release has no Next.js server, Supabase database, Clerk session middleware, Stripe billing or Resend mail service. Adding a hosted API would introduce a new trust boundary and needs its own design.

## Repository map

```text
polaris/
  .github/workflows/   GitHub Actions verification
  content/             tracks, syllabus, missions, skill config, sheets and questions
  public/              fonts, brand artwork and other public assets
  src/
    main.tsx           browser entry and style imports
    app/               routes, shell, search and error boundaries
    features/          Today, setup, Focus, Practice, Tracker and other views
    ui/                shared controls, dialogs, notes and math
    styles/            tokens, base, layout, adaptive, hybrid and study math
    domain/            study policies, projections, scoring and backup validation
    data/
      content/         catalog, loaders and schemas
      storage/         browser workspace
      firestore/       account lifecycle, consent and draft reconciliation
  scripts/             content, rules, privacy, fonts and contrast checks
  tests/               unit, component and jsdom workflow suites
  docs/                product and engineering references
  android/             Android project, separate from the Vite release
  firestore.rules      cloud authorization policy
  vercel.json          production SPA routing
```

## Five steps from practice to progress

1. **Select the context.** On Practice, choose a topic and an exam. If multiple selected exams cover it, ask for the exam before saving. An unchecked result can remain unscored.
2. **Record the attempt.** The feature passes the dated set to the storage adapter. A practice change carries the exam, count, source and optional scoring evidence inside an event with a stable ID.
3. **Persist locally.** The adapter writes the workspace and notifies subscribers. Demo work remains isolated. Surface a local save failure before the student leaves.
4. **Recompute progress.** [Exam tracks](../src/domain/exam-tracks.ts) projects the event log. [Mastery](../src/domain/mastery.ts) evaluates the selected exam and topic. [Habits](../src/domain/habits.ts) applies scope and schedule. A retry can increase practice volume without altering mastery evidence.
5. **Sync eligible changes.** With a configured account, pull and validate remote events, merge by ID, then upload eligible missing events. Honor guest decisions. Open paper drafts follow a separate revision and answer-conflict protocol.

## Offline behavior and failure handling

An already loaded page uses browser storage. The local save state is distinct from the account sync state. A failed sync should leave a recoverable local copy and an explicit retry path. A cold launch without network access depends on available assets and is outside the web guarantee.

Use local calendar dates for exam days, study dates and habit schedules. Use timestamps for elapsed time and ordering. Reconstruct a Focus run from its saved state after reload. Render loading, empty, error and ready states, and preserve input when recovery is possible.

## Scaling and release decisions

- [Vite configuration](../vite.config.ts) splits vendor, KaTeX, motion, cloud, revision sheets and mission content. Firebase loads on demand when all four client settings are present. Verify the emitted bundle before publishing any new content.
- Sync scopes reads by user, orders events by `receivedAt` and uploads at most 40 changes per batch. First sync can read an entire history. Before increasing volume, measure startup time, storage pressure and reads per account. A pagination change should include stable tie handling for equal timestamps and a replay test.
- A browser storage quota failure calls for recovery and export. Avoid automatic deletion or compaction of a student's history. Any new snapshot scheme needs a versioned restore path.
- The dependency update uses Zod 4 with explicit string record keys and Vitest 4 with isolated files and one worker. Both JSON formats remain supported. The lockfile records resolved versions. Validate both formats and the deployed app before adopting another major version.
