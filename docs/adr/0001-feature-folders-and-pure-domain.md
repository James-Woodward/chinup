# 1. Feature folders with a pure domain layer

- Status: accepted
- Date: 2026-12-01

## Context

Portfolio apps are built quickly but must stay easy to read, test and extend. Mixing business
rules into React components makes them hard to test and hard to reuse outside the UI.

## Decision

Organise code by feature (`src/features/<name>`). Inside each feature, keep business rules in
a `domain/` folder of pure functions, persistence behind a repository interface in `data/`,
and React in `ui/`. Features expose a public API through `index.ts`.

## Consequences

- Most logic is covered by fast unit tests without rendering.
- Storage can be swapped (localStorage → API) without touching components.
- Slightly more files than a flat structure; worth it once there are two or more features.

<!-- Copy this file for each new decision: 0002-<short-title>.md -->
