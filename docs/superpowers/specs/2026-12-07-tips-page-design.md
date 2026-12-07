# Tips page: design

## Intent

People already using ChinUp hit problems: alerts while sitting fine, missed slouches, jumpy
detection. They need a quick answer phrased as the problem they have, pointing at the controls
ChinUp already gives them. It also gives the author a link to paste when people report problems
in comments.

## Goals

- Organised by symptom → fix, so a reader finds their problem by its heading.
- Every fix names a real ChinUp control by its on-screen label (👍 That was fine, 👎 I’m slouching,
  Sensitivity, alert delay, Head-only mode, Recalibrate).
- Reachable in one click while the camera keeps running (opens in a new tab).
- Each section has a stable anchor, so the app and the author can link straight to it.

## Non-goals

- Not a manual for first-time users; the welcome screen and calibration guide cover that.
- No new app features or settings.
- No posture or medical advice beyond what calibration already says (the "not medical advice"
  line stays).

## Approaches considered

- **A. Static Tips page (chosen).** Built like the Impressum and Datenschutz pages. Shareable link,
  readable without starting the camera, small to build.
- B. Help panel inside the app next to the camera view. Help stays in context, but crowds a busy
  screen, can't be linked, and is more code.
- C. Both. Most of B's value comes from A's deep links, so not worth the extra UI.

## Design

- New page `tips.html` at the site root, added to the build inputs, styled with the same
  `global.css` + page stylesheet approach as the legal pages, with a "← Back to ChinUp" link.
- Sections, each with an anchor:
  1. `#false-alerts`: It alerts when I'm sitting fine
  2. `#missed-slouch`: It doesn't notice my slouch
  3. `#detection`: Dots jump, or it says it can't see me (lighting, framing, background,
     camera, lens)
  4. `#calibration`: Calibrating well
  5. `#laptop`: Laptops
  6. `#habit`: Making it a habit (own window, notifications, start relaxed then tighten)
- Links into the page:
  - Header: a "Tips" link.
  - Footer: "Tips" next to Impressum and Datenschutz.
  - Feedback card ("Is it getting it right?"): a short "Alerts not right? See tips" link to
    `#false-alerts`.
  - All open in a new tab so monitoring continues.
- Tests: the page links back to the app; every anchor the app links to exists on the page; the
  control names the page quotes match the app's on-screen labels, so the page can't silently go
  out of date.

## Left to the builder

- Exact wording of each tip, kept short and in the app's plain voice.
- Visual details of the links and page, within the existing styles.
