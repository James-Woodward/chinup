# 2. Learn thresholds per user and setup instead of fixing them

- Status: accepted
- Date: 2026-12-01

## Context

The app must work from any camera angle. Prototype testing on real webcams showed fixed
thresholds fail in opposite ways depending on the setup:

- Front camera: a real forward lean changed face size by only 8%, below a 15% threshold, so it
  was **missed**.
- Camera above the head: nodding at the keyboard swung face size by more than a slouch did, so
  it caused **false alarms**.

No single set of numbers works for both.

## Decision

Calibration records three phases (good posture, normal work, the user's usual slouch) and learns
one threshold per metric, halfway between the largest _sustained_ normal deviation and the
typical slouch deviation. "Sustained" uses the same smoothing and alert delay as live
detection, so learning and detection agree on what counts. Metrics with no clear gap are
disabled for that user. If only weak separation exists, it's used with a visible warning.

Users can then correct mistakes ("That was fine" / "I'm slouching"), which nudges individual
thresholds.

## Consequences

- Works across camera angles without manual tuning; the app picks the metrics that work for each
  person's setup.
- Calibration asks the user to demonstrate a slouch, which is slightly unusual but quick and
  clearly explained.
- Moving the camera or chair invalidates the calibration; the app needs an easy "recalibrate".
