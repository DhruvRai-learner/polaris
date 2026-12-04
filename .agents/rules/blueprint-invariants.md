---
trigger: "When implementing caching, timers, CBT practice controls, or error analysis"
description: "Architectural invariants for offline cache isolation, SVG timers, and CBT interaction ergonomics"
---

# Blueprint Invariants & Resilience Rules

1. **11-Key Account Logout Isolation**:
   - All user-specific local storage must be identified by 11 standardized keys:
     1. `polaris.targets.v1`
     2. `polaris.topicProgress.v1`
     3. `polaris.mocks.v1`
     4. `polaris.runs.v1`
     5. `polaris.attempts.v1`
     6. `polaris.events.v1`
     7. `polaris.mistakes.v1`
     8. `polaris.studyPlan.v1`
     9. `polaris.lastExportedAt.v1`
     10. `polaris.activeRun.v1`
     11. `polaris.profile.v1`
   - `clearUserLocalCaches()` must purge these 11 keys and any legacy storage blocks on signout/account deletion.
   - Device theme (`polaris.theme.v1`, storing any of the 9 `UserTheme` IDs: `'system' | 'light' | 'dark' | 'swiss-tear-sheet' | 'vintage-engineering' | 'carbon-obsidian' | 'editorial-ivory' | 'bipolar-monochrome' | 'fountain-pen'`) and optional layout preference (`polaris.layout.v1`) must NEVER be erased during cache wipes.

2. **Zero-Dependency SVG Timers**:
   - Timer countdown rings must be built with inline SVG `<circle>` elements and `stroke-dashoffset`.
   - Never import external animation libraries for timer countdown rings; use CSS transition tokens (`transition: stroke-dashoffset 0.5s ease`). UI drawers, modals, tabs, and disclosures may use `motion/react` `LazyMotion` with `MotionConfig reducedMotion="user"`.
   - Timers must calculate progress strictly from immutable `startedAt` and `deadlineAt` timestamps, surviving reloads and browser backgrounding.

3. **CBT Keystroke Isolation**:
   - Page-level keyboard listeners for CBT shortcuts (`1-4`, `Enter`, `M`, `C`, `N`, `P`) must check `isModalOpen` and `target.tagName !== 'INPUT' && target.tagName !== 'TEXTAREA'` before executing actions.
   - Modal dialogs must trap focus with Tab/Shift+Tab and handle Escape cleanly.

4. **Mistake Categorization**:
   - Every missed question in practice attempts or the mistake queue should support 1-click tagging into:
     - `conceptual_gap` (requires revision of theory)
     - `calculation_slip` (requires calculator/arithmetic practice)
     - `misread_trap` (requires question-reading discipline)

5. **Vite Macros, Router Guards & Cloud Cache Isolation**:
   - Never wrap `import.meta.glob(...)` inside a `typeof` runtime check (Vite replaces `import.meta.glob` at compile time and evaluates `typeof import.meta.glob` as `'undefined'`), and keep browser glob loaders in `loader.ts` isolated from shared static JSON helpers (e.g. `exam-tracks-catalog.ts`) imported by Node CLI scripts or `storage-adapter.ts`.
   - Any view or subpanel rendered inside standalone unit tests without a Router (`TrackerView`, `MultiTrackChecklistPanel`) must guard `<Link>` behind `useInRouterContext()`, falling back to `<a href>` outside a Router; global `window` keyboard listeners must guard `target instanceof Element && target.closest(...)`.
   - Keep `.sr-only` defined globally in `src/styles/base.css`, use only CSS variables defined in `src/styles/tokens.css`, and ensure `clearUserLocalCaches()` clears `polaris.consent.account.*`, `polaris.accountKnownIds.*`, and `polaris.accountDeclinedIds.*` keys while preserving `polaris.theme.v1` and `polaris.layout.v1`.
