# Working on Polaris

Start here. Polaris is a local-first study workspace for seven engineering exam tracks. Students share learning and revision across exams while keeping practice and mastery exam-specific. Protect existing work, guest consent and the distinction between public content and private records.

## Read before editing

| Guide | Consult it for |
| --- | --- |
| [Product requirements](PRD.md) | Student goals, scope, session flow and acceptance criteria |
| [Design system](DESIGN_SYSTEM.md) | Constellation V2, theme tokens, typography, controls and breakpoints |
| [Architecture](ARCHITECTURE.md) | Browser, domain, data, identity and deployment boundaries |
| [Data model](DATABASE.md) | Document schemas, indexes, events, drafts, restore and migration |
| [Security](SECURITY.md) | Input validation, guest consent, access checks, secrets and publishing |
| [Code style](CODE_STYLE.md) | TypeScript, naming, ownership and commit conventions |
| [Testing](TESTING.md) | CI, phone and desktop checks, emulators and release evidence |

Read the relevant guide in full. Follow the user's current instructions and applicable project instructions. If a document and the implementation disagree, identify the discrepancy. Distinguish intended requirements from observed behavior. Resolve material ambiguities with the owner before making a consequential change. Record the decision in the affected guide.

## Specialized roles

These roles describe responsibilities. One contributor can perform several roles. They confer no new permissions to delegate, access accounts, publish content or deploy.

| Role | Responsibility | Handoff |
| --- | --- | --- |
| Research agent | Check official notices for the exact track, branch and cycle. Compare sources without guessing missing dates. | Source URL, date checked, scope, uncertainty and proposed change |
| Code agent | Trace the failing path through callers, types, tests and configuration. Make a focused fix and a regression test. | Changed paths, behavior, compatibility and commands run |
| Docs agent | Keep the eight guides aligned with real code and flag proposals. Validate links, commands and examples. | Reviewed paths, corrected claims and remaining open questions |
| Test agent | Reproduce with synthetic data, run applicable CI checks, test recovery and exercise real browser layouts. | Results by scenario, viewport, engine and untested path |
| Deploy agent | Confirm publication scope, repository, project, rollback revision and passing checks. Verify the remote commit and live routes after an authorized push. | Commit, CI result, deployment and rollback reference |

## Five-stage workflow

1. **Receive.** Restate the goal and acceptance check in one sentence. Identify the affected student journey and read the relevant documents, source files, callers, tests and configuration. Check the working tree for unrelated work.
2. **Plan.** For work spanning more than two files, changing architecture or involving meaningful trade-offs, present the goal, observed cause, exact files, exclusions, risks and verification commands. Wait for confirmation unless the user already authorized execution. Ask only about decisions that change the result.
3. **Execute.** Start from a reproducible case and keep edits small. Pair behavior changes with tests. Preserve current schemas and dependencies unless the approved task covers a change. After two failed fixes, stop patching, re-read the error, trace the cause and explain the revised hypothesis before editing again.
4. **Review.** Inspect the diff, verify data preservation and run the relevant [checks](TESTING.md). For UI work, test phone and desktop, light and dark, keyboard navigation and recovery paths. Record what each checked control did. Apply the project's After-mode review.
5. **Deliver.** Report changed files, command outcomes, evidence, limitations and any assumptions. Keep separate logical commits. Push and deploy only within the user's authorization. Verify the target branch, CI, production revision and rollback reference before claiming publication.

## Prompt templates

Replace bracketed text with the actual scope. Use synthetic examples.

**Research**

> Verify [exam and cycle] against the official notice. Report the URL, checked date, whether the schedule is tentative and which fields remain unknown. Preserve personal dates.

**Code**

> Reproduce [observed behavior] on [route] with [fixture]. Trace it to the source. Propose the smallest fix and a regression test for [expected result]. Preserve [data contract].

**Documentation**

> Compare [guide] with [source paths]. Correct stale statements, distinguish planned features and verify all links, examples and commands. Keep runtime files unchanged.

**Testing**

> Exercise [journey] at [phone and desktop widths] in [engines]. Record actual study minutes and attempts before and after reload. Report console errors, accessibility observations and untested paths.

**Deployment**

> For the approved release [commit], verify the checks, target [repository and branch], preserve [rollback revision] and verify the live Vercel domain. Report the deployed SHA and CI link. Stop if the remote changed unexpectedly.

## Guardrails

- Keep workbooks, personal notes, credentials, service accounts and student exports out of public commits and screenshots. Never hardcode an owner's identity. Treat old builds as reference material. Retain source provenance when importing data.
- Never invent questions, keys, dates, testimonials, achievements, quotes or progress. Keep unannounced dates blank. Check exam patterns, dates, syllabi and marking against the issuing authority for that cycle. Flag conflicting workbook totals and show row-derived values.
- Only the owner can mark an answer verified. Keep verified stems, options and answers locked. Imports may use `source-key`, `needs-review` or `none`. Score only verified built-in answers. Label draft missions and verify rights before publishing content.
- Keep study history recoverable, preserve event IDs, respect guest consent and never silently move a confirmed booking. Use emulator projects and synthetic profiles for sync tests.
- Reuse the approved brand assets. Obtain direction before creating new marks or icon sets. Keep controls functional, keyboard accessible and plainly labeled. Avoid marketing copy, emoji and em dashes in product text.
- Inject time and randomness in domain logic. Edit source directly. Avoid patch scripts that rewrite TypeScript or CSS. Keep analytics, trackers and new third-party scripts out unless explicitly reviewed and authorized.
- Keep the existing recovery path available until the new release is verified. A passing build alone cannot verify a production deployment. Report failed checks and skipped coverage accurately.
