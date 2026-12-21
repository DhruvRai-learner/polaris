# Polaris security and privacy

Protect a student's study history, notes, identity, draft answers and backups. Treat browser storage, imported JSON, question text and data read from Firestore as untrusted input. Separate what the application checks from what the database enforces.

[Data model](DATABASE.md) · [Architecture](ARCHITECTURE.md) · [Security test plan](TESTING.md)

## 1. Authentication and authorization

Polaris is a public SPA. There is no server middleware guarding study routes. Guests can study without signing in. The client decides what to display. Firestore rules decide whether a cloud read or write is permitted.

1. [The Firebase client](../src/data/firestore/firebase-client.ts) checks all four public configuration values before loading Firebase Auth and Firestore Lite. Missing configuration leaves local study available.
2. [The account controller](../src/data/firestore/cloud-sync.ts) supports email accounts, Google sign-in and password reset. Leave credential handling to Firebase. Never log passwords, tokens, raw backups or account identifiers.
3. On sign-in, show the guest summary and ask before copying older work or drafts. Preserve a declined choice. When a new flag depends on a local mock, offer the pair together. Check consent and current identity before upload and after asynchronous work.
4. [Firestore rules](../firestore.rules) check `request.auth.uid` against the path owner. Event creation, draft revision and deletion have separate constraints. [The data model](DATABASE.md) lists them. A sign-in button or a hidden route provides no access control.
5. On sign-out or account change, stop the prior sync work. Test two users in separate profiles. Local history and exports may remain on a shared device. Sign-out alone does not erase browser storage.

## 2. Input validation and rendering

| Boundary | Required behavior |
| --- | --- |
| Content | Run `npm run content:check` against [the schemas](../src/data/content/schemas.ts). Preserve source and verification status. |
| Backups | [Settings](../src/features/settings/SettingsView.tsx) rejects files over 5 MiB. [Backup validation](../src/domain/backup.ts) checks the version and structure. Require summary review and confirmation before applying. |
| Remote events | Check that the decoded body ID matches the document ID. Validate supported changes, handle older records through the compatibility parser and avoid projecting invalid changes. Firestore bounds the envelope. Zod checks the nested payload in the client. |
| Drafts | [draftSchema](../src/domain/practice-draft.ts) bounds IDs, answers and order. Firestore also checks owner, revision and terminal status. A client schema alone cannot enforce cloud integrity. |
| Equations and notes | Keep prose and math processing separate. [KaTeXView](../src/ui/KaTeXView.tsx) sanitizes formatted output with DOMPurify before HTML insertion. Keep math trust disabled. Review any expansion of allowed tags, attributes or links. |

Use plain text for untrusted labels and model responses. Avoid raw HTML from imports. A malformed formula must allow the rest of the sheet to render.

## 3. Configuration and secrets

The public client reads `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID` and `VITE_FIREBASE_APP_ID`. Use [the example environment file](../.env.example) for variable names. Assume every `VITE_` value can be read from the shipped browser bundle.

- Keep private keys, service accounts, billing credentials, model provider secrets, GitHub and Vercel tokens outside the browser, repository, logs and screenshots. Never expose a secret through a build-time substitution.
- Local emulator mode requires development mode, `VITE_POLARIS_EMULATOR=true` and a project ID starting with `demo-`. Use synthetic data and loopback Auth and Firestore only. Confirm both emulators are running before testing.
- Keep `VITE_PUBLIC_GATE_2024` unset for normal public builds. It is a publication switch, never an authorization mechanism. Build production with the standard build command.
- If a secret was exposed, revoke or rotate it at the provider, remove it from distributed artifacts, review access and document the affected period. Report privately with redacted evidence.

## 4. Rate limiting, retries and idempotency

| Area | Implemented control | Limit of the control |
| --- | --- | --- |
| Event replication | One active sync loop queues further work. Uploads use transactions, at most 40 events per batch, and skip IDs already present. | A batch size limits work per transaction. It supplies no requests-per-user quota. |
| Study event rules | Owner creates only, matching ID, string body size at most 65,536 and required receipt field. | An authorized client can still submit many distinct records. |
| Draft updates | Increment the revision by one, preserve version and question order and resolve competing answers. Closed drafts cannot be edited or deleted through these rules. | Clients must handle stale revisions and connection loss without duplicating a submitted attempt. |
| Imports | Stable event IDs make repeated v2 restores safe. A v1 snapshot replaces some collections after confirmation. | Keep a backup before a v1 restore. |

Polaris has no application server enforcing per-user request rates. Review Firebase quota, abuse controls and billing settings separately before increasing exposure. A future paid or hosted AI endpoint needs server-side identity verification, request size limits, per-account and total budgets, idempotency keys and an enforced spending stop. Keep the local study tools available if external capacity is exhausted.

## 5. Deployment and content rights

[Firebase Hosting configuration](../firebase.json) declares CSP, framing and content-type headers for that host. [Vercel configuration](../vercel.json) declares a rewrite. Check the actual target's response headers before claiming a production policy. Verify the live Firestore rule version separately from a web deployment.

[The loader](../src/data/content/loader.ts) gates the GATE paper by test mode or explicit publication approval. Test-mode builds must stay local. Inspect public repository files separately from the built site. Excluding a file from `dist/` cannot make a tracked public file confidential. Obtain rights for each paper before publication. Avoid scraping and require sources for quotations. Allowlisted Firestore reads do not protect public assets.

## 6. Student privacy and release review

- Keep analytics, ads and fingerprinting off. Do not add third-party scripts, social features or new data collection without review. Students can be minors. Avoid collecting age, school, address or phone number. Review privacy notices and terms with the owner before opening new account flows.
- Store time away as a duration. Avoid recording destinations. Treat JSON backups as private files. Distinguish device reset, sign-out and account deletion. Verify any deletion flow against every store before promising erasure.
- Weekly summaries and slot plans run locally. Study AI can use a device model if supported. [The exam lock](../src/features/study-coach/exam-lock.ts) covers active timed sessions and open exam drafts. Do not send notes, mistakes or identity to an external model.
- Review changes to authentication, rules, import, rendering and hosting policies independently. Run `npm audit --audit-level=low` and `npm audit --omit=dev --audit-level=low` alongside the [release checks](TESTING.md). Record the lockfile revision and scanner results. A clean dependency audit covers known reported findings at check time.
