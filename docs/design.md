# ChinUp: design

## Why

People who sit at a computer for hours slowly slide into bad posture: head forward, shoulders
rounded, sinking into the chair. It hurts the neck, shoulders and back, and you rarely notice it
while it happens. ChinUp watches through any webcam and nudges you the moment a slouch
_sticks_, so you correct it before it becomes pain.

## Goals

- Works with **any webcam** (including cheap ones), in **dim light**, from **any reasonable camera
  angle**: in front, above, or to the side.
- **Short calibration** (about 22 s) that adapts to the person and their setup.
- **Clear alerts**: chime + OS notification, every time a slouch is held.
- **Private by design**: all processing on-device in the browser. No video, image or landmark
  ever leaves the machine. No server, no account.
- **Free to host**: static site on Cloudflare Pages (moved from GitHub Pages in December 2026).

## Non-goals (for v1)

- Medical diagnosis or clinical-grade measurement.
- Accounts, sync between devices, or any backend.
- Mobile phones as the main device (laptop/desktop first).

## Anti-goals: what would make it a failure even if it "works"

- **Nagging.** False alarms train people to ignore or close the app. A missed slouch is
  cheaper than a false alarm.
- **Creepy.** Anything that feels like recording or uploading the user.
- **Fiddly.** If it needs manual threshold tuning to work, it has failed.

## How detection works

```
webcam ─▶ MediaPipe Pose (on-device, GPU/WASM) ─▶ landmarks
                                               └▶ metrics (pure functions)
                                                    ├─ face-only: eye height in frame, eye spacing, head tilt
                                                    ├─ body:      lean (face + shoulders), ear-over-shoulder angle, …
                                                    └─ framing:   hand near face, shoulders cut off, …
metrics ─▶ smoothing ─▶ score vs. LEARNED per-user thresholds ─▶ held for N seconds? ─▶ alert
```

### Learned thresholds (the key idea)

Fixed thresholds fail across camera angles: from above, a glance at the keyboard looks like a
slouch; from the front, leaning in barely changes angles at all. So calibration records three
things and learns a threshold **per metric, per person, per setup**:

1. **Good posture**: the baseline.
2. **Normal work** (typing, looking around): how much each metric moves _without_ slouching.
   Only deviations **held for the alert delay** count, after the same smoothing used live,
   because a brief glance can never trigger an alert.
3. **Their usual slouch**: how much each metric moves when they _do_ slouch.

Each metric's threshold sits between (2) and (3). Metrics that can't tell them apart from this
camera angle are switched off automatically. See [ADR 0002](adr/0002-learned-per-user-thresholds.md).

### Teach as you go

Calibration can't see everything. When an alert is wrong, the user clicks **"That was fine"**
and the triggering metric's threshold rises just past the current posture. When the app misses a
slouch, **"I'm slouching"** lowers the most-deviated metric's threshold to catch it. Every
correction is stored locally.

### Robustness

- **Hand near face** (chin on hand, hand at mouth): pause judging while landmarks are covered.
- **Shoulders cut off** at the frame edge: flagged in the setup guide, since they'd be guesses.
- **Dim light**: lower detection confidence thresholds; "too dark" status instead of guessing.
- **Background tab**: detection is driven by a Web Worker timer (≈1 Hz when hidden), which
  browsers throttle far less than page timers.

## Architecture

Feature folders, with pure domain logic separated from React and from browser APIs (see
[architecture.md](architecture.md) and [ADR 0001](adr/0001-feature-folders-and-pure-domain.md)).

| Feature    | Domain (pure, unit-tested)                                       | Data (adapters)                                       | UI                                                |
| ---------- | ---------------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------- |
| `posture`  | metrics, learning, monitor state machine, alert policy, feedback | MediaPipe detector, frame ticker, calibration storage | camera view, calibration wizard, status, feedback |
| `alerts`   | none                                                             | chime (Web Audio), OS notifications                   | none                                              |
| `settings` | defaults + validation                                            | localStorage                                          | settings panel                                    |

The **monitor** is a pure `step(state, frame) → { state, alert }` function. All timing rules
(alert delay, hand pause, "no one in view", reminders) are testable without a camera.

## Prior art and decisions from the prototype

A throwaway prototype was built and tested on real webcams (front, above, and side views)
before this app. What it showed:

- MediaPipe's 3D "world" depth **does not** track forward-head movement from a webcam
  (it moved the wrong way in testing), so 3D metrics are off by default.
- From the front, leaning in grows face _and_ shoulders together, so ratio metrics cancel out.
  Absolute size (`lean`) is what works.
- From above, ears are hidden and guessed on the temples; eye/nose-only metrics are reliable.
- Alerts every time a slouch is held (not on a global cooldown) is what users expect.

## Roadmap

- **v1 (this):** onboarding, calibration, live monitoring, alerts, teach-as-you-go, settings,
  developer view.
- **v2:** habits dashboard (local IndexedDB): time in good posture, alerts per hour, trends.
- **v3:** tips and short guided exercises, suggested after long slouchy stretches.
- **Later:** MediaPipe Face Landmarker for precise head pose; phone as a side camera.
