# Decisions

Why the project is the way it is. Add an entry when a choice would otherwise
be re-litigated; change an entry in the same commit as the behaviour.

## Baseline

These came with the project starter.

- **Bun, pinned.** `packageManager` in package.json pins the version for local
  work and CI.
- **Strict TypeScript 7** (`tsc`), configured once in `tsconfig.base.json`;
  packages add only targets, libs and types.
- **Biome** formats and lints with the recommended preset plus strict rules
  (no `any`, no non-null assertions, no unsafe casts, floating promises,
  `process.env` outside env modules, console outside scripts) and size limits:
  600 lines per file (1000 for test files, whose cases repeat a shape), 80 per
  function, cognitive complexity 15 (which also covers nesting depth) and 4
  parameters (pass an object beyond that).
- **One gate.** `bun run check` is the definition of passing; the pre-commit
  hook runs its fast part and CI runs all of it.
- **Boundaries as tests.** `test/conformance/` rejects imports between
  workspaces that `policy.ts` does not allow.

<!-- include: decisions.md -->
