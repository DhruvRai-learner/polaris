# Polaris: Security and privacy

Status: draft for owner approval. Depends on DATABASE.md.

## 1. What needs protecting

| Asset | Why it matters |
|---|---|
| A student's progress, attempts, notes | Personal study record. Another person must never read or change it. |
| Account credentials | Handled by Firebase Auth. Polaris never sees or stores passwords. |
| Verified answer keys | The scoring promise depends on them not changing silently. |
| Question papers | Third-party material. Publishing without rights is a legal risk, see section 6. |

## 2. Accounts

- Email and password, and Google sign-in, through Firebase Auth only.
- Password rules and reset email come from Firebase. Do not build a custom password flow.
- Sessions are managed by the Firebase SDK. No tokens in `localStorage` that the app writes itself.
- Account deletion is available in Settings and removes all user documents first, then the auth record.

## 3. Firestore rules

Principles:
- Deny by default.
- A signed-in user can read and write only documents under `users/{their uid}`.
- No user collection is world-readable. Syllabus and mission files are public static files. Question papers are not: they live in the `papers` and `questions` collections, readable only by signed-in accounts listed in an allowlist document, and not writable by any client. The owner's `publish-papers` script writes them with admin credentials that stay outside the repo and outside the browser bundle.
- Writes are validated in rules for type and size on every user collection: required fields, string length caps, number ranges (for example `limitMinutes` between 1 and 1440), allowed enum values, and no unknown top-level fields on `profile`.
- `events` documents are create-only: no update, and delete only while `users/{uid}/profile/main.deletionRequested` is true (set by the account-deletion flow), so skill history cannot be rewritten by editing a request but deletion needs no server.

Sketch:

```
match /users/{uid}/{document=**} {
  allow read, write: if request.auth != null && request.auth.uid == uid;
}
match /papers/{id}    { allow read: if isAllowlisted(); allow write: if false; }
match /questions/{id} { allow read: if isAllowlisted(); allow write: if false; }
```
The real file adds per-collection validation, the `isAllowlisted()` helper and the create-only rule above. Rules are tested with the emulator (see TESTING.md). No deploy without those tests passing.

## 4. Secrets and configuration

- The Firebase web config (API key, project id, app id) is not a secret by design, but it identifies the project. Restrict the API key to Polaris domains in the cloud console, and rely on rules for access control.
- Use a **new** Firebase project for Polaris. The old build committed the configuration of its own project into a script file in the shipped package. Do not reuse that project, and do not copy that file.
- Keep configuration in `.env` files read by Vite (`VITE_` prefix only for public values). `.env*` is in `.gitignore`. A `.env.example` lists names with empty values.
- No service-account keys, admin tokens or private keys anywhere in the repo, in content files, or in the browser bundle.

## 5. Web hardening

- Content Security Policy set in `firebase.json` headers. Base: `default-src 'self'`, no inline scripts, no third-party fonts or analytics. Exceptions, each commented in the config and verified against the current SDK documentation when wired:
  - `style-src-attr 'unsafe-inline'`, because KaTeX output carries inline style attributes (styles from files stay `'self'` only).
  - `script-src` and `frame-src` entries for the Google-hosted script and the project's auth domain that the Firebase sign-in popup and redirect flows load.
  - `connect-src` for the Firebase and Google API endpoints the SDK calls.
  These exceptions are the planner's call. A change to the CSP needs a second reading.
- Render question and mission text through one sanitising markdown and KaTeX pipeline. `dangerouslySetInnerHTML` is forbidden outside that component, and the component's output is sanitised with DOMPurify.
- Imported JSON (backup files) is parsed, validated against Zod schemas and size-limited before use. Failure leaves current data unchanged.
- External links open with `rel="noopener noreferrer"`.
- Dependencies: lockfile committed, `npm audit` in CI, no install scripts from unvetted packages, new dependencies noted in the pull request.
- Firebase App Check is a later addition, before opening sign-ups to other students.

## 6. Content rights

- Previous-year papers belong to the exam bodies or the publishers who compiled them. The owner supplies papers and keys and confirms the right to show them.
- Until the owner confirms rights for a paper, sign-ups stay closed, the paper is served only to allowlisted accounts (the owner), never as a public file, and the paper's `source` record says who supplied it. Closing sign-ups alone is not enough, because static files are readable by anyone with the URL.
- Polaris does not scrape other websites or copy their questions. Reference sites (for example topic lists) are used for structure only.
- Third-party quotes need an author and a source link. No unsourced quotes.

## 7. Privacy

- Collected: email, display name, and the study data listed in DATABASE.md. Nothing else.
- Analytics, advertising scripts, and fingerprinting are off. The old build loaded Firebase Analytics; Polaris does not, until the owner decides to and a consent screen exists.
- Page-visibility time (`awayMs`) is stored as a number only. Polaris never records which tab or site the student visited.
- Export and delete are always reachable from Settings.
- A privacy page and terms page exist before sign-ups open to anyone besides the owner. Their text is written by the owner or a lawyer, not generated here, and the footer links only to pages that exist.
- Students may be minors. Do not collect age, phone, address or school. Do not add social features without a review of this file.

## 8. Abuse and reliability

- Client-side rate limits are not security. Large writes are bounded by rules (document size, array length).
- Leaderboards and any shared data are out of scope until a separate threat review covers cheating, profanity and data exposure.
- Error messages shown to students never include stack traces, user ids or database paths.

## 9. Reporting and review

- Security-relevant changes (rules, auth, CSP, import code) need a second reading before merge.
- Run the antislop Delivery Gate and the checks in TESTING.md before every release.

## 10. Optional Multi-Track Cloud Sync & Guest-Consent Isolation

- Cloud sync (`firebase-client.ts` & `cloud-sync.ts`) stays inert (`hasFirebaseConfig() === false`) unless `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, and `VITE_FIREBASE_APP_ID` are provided. `.env.example` documents empty keys; `.env` and `*.local` stay gitignored.
- Firestore rules enforce `match /users/{uid}/studyEvents/{eventId}` owner-only reads and append-only creation (`allow create` validating `request.resource.data.id == eventId` and `body` size <= 64 KB; `allow update: if false`).
- Signed-in sessions never auto-upload pre-existing signed-out guest events without explicit user choice (`Add to account` vs `Leave on device`); when a guest later flags a question on a previously declined mock, sign-in groups `[parentMock, flag]` as one scoped pair (`Add pair to account` vs `Leave pair on device`) without uploading orphaned flags or pulling unrelated declined guest items.
- `clearUserLocalCaches()` clears all user study keys as well as `polaris.consent.account.*`, `polaris.accountKnownIds.*`, and `polaris.accountDeclinedIds.*` keys while preserving device theme (`polaris.theme.v1`) and layout (`polaris.layout.v1`).
- `npm run check:public` (`scripts/check-public-bundle.ts`) scans built `dist/` artifacts before release for personal email addresses, local paths, `polaris-archive/`, private keys/service accounts, private workbook dumps, and embedded Firebase config when `.env` vars are absent.
