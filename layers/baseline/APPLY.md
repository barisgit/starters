# Apply baseline by hand

Run from the project root. `starters add baseline <dir>` copies what the
project lacks and prints the rest; do these steps for what it reports.

1. Copy from `layers/baseline/files` every file the project lacks (replace
   `__PROJECT__` with the project name): `AGENTS.md`, `CLAUDE.md`,
   `CONTEXT.md`, `README.md`, `.gitignore`, `openspec/*`, `reference.json`,
   `scripts/worktree-new.sh` (keep it executable).
2. Merge, never overwrite, files the project already has:
   - `.gitignore`: add the layer's entries and keep `# starters:gitignore` last.
   - `AGENTS.md`, `README.md`, `CONTEXT.md`: add the layer's sections and keep
     the anchors: `layers`, `check`, `rules`, `structure` in AGENTS.md,
     `readme` and `checks` in README.md, `context` in CONTEXT.md.
3. Apply the root layer (turbo or moon) for the gate, the hook and CI.
