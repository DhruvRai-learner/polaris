# Polaris data model

Use this guide when changing storage, sync or restore. [TypeScript contracts](../src/domain/types.ts), [Zod schemas](../src/data/content/schemas.ts) and [Firestore rules](../firestore.rules) define the exact fields and access checks. The diagrams and tables describe the browser workspace and Firestore documents. There is no SQL server or migration runner.

## Relationships

```mermaid
erDiagram
    EXAM }o--o{ TOPIC : covers
    WORKSPACE ||--o{ STUDY_EVENT : records
    TOPIC o|--o{ STUDY_EVENT : concerns
    EXAM o|--o{ STUDY_EVENT : scopes
    STUDY_EVENT ||--o| PRACTICE : projects
    PRACTICE o|--o{ FLAG : motivates
    FLAG o|--o{ PRACTICE : retries
    EXAM ||--o{ MASTERY : scopes
    TOPIC ||--o{ MASTERY : identifies
    ACCOUNT ||--o{ CLOUD_EVENT : owns
    STUDY_EVENT ||--o{ CLOUD_EVENT : copies
    ACCOUNT ||--o{ PRACTICE_DRAFT : owns
    STUDY_EVENT {
        string id PK
        string at
        object change
    }
    CLOUD_EVENT {
        string id PK
        string body
        timestamp receivedAt
    }
    PRACTICE_DRAFT {
        string id PK
        int revision
        string status
    }
```

These are logical relationships. A guest has a workspace without an account. A practice record is projected from a change in that workspace. A flag can also reference a mock or a question. Cloud copies live under a user ID. Derived mastery and progress summaries can be rebuilt from the catalog and event history.

## Content and identity

[The catalog](../content/exam-tracks.json) connects seven tracks with shared topics. Keep track IDs stable across imports and releases.

| Track ID | Checklist |
| --- | --- |
| `gate-ec` | GATE Electronics and Communication. Older content uses `gate-ece`. |
| `rrb-je` | RRB JE Electronics and Allied |
| `upsc-ese` | UPSC ESE Electronics and Telecommunication |
| `ssc-telecom` | SSC JE Telecom |
| `isro-sc` | ISRO ICRB |
| `drdo-b` | DRDO RAC |
| `barc` | BARC OCES/DGFS |

Use [exam track helpers](../src/domain/exam-tracks.ts) for the GATE crosswalk and legacy ID conversion. Preserve the source identifiers when a student hides a topic or adds one. Personal dates override catalog defaults. Preserve an absent date and an unassigned legacy exam.

| Repository content | Contract to preserve |
| --- | --- |
| `content/exams/` and `content/syllabus/` | Exam rules, subjects, topic membership and source references. Compute totals from rows and flag discrepancies. |
| `content/missions/` | Topic scope, steps, time and review status. New material stays draft until reviewed. |
| `content/questions/` | Paper version, stable question ID, options, answer status and scoring metadata. Only verified keys can score. Check publication rights separately. |
| `content/config/skills.json` and `content/motivation.json` | Activity weights, thresholds, windows and attributed content. |
| `content/revision-sheets/` and `content/worked-notes.json` | Sheets, worked calculations and topic links. Preserve IDs when correcting prose. |

For workbook migration, review [the importer](../scripts/import-workbook.ts) and its output before staging. Retain row provenance. Keep personal progress and original workbooks outside public assets. Verify supplied keys through [the verification script](../scripts/verify-questions.ts) with owner review.

## Browser records

| Key | Contents and lifetime |
| --- | --- |
| `polaris_user_data_v1` | Primary workspace written by [the storage adapter](../src/data/storage/storage-adapter.ts). Includes profile, targets, topic progress, runs, mocks, attempts, skill events and track history. |
| `polaris.pre-redesign.v1` | Original snapshot saved on the eligible legacy upgrade path before onboarding review. |
| `polaris.adaptive.v1` | Recovery fields for the matching profile, including onboarding and selected mastery, primary, revision and practice events. |
| `polaris.drafts.guest` and `polaris.drafts.user.<encoded uid>` | Draft copies with `draft`, `base` and `dirty`. Demo drafts stay in memory. |
| `polaris.consent.account.*`, `polaris.accountKnownIds.*`, `polaris.accountDeclinedIds.*` | Per-account ID sets used to decide what to offer, skip or sync. |
| `polaris.targets.v1`, `polaris.runs.v1` and related keys | Compatibility copies. Consult [the cache lists](../src/data/firestore/local-cache.ts) before changing cleanup or recovery. |

Device storage is origin-specific. Back up before clearing it or moving domains. A failed read must preserve the original data. Do not initialize an empty workspace over unreadable data.

## Event schemas and projections

Each `TrackStudyEvent` has a stable string `id`, an instant `at` and a discriminated `change`. A calendar `date` in a change can differ from the instant the student entered it. Distinguish a v1 skill event from a track event.

| Change group | Key fields and invariant |
| --- | --- |
| `select`, `primary`, `topic`, `hide` | Exam selection, primary exam and custom topic visibility. Preserve prior work when selection changes. |
| `study`, `revision`, `revisionUndo` | Shared topic state and actual revision dates. Undo can point to a specific event. |
| `practice`, `assign` | Exam, stage, label, date, type, count and optional topic, correct, scored, score, max, source or by-topic breakdown. A missing correct count means unscored. Assign a legacy record by ID. |
| `flag`, `flagReview` | Reference the source and question. A retry adds a new practice event linked by `retryOfFlagId`. |
| `mastery` | Exam and topic pair with a student decision. Recompute evidence separately. |
| `milestone`, `availability`, `booking`, `bookingAction`, `studySession` | Dates, planned minutes and actual minutes. Link the session to the booking when present. |
| Habit changes | Stable habit ID, effective dates for schedules and targets, dated check-ins and archive history. |

[Mastery](../src/domain/mastery.ts) includes complete recent eligible sets until the exam and topic reach at least 40 scored questions. It uses the actual total in those sets. Keep study dates, attempts and retry history intact when recomputing.

## Cloud documents, indexes and access

Firestore Security Rules provide document-level access control, the equivalent of row-level security for this application. All user paths below are relative to `users/{uid}/`. Ownership requires authenticated UID equality. Read [the deployed-policy checklist](SECURITY.md) before changing access.

| Document | Fields and permissions |
| --- | --- |
| `studyEvents/{eventId}` | Owner can read and create. `id` matches the document ID. `body` is a JSON string with rule size at most 65,536. The client supplies `receivedAt` via a server timestamp. Updates are denied. |
| `practiceDrafts/{draftId}` | Owner reads and writes subject to revision rules. The [draft schema](../src/domain/practice-draft.ts) includes `gate-ec`, mode, scope, version, order, answers, marks, timing, conflicts, status and revision. Up to 500 ordered IDs. No deletes. |
| `events/{eventId}` | Legacy owner read/create permission. Updates are denied. Both event collections permit owner deletion only when `profile/main.deletionRequested` is true. |
| `profile`, `targets`, `topicProgress`, `mocks`, `runs`, `attempts`, `bookmarks` | The rules allow owner reads and writes to documents in these legacy collections. A rule alone does not cause the client to upload that data. |

Outside the user tree, `papers/{id}` and `questions/{id}` require an authenticated identity with an `allowlist/{uid}` entry for reads. Clients cannot write either collection.

[The index file](../firestore.indexes.json) declares zero composite indexes and zero field overrides. Study event reads order by `receivedAt` and resume after the cursor. Upload transactions skip existing IDs. Preserve this idempotency and test simultaneous timestamps before introducing paginated reads.

Draft creation starts at revision 1 in Firestore. Only an open record can advance by one revision, keeping order and content version fixed. Merge independent answers, request a decision on competing answers and clear answers and conflicts on submission or discard. Preserve the terminal document so an older copy cannot reopen the set.

## Backup and migration procedure

1. Export a recovery copy from Settings. The v1 snapshot and v2 event stream serve different purposes. Practice drafts live separately from both.
2. Check file size against the 5 MiB import limit, parse with [validateBackupJson](../src/domain/backup.ts) and show the review summary. Invalid input and cancellation must leave storage untouched.
3. On confirmed v1 import, restore snapshot fields including topic progress, targets, mocks and attempts. Preserve existing skill events by merging. When track history is absent, `convertV1ToTrackEvents` derives compatible events.
4. For v2, merge `{ schemaVersion: 2, events: TrackStudyEvent[] }` by ID. Preserve unrelated records. Leave legacy exam assignments open until explicitly resolved.
5. Reload, export and compare IDs, dates, counts and scores. Apply the same v2 file twice and verify the second import adds zero duplicates. Verify rollback against a copy, retaining the original and recovery keys.

Any future schema revision needs a version discriminator, a repeatable converter, old and new fixtures, invalid-input tests and a documented rollback. A dependency upgrade alone must preserve the storage contract.
