# Polaris

Polaris is a local-first study workspace for Electronics and Communication Engineering exam preparation across seven tracks: **GATE EC**, **RRB JE (Electronics & Allied)**, **UPSC ESE (E&T)**, **SSC JE Telecom**, **ISRO ICRB**, **DRDO RAC**, and **BARC OCES/DGFS**. Pick a syllabus topic, study against a deadline timer, revise with interactive Engineering Mathematics tear-sheets, practise previous-year questions, and track progress across devices.

## Open the packaged app

Extract the release or build with Node.js 22 or 24 and run:

```sh
node preview.mjs
```

Open [Polaris on this computer](http://127.0.0.1:4173/). The launcher serves the built production site and offline local assets (fonts, KaTeX stylesheets/fonts, SVGs) with SPA routing fallback across `/`, `/missions`, `/focus`, `/sheets`, `/practice`, `/tracker`, `/skills`, and `/settings`. Pass an alternate port if `4173` is occupied (`node preview.mjs 4180`).

## Screens

| Route | What you can do |
| --- | --- |
| `/` | View GATE countdown, daily pace, active exam tracks progress, and launch the next mission or timer. |
| `/missions` | Draw a topic, inspect Smart-Notes & linked Revision Sheets, and accept a deadline mission. |
| `/focus` | Run or resume a mission or free deadline timer and finish with credit rules. |
| `/sheets` | Study 6 Engineering Mathematics interactive revision tear-sheets with inline SVG diagrams, shortcuts, exam traps, and active-recall quick checks. |
| `/practice` | Solve PYQs in timed exam or practice mode with the scientific calculator, log outside practice/mock/interview sessions across exam tracks, flag questions with Exam Room filters, log linked Retries, and capture Feynman/Blunder insights. |
| `/tracker` | Update syllabus progress, 40-day sprint, 30-day & Draft->Confirm weekly study planner with catch-up & conflict previews, 74 test series, Blunder Book, trajectory weightages, and customizable 7-track shared ECE checklists with inline topic practice and revision undo. |
| `/skills` | Inspect skill levels derived from study events. |
| `/settings` | Switch among all 8 Style Atlas themes, export/import v1 or v2 backups (preserving legacy records), and optionally connect Firebase Auth & Cloud Sync via `.env`. |

## Develop, verify, and build

```sh
npm ci
npm run typecheck
npm run content:check
npm run test:rules
npm run check:contrast
npm test
npm run test:e2e
npm run build
npm run check:public
```

For optional Firebase Authentication and Firestore event sync, copy `.env.example` to `.env`, set the four `VITE_FIREBASE_*` keys, deploy `firestore.rules`, and rebuild. Guest mode and all local/CI test suites work with zero cloud credentials.
