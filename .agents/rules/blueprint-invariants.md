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
   - Device theme (`polaris.theme.v1`) must NEVER be erased during cache wipes.

2. **Zero-Dependency SVG Timers**:
   - Timer countdown rings must be built with inline SVG `<circle>` elements and `stroke-dashoffset`.
   - Never import external animation libraries. Use CSS transition tokens (`transition: stroke-dashoffset 1s linear`).
   - Timers must calculate progress strictly from immutable `startedAt` and `deadlineAt` timestamps, surviving reloads and browser backgrounding.

3. **CBT Keystroke Isolation**:
   - Page-level keyboard listeners for CBT shortcuts (`1-4`, `Enter`, `M`, `C`, `N`, `P`) must check `isModalOpen` and `target.tagName !== 'INPUT' && target.tagName !== 'TEXTAREA'` before executing actions.
   - Modal dialogs must trap focus with Tab/Shift+Tab and handle Escape cleanly.

4. **Mistake Categorization**:
   - Every missed question in practice attempts or the mistake queue should support 1-click tagging into:
     - `conceptual_gap` (requires revision of theory)
     - `calculation_slip` (requires calculator/arithmetic practice)
     - `misread_trap` (requires question-reading discipline)
