# Polaris: Code style

Status: draft for owner approval. Applies to humans and AI assistants.

## 1. Language and tooling

- TypeScript with `strict: true`, `noUncheckedIndexedAccess: true`. No `any`. Use `unknown` and narrow it.
- ESLint (typescript-eslint, react-hooks, jsx-a11y) and Prettier. Formatting is never discussed in review: run `npm run format`.
- ES modules only. Absolute imports from `src/` through the configured alias.
- Node and package-manager versions are pinned in `package.json` `engines` and `.nvmrc`.

## 2. Structure

- One feature per folder in `src/features/<name>` with an `index.ts` that exposes only what other features may use.
- `src/domain` holds pure functions and types. No React, no Firebase, no clock reads, no randomness without an injected source.
- `src/data` holds adapters. It is the only place that reads content files or Firestore.
- Files stay under about 300 lines. Split by responsibility, not by line count alone.
- Shared UI belongs in `src/ui` only after a second feature needs it.

## 3. Naming

- Files: `kebab-case.ts`, components `PascalCase.tsx`.
- Types and components `PascalCase`; functions and variables `camelCase`; constants `SCREAMING_SNAKE_CASE` only for true constants.
- Booleans read as questions: `isDraft`, `hasDeadlinePassed`.
- Domain names follow DATABASE.md exactly (`Run`, `outcome`, `parMinutes`). Do not invent synonyms.
- IDs are strings. Never build an id by concatenating user text.

## 4. Pure functions first

Scoring, skill levels, par time, days remaining, topic picking and timer state are pure functions with example-based tests. They take `now`, `random` and config as arguments.

```ts
export function daysRemaining(todayLocal: string, targetDate: string): number
export function pickTopic(pool: Topic[], random: () => number): Topic | null
export function computeSkills(events: SkillEvent[], config: SkillConfig, now: Date): SkillLevels
```

## 5. Data handling

- Parse at the edge: content files and Firestore documents go through Zod before the rest of the app sees them.
- Do not mutate props, store state or loaded content. Return new objects.
- Never display a value that was not read from data or computed from it. No hardcoded counts, names, dates or scores in UI code. The owner's name is never in source.
- Never write to a question's answer fields from app code. Only import scripts and `scripts/verify-questions` change them.

## 6. React

- Function components and hooks. No class components.
- Server data through feature hooks (`useMissions`, `usePaper`). Components do not call Firestore.
- Keep effects small and cleaned up. Timers read the clock from timestamps, never from an interval counter.
- Lists use stable keys from ids, not array indexes.
- Every data-backed component handles loading, empty, error and ready states.

## 7. CSS

- Plain CSS files next to components, using only tokens from `styles/tokens.css`. No hex values, no raw pixel spacing outside the token scale in component files.
- No `!important`. No inline style except for values computed at runtime (a progress width).
- Never remove an outline without replacing it with the focus ring token.
- No source or style patching by scripts (string replacement over `.css` or `.ts` to add a feature). Write the feature in the source.

## 8. Accessibility rules in code

- `button` for actions, `a href` for navigation. No clickable `div`.
- Icon-only controls (if any exist) need an accessible name.
- Every `img` has `alt`; every field has a visible `label`.
- Motion respects `prefers-reduced-motion`.
- Do not set `maximum-scale` or `user-scalable=no`.

## 9. Comments and copy

- Comments say why, not what. No banner comments, no restating the next line, no "TODO" without a name and reason, no commented-out code.
- UI copy: no emoji, no em dash, no marketing buzzwords. Strings live in one place per feature so they can be reviewed together.

## 10. Errors and logging

- Domain functions return typed results for expected failures. They throw only for programmer errors.
- User-visible errors say what failed and what to do next.
- `console.log` is not committed. Unexpected errors go to an error boundary that shows a recoverable screen.

## 11. Git

- Small commits, imperative subject under 72 characters, body explains why.
- One logical change per pull request. Content changes (questions, keys, missions) are separate from code changes.
- A pull request touching `content/questions` lists which answer statuses changed and who verified them.
- Never commit `.env` files, build output, or the old reference packages.
