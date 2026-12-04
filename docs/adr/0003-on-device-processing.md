# 3. Process everything on-device, in the browser

- Status: accepted
- Date: 2026-12-01

## Context

A posture coach needs continuous webcam access. Sending video to a server would be expensive,
slow, and a serious privacy problem: people won't keep a camera stream running to someone
else's server all day.

## Decision

Run MediaPipe Pose Landmarker in the browser (WebAssembly, GPU delegate with CPU fallback).
Keep calibration, settings and history in `localStorage`/IndexedDB. Host as a static site on
GitHub Pages.

## Consequences

- No video, image or landmark leaves the device. A strong, simple privacy story.
- Zero hosting cost; nothing to operate or secure server-side.
- No cross-device sync (acceptable for v1).
- Background behaviour depends on the browser: detection runs from a Web Worker timer to
  survive tab throttling, and the page must stay open (installable as a PWA later).
- The pose model (~5 MB) is fetched from Google's model CDN on first use. Self-hosting it is a
  small follow-up if fully offline use is needed.

## Update (December 2026)

Hosting moved from GitHub Pages to Cloudflare Pages at getchinup.com: a short address to share,
and no monthly bandwidth limit. The old GitHub Pages address now only forwards there. The
decision itself, processing everything on the device, is unchanged.
