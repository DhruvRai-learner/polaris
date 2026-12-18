---
trigger: "When building modals, KaTeX math, global keyboard shortcuts, URL deep-links, disclosures, or theme/layout styles"
description: "UI resilience, search ergonomics, deep-link sync, reduced motion, and dark-mode contrast rules"
---

# UI Resilience & Search Rules

1. **Synchronous KaTeX Rendering (No FOIT)**:
   - Import `katex/dist/katex-swap.min.css` (with `font-display: swap`) in `src/main.tsx` instead of `katex.min.css` (`font-display: block`), paired with prebundled `.woff2` fonts (`scripts/bundle-katex-fonts.ts`).
   - Render math synchronously via `katex.renderToString(...)` in `KaTeXView` so formulas appear immediately on mount with zero blank whitespace flash.

2. **Opaque Portal Dialogs & Vector Icons**:
   - Render `<Dialog>` into `document.body` via `createPortal` without backdrop or panel `opacity: 0 -> 1` fade animations that let underlying page text bleed through.
   - Use solid `--surface` panel backgrounds over `rgba(0, 0, 0, 0.65)` backdrops (`src/ui/Dialog.css`) and mark primary search inputs with `data-dialog-autofocus`.
   - Use inline SVG components (`<CloseIcon />`, calculator `<RadicalIcon />` and Backspace SVG) instead of fallback-prone Unicode glyphs (`✕`, `⌫`, `ⁿ√`).

3. **Global `keydown` Modal & Editable Isolation**:
   - Global `window` shortcuts (`CommandSearch` `⌘K`/`Ctrl+K`, `PracticeView` CBT keys `[1-4]`, `Enter`, `C`, `M`, `N`, `P`) must ignore events when `e.defaultPrevented`, `e.isComposing`, or modifier conflicts occur.
   - Guard against open overlays (`dialog[open]`, `[aria-modal="true"]`, `.polaris-quick-switch-popover`) and editable targets (`input, textarea, select, [contenteditable]:not([contenteditable="false"])`) via `target?.closest(...)`.

4. **URL-Driven Deep-Link Re-Sync Without Remounts**:
   - Router sync helpers (`InternalNavigator` in `PracticeView`, `TrackerRouterSync` in `TrackerView`) must depend on `[location.key, location.search]` and deduplicate by `${location.key}|${location.search}` so repeat `CommandSearch` jumps to the current URL re-sync after in-page tab switches while avoiding re-render resets.
   - Never pass a navigation key as React `key` on stateful panels (`<BlunderBookPanel>`): pass `focusRequestKey` and include it in `useEffect([highlightedId, focusRequestKey])` so repeat deep-links re-expand and focus the target card without collapsing sibling open cards.

5. **Inline `grid-template-rows` Disclosures & Reduced-Motion Override**:
   - Use `StudyDisclosure` (`grid-template-rows: 0fr -> 1fr`, `200ms ease`, `inert={!expanded}`, `aria-hidden={!expanded}`, and `Escape` collapsing while restoring trigger focus) for in-place expansion without modal popups.
   - Because `src/styles/base.css` sets `transition-duration: 0.01ms !important` under `@media (prefers-reduced-motion: reduce)`, components that require instant disablement (`StudyDisclosure.css`) must declare `transition: none !important;`.

6. **Dual Scroll Reset on Route Change**:
   - `Shell.tsx` resets scroll in `useLayoutEffect([location.pathname])` across both document scrollers (`document.documentElement.scrollTop = 0`, `document.body.scrollTop = 0`) and the `<main>` viewport ref (`viewportRef.current.scrollTop = 0`).

7. **Guest-Mode Copy & Zero Exposed Slugs or Env Vars**:
   - Display `Saved locally` (never `Offline (will sync)`) when cloud sync is unconfigured or in guest mode (`Shell.tsx`, `storage-adapter.ts`).
   - Map internal topic slugs to human-readable syllabus names before rendering in UI (`MissionsView`, `SkillsView`, `WikilinkText`), omit placeholder draft badges/copy, and never expose `VITE_*` variable names in user-facing settings text.

8. **Matte Dark Layering, WCAG AA Badges & Responsive Chrome**:
   - `Polaris Dark` (`[data-theme="dark"]`) uses matte `#111214` (`--paper`) -> `#181a1f` (`--surface`) layering with `1px` `--line` hairlines and zero neon glows or purple gradients.
   - Semantic status chips (`High Priority`, `Weak Topic`, `Mastered`) must maintain `>= 4.5:1` contrast across all 8 themes (`npm run check:contrast`).
   - Keep `.study-metrics` responsive without mid-word wrapping on tablet/mobile widths (2-column grid at `<= 900px` and fluid `clamp()` sizing on `dd`), and allow `.polaris-quick-switch-meta` to wrap (`white-space: normal; overflow-wrap: anywhere;`) so sidebar/drawer appearance labels never truncate with ellipses.
