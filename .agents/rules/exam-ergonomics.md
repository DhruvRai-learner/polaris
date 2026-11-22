---
trigger: "When developing CBT exam interfaces, practice players, or mathematical input tools"
description: "Ergonomics, precision, and keystroke isolation rules for CBT practice and scientific calculation"
---

# Exam Ergonomics & Calculation Rules

1. **Scientific Magnitudes & Numeric Formatting**:
   - Never use `toFixed(N)` where $N$ can truncate valid engineering quantities ($< 10^{-10}$) to zero.
   - Use `Number(val.toPrecision(12))` and parse IEEE-754 precision artifacts while preserving sub-nano scientific float notation (`1e-12`, `1.6e-19`).
   - Calculator tokenizers must support implicit multiplication (e.g., `5pi`, `2(3)`), auto-parenthesis closure, and postfix operators (e.g. `!`).

2. **Modal Keystroke Isolation**:
   - Any active modal dialog (such as the GATE Scientific Calculator) must prevent keyboard events from propagating to underlying page shortcuts (such as option selectors or navigation hotkeys).
   - Modal key-event handlers must be guarded with `if (isModalOpen) return;` on the page listener.

3. **Touch Targets & Polaris Tokens**:
   - Keypads, option rows, and stepper buttons must adhere to the 44px minimum touch target requirement (`minHeight: '44px'`, `minWidth: '44px'`).
   - Do not use glass, gradients, or ambient glows. Use token variables (`--surface`, `--sage`, `--green`, `--ink`, `--line`).

4. **Zero-Cost Tutoring via Prompt Export**:
   - Prefer exportable prompts over embedded chat APIs for student assistance.
   - Format prompts with question stem, options, marking scheme, and structured pedagogical prompts.
   - Use a resilient dual-strategy copy chain: try `navigator.clipboard.writeText()` first, and on any rejection fall back to a hidden textarea with `document.execCommand('copy')`.
