# Apply typescript by hand

A part: `starters add` applies it with the layer that requires it. Run from
the project root.

1. Copy from `layers/typescript/files` every file the project lacks (replace
   `__PROJECT__` with the project name): `package.json`, `biome.json`,
   `tsconfig.base.json`, `tsconfig.json`, `test/conformance/*`, `.vscode/*`.
2. Merge, never overwrite, files the project already has:
   - `package.json`: add scripts `lint` and `fix` and devDependencies
     `@biomejs/biome`, `@types/bun`, `typescript` at the layer's versions; set
     `packageManager` if absent.
   - `biome.json`: keep the project's settings, add the layer's rules and the
     two `overrides` (tests 1000 lines, scripts may use `console`); fix the
     findings rather than loosening a rule.
   - `tsconfig.json`: `extends ./tsconfig.base.json`, `types: ["bun"]`,
     `include: ["test", "scripts"]`. Make each workspace tsconfig extend the
     base.
   - `AGENTS.md`, `.gitignore`: the layer's inserts above
     `<!-- starters:rules -->`, `<!-- starters:structure -->` and
     `# starters:gitignore`.
3. List every workspace in `test/conformance/policy.json` under `imports`
   (the imports it really has today; tighten later). Anything not listed is an
   `unlisted_workspace` violation.
4. `bun install`, `bun run fix` (formats and sorts imports in what you copied
   or merged), then the root's check; fix the lint and type findings in the
   existing code or, for rules the project cannot meet yet, report them
   instead of loosening `biome.json`.
