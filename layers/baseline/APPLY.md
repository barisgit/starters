# Apply baseline by hand

Run from the project root. `bun run add baseline <dir>` copies what the
project lacks and prints the rest; do these steps for what it reports.

1. Copy from `layers/baseline/files` every file the project lacks (replace
   `__PROJECT__` with the project name): `biome.json`, `tsconfig.base.json`,
   `.githooks/pre-commit` (keep it executable), `.github/workflows/ci.yml`,
   `scripts/worktree-new.sh` (executable), `test/conformance/*`,
   `.vscode/*`, `openspec/*`, `reference.json`, `CONTEXT.md`, `README.md`,
   `AGENTS.md`, `CLAUDE.md`, `.gitignore`.
2. Merge, never overwrite, files the project already has:
   - `package.json`: add scripts `prepare`, `lint`, `fix`, `worktree` and
     devDependencies `@biomejs/biome`, `@types/bun`, `typescript` at the
     versions in the layer's `package.json`; set `packageManager` if absent.
   - `biome.json`: keep the project's settings, add the layer's rules and the
     two `overrides` (tests 1000 lines, scripts may use `console`); fix the
     findings rather than loosening a rule.
   - `tsconfig.json`: `extends ./tsconfig.base.json`, `types: ["bun"]`,
     `include: ["test", "scripts"]`. Make each workspace tsconfig extend the
     base.
   - `.gitignore`: add the layer's entries and keep `# starters:gitignore` last.
   - `AGENTS.md`, `README.md`, `CONTEXT.md`: add the layer's sections and keep
     the anchors `<!-- starters:layers -->`, `<!-- starters:readme -->` and
     `<!-- starters:context -->`.
   - `.github/workflows/ci.yml`: keep one `check` job running
     `bun install --frozen-lockfile` and `bun run check`, with
     `# starters:ci-setup` before the install and `# starters:ci-jobs` after
     the job.
3. List every workspace in `test/conformance/policy.json` under `imports`
   (the imports it really has today; tighten later). Anything not listed is an
   `unlisted_workspace` violation.
4. The root layer must define `check`, `typecheck` and `test` (the hook and CI
   call them). Apply `turbo`, or add them by hand.
5. `bun install` (sets the git hook), `bun run fix` (formats and sorts imports in what you copied or merged), then `bun run check`; fix the lint and
   type findings in the existing code or, for rules the project cannot meet
   yet, report them instead of loosening `biome.json`.
