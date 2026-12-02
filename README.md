# Anti-Sloucher

[![CI](https://github.com/James-Woodward/anti-sloucher/actions/workflows/ci.yml/badge.svg)](https://github.com/James-Woodward/anti-sloucher/actions/workflows/ci.yml)
[![Live demo](https://img.shields.io/badge/demo-live-4f46e5)](https://James-Woodward.github.io/anti-sloucher/)

> A webcam posture coach that **learns how you sit** and nudges you the moment a slouch sticks.
> Runs entirely in your browser. Your video never leaves your device.

<!-- TODO: replace with a 5–10 s GIF: calibrate → slouch → alert → sit up -->

![Screenshot](docs/screenshot.png)

**[Try it live →](https://James-Woodward.github.io/anti-sloucher/)** (needs a webcam; Chrome or Edge recommended)

## Why

Hours at a desk slowly pull your head forward and your shoulders down. You don't notice until
your neck hurts. Anti-Sloucher watches through any webcam and tells you, clearly and only when it
matters, to sit back up.

## Features

- **Learns _your_ slouch, from _any_ camera angle.** A guided calibration records your good
  posture, your normal work (typing, looking around) and your usual slouch, then learns a
  threshold for each measurement in _your_ setup. Measurements that can't tell the difference
  from your camera angle are switched off automatically. Go step by step (press Next when
  ready) or let it run automatically in 22 s; illustrations show how to sit at a desk or laptop.
- **Laptop or desk, head and shoulders or head only.** When the shoulders are out of shot (side
  view, low laptop camera), it learns from the head alone. If the camera stops (lid closed,
  sleep, unplugged), it says so and keeps your calibration.
- **Learns from its mistakes.** "👍 That was fine" and "👎 I'm slouching" save a few seconds of
  your posture as a labelled example, and every threshold is re-learned from calibration plus
  all your examples. A correction can even bring back a measurement calibration had discarded.
  One click resets what you taught it.
- **Clear alerts, no nagging.** A chime and a desktop notification every time a slouch is held
  (3 s by default, adjustable), plus a reminder each minute while it lasts. Brief glances never count.
  Pick from seven sounds (synthesized in the browser, no audio files) and set the volume.
- **Robust in the real world.** Pauses while your hand is near your face, warns when your
  shoulders are cut off by the frame, copes with dim light, keeps working in a background tab.
- **Private by design.** MediaPipe Pose + Hand Landmarker run on-device (GPU, CPU fallback). No
  server, no account, no uploads.
- **Developer view.** Live measurements, learned thresholds and a log, for the curious.

## How it works

```
webcam → MediaPipe Pose (on-device) → metrics (pure functions) → smoothing
       → score vs. learned per-user thresholds → held for N seconds? → chime + notification
```

The interesting part is **learned thresholds**. Fixed numbers failed in real-webcam testing:
from the front a real lean changed face size by only 8% (missed), while from above a glance at
the keyboard looked bigger than a slouch (false alarm). So calibration learns, per metric, where
"normal movement held for the alert delay" ends and "your slouch" begins.
Details: [docs/design.md](docs/design.md) · [ADR 0002](docs/adr/0002-learned-per-user-thresholds.md).

## Tech

TypeScript (strict) · React 19 · Vite · MediaPipe Tasks Vision · Web Workers · Web Audio ·
Notifications API · Vitest + Testing Library · oxlint · Prettier · GitHub Actions · GitHub Pages

## Architecture

```
src/
├── app/                      composition root + global styles
└── features/
    ├── posture/
    │   ├── domain/           pure + unit-tested: metrics, learning, monitor state machine, feedback
    │   ├── data/             adapters: camera, MediaPipe detector, worker ticker, storage
    │   ├── ui/               React components (calibration guide, status, feedback, dev view)
    │   └── engine.ts         wires adapters to the domain; React subscribes to snapshots
    ├── alerts/               chime (Web Audio) + desktop notifications
    └── settings/             validated, persisted settings
```

The live monitor is a pure `step(state, frame) → { state, alert }` function, so every timing rule
(alert delay, hand pause, reminders, "no one in view") is tested without a camera.
See [docs/architecture.md](docs/architecture.md) and [docs/adr/](docs/adr/).

## Run locally

```bash
npm install
npm run dev        # http://localhost:5173
npm run check      # lint + format + typecheck + tests
npm run coverage   # tests with coverage report
```

## What I'd do next

- **Habits dashboard**: time in good posture, alerts per hour, trends (IndexedDB, still local-only).
- **Tips and short exercises**, suggested after long slouchy stretches.
- **MediaPipe Face Landmarker** for precise head pitch and distance from above-the-screen cameras.
- **Installable PWA** with a service worker, so notifications can carry "That was fine" actions.
- **Self-host the pose model** for fully offline use.

## Scaling notes

There's no server to scale: every user's device does its own processing, so cost stays at zero
regardless of user count. The domain layer is framework-free and could move into a Web Worker
(to free the main thread) or a desktop shell (Electron/Tauri) unchanged.

## License

MIT
