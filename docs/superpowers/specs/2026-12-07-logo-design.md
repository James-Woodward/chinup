# ChinUp logo — design

Approved 2026-12-07.

## Why

The app still shows Vite's default lightning bolt in the browser tab and a
placeholder "⌇" glyph in the header. ChinUp is a portfolio piece and is shared
as a link, so it needs a mark that says what it does at a glance and a proper
link preview.

## Approaches considered

Four concepts were shown: A "Chin up" (head and shoulders with an up arrow),
B "Level" (spirit level), C "In frame" (webcam corners around a person), and
D "Upright i" (the i of ChinUp as head over spine). The user asked to mix A and
D; three mixes were shown (green head, floating head without arrow, head on a
spine). **Chosen: mix 1, "Green head"** — A's indigo rounded square, white
up-chevron, white shoulders, with D's green head.

## Design

- **Mark** (64×64 viewBox): indigo `#4f46e5` rounded square (rx 14), white
  chevron above the head, green `#4ade80` head, white shoulders. One source of
  truth for the shapes, shared by the favicon and the header component.
- **Favicon:** `public/favicon.svg` replaced; all pages already link to it.
- **Header:** the mark replaces the "⌇" glyph. "ChinUp" is drawn with a green
  dot over the i (dotless ı plus a green dot); assistive tech and search still
  get the plain text "ChinUp".
- **Apple touch icon:** 180×180 PNG, full-bleed square (iOS rounds corners).
- **Link preview:** 1200×630 PNG with the mark, the wordmark and the existing
  description, plus Open Graph and Twitter card tags on the home page.
- Colors unchanged. The github.io redirect page is left alone.

## Builder's calls

- PNGs are rendered with headless Microsoft Edge from a small script kept in
  the repo, so no new dependency is added.
- A test keeps the favicon and the header mark in sync.
