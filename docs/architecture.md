# Architecture

## Layers

```
src/
├── app/                 Composition root: wires features together, global styles
├── features/<name>/     One folder per feature, self-contained
│   ├── domain/          Pure TypeScript: types + business rules. No React, no I/O.
│   ├── data/            Repositories: persistence/API behind an interface
│   ├── ui/              React components + hooks that adapt domain to the screen
│   └── index.ts         The feature's public API
├── shared/              Small, generic utilities used by several features
└── test/                Test setup
```

Dependencies point inward: `ui → domain`, `ui → data (interface)`, `data → domain`.
`domain` depends on nothing.

## Why this shape

- **Testability.** Business rules live in pure functions, so most tests are fast unit tests
  with no rendering or mocking.
- **Replaceable infrastructure.** The UI talks to a `Repository` interface. Swapping
  localStorage for a REST API or IndexedDB touches one file in `data/` and the composition root.
- **Features scale independently.** Adding a feature means adding a folder. Features import
  each other only through `index.ts`.

## Scaling notes

No server: each user's device does its own processing, so cost and load don't grow with users.
The domain layer is framework-free, so it can move into a Web Worker or a desktop shell unchanged.
