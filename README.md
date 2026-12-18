# Polaris

Plan your next study session, revise ECE concepts and track practice across seven engineering exams. Start as a guest. Your work stays on this device unless you choose to sync or export it.

**[Open Polaris](https://polaris-kappa-sand.vercel.app/)** · [Download Android preview](https://github.com/DhruvRai-learner/polaris/releases/download/android-v1.0.0-preview.1/Polaris-1.0.0.apk) · [Release notes and SHA-256 checksum](https://github.com/DhruvRai-learner/polaris/releases/tag/android-v1.0.0-preview.1)

![Polaris on desktop with GATE EC pinned and an RRB JE mock up next, alongside a phone showing the worked calculation for an inverting amplifier](docs/polaris-preview.png)

*Desktop and phone previews with sample progress. [View full size](docs/polaris-preview.png).*

## Try a study session

1. Open **[Today](https://polaris-kappa-sand.vercel.app/)** and choose **Explore demo** to try sample data, or **Set up Polaris** to pick your exams and study days.
2. Choose a suggested topic or pick a [mission](https://polaris-kappa-sand.vercel.app/missions). Start [Focus](https://polaris-kappa-sand.vercel.app/focus), then finish the session to record your minutes and topic progress.
3. Open [Practice](https://polaris-kappa-sand.vercel.app/practice), choose the exam and log a set of questions. If you haven't checked your answers yet, leave the set unscored.

## Features

| Study tool | What you can do |
| --- | --- |
| [Today](https://polaris-kappa-sand.vercel.app/) | Keep your primary exam in view alongside the nearest deadline. Get a suggested session that can cover both, as in the GATE EC and RRB JE preview above. |
| [Shared checklist](https://polaris-kappa-sand.vercel.app/tracker?tab=shared-checklist) | Customize your topics. Study and revise a shared topic once while keeping practice scores and mastery separate for each exam. |
| [Planner](https://polaris-kappa-sand.vercel.app/tracker?tab=plan) | Set weekly availability, add mock dates and review suggested catch-up slots before moving a session. Personal dates take priority. |
| [Missions](https://polaris-kappa-sand.vercel.app/missions) and [Focus](https://polaris-kappa-sand.vercel.app/focus) | Pick a topic, check its notes and work against a deadline. Resume a timer or finish with a session summary. |
| [Revision sheets](https://polaris-kappa-sand.vercel.app/sheets) | Work through 12 calculations, pin formulas and test yourself with active recall across six Engineering Mathematics sheets. |
| [Practice](https://polaris-kappa-sand.vercel.app/practice) and [Blunder Book](https://polaris-kappa-sand.vercel.app/tracker?tab=blunders) | Log outside practice and mocks, flag questions, record what went wrong and link a retry to the original attempt. |
| [Habits](https://polaris-kappa-sand.vercel.app/tracker?tab=habits) | Count study minutes, questions and revisions automatically, or check in manually. Meet your goal on four of five scheduled days and decide whether to raise it. |
| [Tracker](https://polaris-kappa-sand.vercel.app/tracker) and [Skills](https://polaris-kappa-sand.vercel.app/skills) | Check syllabus progress, see what a topic still needs for mastery and follow skill levels as you study. |
| [Study guide](https://polaris-kappa-sand.vercel.app/) | Select the sparkle button to review your week and plan a free slot locally. **Study AI** can also use an on-device model in supported browsers. |
| [Settings](https://polaris-kappa-sand.vercel.app/settings) | Change your primary exam, choose from eight themes and export or restore a JSON backup. |

### Exams and mastery

Choose any combination of **GATE EC**, **RRB JE (Electronics & Allied)**, **UPSC ESE (E&T)**, **SSC JE Telecom**, **ISRO ICRB**, **DRDO RAC** and **BARC OCES/DGFS**.

In the preview, revising **Numerical ability** counts for both GATE EC and RRB JE. A scored GATE EC set only affects GATE EC mastery.

Polaris suggests mastery when you finish the theory, revise on **three different days** and reach **90% accuracy** on your most recent scored sets covering **at least 40 questions**. Retries and unscored sets stay in your history and are excluded from that calculation. You can accept the suggestion, keep studying or mark a topic mastered manually.

## Run locally

Use Node.js 22 or 24. From the repository root, run

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000/). Guest mode works without cloud credentials.

<details>
<summary>Build, preview and run the checks</summary>

```sh
npm run build
node preview.mjs
```

Open [the production preview](http://127.0.0.1:4173/). If you already have a package with the built site, run `node preview.mjs` directly. Use `node preview.mjs 4180` to change the port. The preview serves fonts, KaTeX and diagrams locally.

Run the checks from a second terminal after building.

```sh
npm run typecheck
npm run lint
npm run content:check
npm run test:rules
npm run check:contrast
npm test
npm run test:e2e
npm run check:public
```

</details>

<details>
<summary>Optional Firebase sync</summary>

Copy [`.env.example`](.env.example) to `.env`, set the four `VITE_FIREBASE_*` values, deploy [`firestore.rules`](firestore.rules) and rebuild to enable Firebase Authentication and Firestore event sync.

</details>

<details>
<summary>Android preview and local builds</summary>

The [signed Android preview](https://github.com/DhruvRai-learner/polaris/releases/tag/android-v1.0.0-preview.1) requires Android 8.0 or newer and an up-to-date Android System WebView. The app and your browser keep separate local data. Export a backup before switching.

To build your own APK, use the [Android build script](android/build-apk.ps1) with PowerShell 7 on Windows, a JDK and Android SDK 35. Use `-CreateSigningKey` only to create your first signing key. Keep that key private and reuse it for updates.

</details>
