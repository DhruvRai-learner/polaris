# Polaris code style

Use this guide for new code and changes to existing files. Follow the neighboring code where a rule leaves a choice. Keep unrelated formatting out of the diff.

## Strict TypeScript

[tsconfig.json](../tsconfig.json) enables strict checking, `noImplicitAny`, `strictNullChecks`, `noUncheckedIndexedAccess` and unused local and parameter checks. Use explicit domain types at boundaries. Do not introduce `any`, non-null assertions without a proven invariant or casts that bypass validation. Narrow `unknown` and handle absent map entries.

```ts
import { TrackStudyEventSchema } from '@/data/content/schemas'

export function readEvent(input: unknown) {
  const parsed = TrackStudyEventSchema.safeParse(input)
  if (!parsed.success) return null
  return parsed.data
}
```

Callers decide whether to display a recoverable error or use the legacy compatibility parser. Never discard an entire workspace because one record failed to parse. Use explicit record keys with Zod 4, such as `z.record(z.string(), z.number())`.

Both `npm run typecheck` and `npm run lint` currently run `tsc --noEmit`. A separate [E2E TypeScript configuration](../tsconfig.e2e.json) includes the workflow tests excluded by the main configuration. There is no repository `format` script. Check whitespace with `git diff --check`.

## Naming and file structure

| Item | Rule | Example |
| --- | --- | --- |
| Domain module | Lowercase, hyphen-separated | `study-planner.ts` |
| Component and associated styles | PascalCase | `PracticeView.tsx` and `PracticeView.css` |
| Type or interface | PascalCase and domain terminology | `TrackStudyEvent` |
| Function or variable | camelCase with a specific action or noun | `deriveTrackWorkspaceState` |
| Boolean | Predicate | `isRetry` or `hasDeadlinePassed` |
| Stable constant | Uppercase with underscores | `EXAM_TRACK_IDS` |
| Tests | Match the feature name and suite | `public-session-rehearsal.e2e.test.tsx` |

Use ES modules and the `@/` alias for imports rooted at `src/`. Group code by responsibility. Extract shared UI after a second feature needs it. Keep feature-specific behavior near its feature.

## Client and server boundaries

- **Domain** takes data, time, configuration and randomness as inputs. Keep scoring, selection, mastery, calendar arithmetic and habit evaluation deterministic. Test the decision before wiring the UI.
- **Data** owns storage keys, schemas, imports, Firebase calls and reconciliation. Use stable IDs and immutable updates. Preserve historical event IDs and question versions. Correct mistakes through explicit follow-up events where supported.
- **React** reads state through feature hooks or adapter subscriptions. Use function components, stable keys and effects with cleanup. Recompute a timer from stored timestamps after sleep or reload. Keep route error boundaries in place.
- **Privileged work** belongs outside the public client. Firestore rules enforce cloud permissions. A future API would need its own authorization, input validation and secret storage. Review [security](SECURITY.md) before changing a boundary.

## Data and UI review

1. Validate external input before storing it. Keep `undefined` distinct from zero for results, and preserve `null` for a legacy attempt awaiting an exam assignment. Preserve local calendar dates separately from UTC timestamps.
2. Leave verified question text, options and keys locked. Keep draft labels, attribution and score eligibility intact. Read counts, names, dates and progress from data. Never hardcode private study information.
3. Cover loading, empty, error and ready states. Use a typed result for expected failure. Explain the recovery action without leaking raw errors, database paths or identifiers. Keep debug logs out of commits.
4. Follow [the design system](DESIGN_SYSTEM.md). Reuse tokens and component CSS. Reserve runtime styles for calculated values. Avoid `!important` and scripted rewriting of TypeScript or CSS files.
5. Use links for navigation, buttons for actions and visible labels for fields. Preserve focus outlines, Escape handling, image alternatives, reduced motion and zoom. Give icon-only controls an accessible name.
6. Write comments for decisions that would surprise a maintainer. Use brief action labels. Avoid emoji, em dashes and marketing claims in interface copy.

## Atomic commits

- Review `git status --short`, inspect the diff and stage explicit paths. Keep a package update, its lockfile and required compatibility work together. Separate unrelated documentation, content verification and UI work.
- Use an imperative subject under 72 characters and explain the reason in the body when needed. A question change records the prior status, new status and verifier.
- Check `git diff --cached --check` and `git diff --cached --stat`. Run the [relevant verification commands](TESTING.md) before pushing. Keep local secrets, private exports, generated builds and unrelated user work out of commits.
- Never force-push a shared branch as part of routine delivery. If the remote advanced, inspect the changes and verify the integrated result.
