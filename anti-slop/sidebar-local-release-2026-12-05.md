# Local study sidebar release check

The bottom-right star opens the study guide for guests and signed-in students. Weekly summaries and booking suggestions use device records. Hosted AI is a separate release. It depends on a provider and model suitable for the site's mixed-age audience and a verified free account with a hard spending stop.

## Packaged browser checks

Chrome passed the following sequence in Light and Dark at 320 × 568, 390 × 844, 768 × 1024 and 1280 × 800 CSS pixels. Each run used a fresh browser profile and the extracted release package.

| Action | Observed result |
| --- | --- |
| Disconnect after Today opens, then open the star | The opaque panel fits inside the viewport and shows the weekly habit strip. |
| Select Plan a study slot and enter 40 minutes | The local planner displays a study, practice and recall breakdown. |
| Double-click Add plan to Today | Today stays open. The saved booking offers Start Focus. |
| Press Escape, reconnect and reload | Focus returns to the star on Escape. Reopening the plan after reload restores 40 minutes. |
| Start Focus | The timer route opens and the dock closes. |
| Open the dock from Practice and press 2 inside it | The practice answer selection stays unchanged. |

The browser reported zero uncaught page errors across these runs. The screenshots use Chrome viewport emulation. Physical devices and assistive technology were outside this browser check.

## Data and package checks

- The production build, TypeScript, content validation and storage rule checks passed. Vitest passed all 347 unit and component tests and 206 workflow tests. The theme checker passed 224 token contrast checks.
- The dependency lockfile is unchanged. The npm audit reported ten existing advisories, including two critical findings in development tooling.
- The sidebar uses the app's habit calculations, lecture pace and Today recommendation. A date with no recorded opening prompts for a duration.
- A confirmed task list is saved on the booking. Regression tests cover reloads, adding a plan to an existing booking, repeat confirmation, and counting a completed run once.
- The public bundle scan covered 179 files. All 181 files in the preview ZIP matched the release files by SHA-256.
- ZIP SHA-256 `736579d1f79b311a9be928b6ce4ccc8435f6350c26dbe644f5a64325657af980`.
