# Manual test plan

Real-world checks that unit tests can't cover: real cameras, real light, real people.
Tick a box when the case behaves as expected. When it doesn't, open **Developer view →
Log → Copy log**, take a screenshot, and note it under [Findings](#findings).

★ = most likely to break, based on what real testing has shown so far.

## 1. Lighting

- [ ] ★ **Window behind you** (bright room, dark face): keeps tracking, or says it can't see you. No made-up alerts.
- [ ] **Lamp switched on or off mid-session**: no alert at the moment the light changes.
- [ ] **Only the monitor's glow** (room dark): shows "Too dark" instead of alerting.
- [ ] **Fullscreen video changing the light on your face**: no flickering between good and slouching.
- [ ] **Glasses with screen glare**: tracking holds.

## 2. Positions and body

- [ ] **Side view from the other side** (camera on your left, then your right): detects forward slouching from both sides.
- [ ] **Camera high above your head** (top-down): calibrates and works.
- [ ] **Camera low, on a laptop**: calibrates and works (recalibrate between setups).
- [ ] **Leaning back or reclining**: no alert.
- [ ] ★ **Chin resting on your hand, or leaning on an elbow**: "Paused", then resumes after you lower your hand.
- [ ] **Drinking from a cup**: brief pause, then resumes.
- [ ] **Looking down at your phone for 10+ seconds**: alerts ("phone neck" is a slouch).
- [ ] **Turning to talk to someone, or looking at a second monitor**: no alert if it's brief.
- [ ] **Standing up to stretch, then sitting back down**: no alert while standing; normal again once seated.
- [ ] **Hoodie, cap, headphones, hair across your face**: tracking holds.
- [ ] **Chair raised or lowered after calibrating**: probably more alerts. That's expected, and the fix is to recalibrate.

## 3. Empty chair and other people

- [ ] ★ **Walk away completely** (open bug): "No one in view" within ~2 s, and no alerts.
- [ ] ★ **Jacket on the chair, or the chair turned toward the camera**: "No one in view", no made-up body.
- [ ] **Half out of the picture** (one shoulder or half your face in view): pauses or says it can't see you; no wild alerts.
- [ ] **Someone walks behind you**: keeps tracking you, not them.
- [ ] **Someone else sits in your chair**: alerts may be wrong. Expected, since it learned you.
- [ ] **Coming back after being away**: no alert left over from before; normal within a few seconds.
- [ ] **A poster, photo or TV with a face in the background**: ignored.

## 4. Cameras

- [ ] **Built-in laptop camera**: works after calibrating.
- [ ] **External USB camera**: works after recalibrating.
- [ ] **Low-resolution or old webcam**: works, with less precise tracking.
- [ ] **Wide-angle webcam** (face near the edge of the picture): tracking holds.
- [ ] ★ **Unplug the camera mid-session**: "The camera stopped…" message; calibration kept.
- [ ] ★ **Camera already in use by Zoom or Teams**: a clear "camera is busy" message.
- [ ] **Virtual camera** (OBS, Snap Camera): works, or fails with a clear message.

## 5. Laptop

- [ ] **Laptop on the desk, not raised** (camera looks up at you): calibrates; "Only my head" if the shoulders are cut off.
- [ ] **Laptop raised on a stand or books**: shoulders in view; calibrates with "Head and shoulders".
- [ ] **Screen tilted after calibrating**: more alerts expected; recalibrating fixes it.
- [ ] ★ **Close the lid mid-session, then open it**: "The camera stopped…" message; Start camera resumes with the calibration kept.
- [ ] **Close the lid during calibration**: calibration is cancelled cleanly; start it again.
- [ ] **Sleep, then wake**: the same message, or it keeps working.
- [ ] **On battery / power-saving mode**: frame rate (**Rate** in Developer view) stays usable.
- [ ] **Laptop on your lap or a sofa**: works after recalibrating there, or fails with clear framing advice.
- [ ] **Small screen (1366×768)**: the setup page fits without scrolling.

## 6. Calibration flow

- [ ] **Step by step**: each step waits for Next; recording counts down; works with no rush.
- [ ] **Automatic**: runs through in 22 s with chimes; the progress bar fills.
- [ ] **Cancel mid-way**: back to the previous calibration (or the setup page if none).
- [ ] **The choices are remembered** (camera place, mode) after a reload.

## 7. Everyday use

- [ ] ★ **App in a background tab or minimised for 5 minutes**: alerts still arrive with sound and a notification.
- [ ] **Laptop locked or put to sleep, then resumed**: keeps working, or recovers when you click Start.
- [ ] **Running for 30–60 minutes**: frame rate steady; reminders at most once a minute.
- [ ] **During a video call or heavy browser use**: still responsive (check **Rate** in Developer view).
- [ ] **Changing the alert delay and sensitivity sliders mid-session**: takes effect immediately.
- [ ] **Notifications blocked, or sound off**: still shows the status on the page, with no errors.
- [ ] **Each alert sound**: plays when picked; none is harsh, clipped or too quiet at 50%.
- [ ] **Volume 0, 10 and 100**: silent, faint and loud; alerts in a background tab use the chosen sound and volume.
- [ ] **Sound and volume are remembered** after a reload.
- [ ] **Reloading the page**: calibration and what you taught it are kept.
- [ ] **The app open in two tabs**: the second says the camera is busy, or both work.
- [ ] **Edge**: works.
- [ ] **Firefox**: works (may run on the CPU and be slower).
- [x] **Safari (macOS 12)**: camera starts; pose dots show (after the page-canvas fix).
- [ ] ★ **Safari, app in a background tab**: alerts still arrive (Safari has no frame-grab fallback for hidden tabs).
- [ ] **A friend calibrates and uses it**: works for them too ("works for anyone").

## 8. Teaching it

- [ ] **False alarm → "That was fine"**: that posture stops alerting; green "Learning improved" message.
- [ ] **Missed slouch → "I'm slouching"**: that slouch alerts next time (hold it ~3 s).
- [ ] **"I'm slouching" while sitting upright**: "Not saved"; the count doesn't change.
- [ ] **"Forget them"**: asks first, then the old behaviour comes back.

## Findings

<!-- Date · case · what happened · log/screenshot -->

- 2026-12-02 · MacBook Pro, macOS 12.7.6, Chrome · "No camera found" (NotFoundError: Requested device not found). Photo Booth and Safari see the camera, so Chrome itself gets no camera from macOS (permission or Chrome build), not an app bug. Workaround: Safari.
- 2026-12-02 · Same Mac, Safari 17 · Camera worked but "Start calibration" looked dead: pose detection failed on every frame (TypeError: undefined is not an object (evaluating 'GLctx.activeTexture')), because MediaPipe's OffscreenCanvas gets no WebGL context there. Fixed in ff67261 (page canvas on Safari); dots now show.
