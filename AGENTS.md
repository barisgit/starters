# AGENTS.md

A generator for new projects: a shared baseline plus stack templates. Bun,
strict TypeScript 7, Biome. Words are defined in [CONTEXT.md](CONTEXT.md);
decisions, open questions and the current status are in
[docs/decisions.md](docs/decisions.md).

## Layout

```text
src/cli.ts            `bun run new`: composition root (arguments, generate, git init, format)
src/generate.ts       layering rules: replace, merge files, partials, placeholders
src/templates.ts      the template registry: layers and flags per template
scripts/              check-templates (generate every variant and check it), lock-template
test/                 generator, emitted lifecycle and layer/registry tests
templates/baseline/   files every project gets
templates/convex-web/ the convex-web overlay, including its bun.lock
templates/convex-web-selfhost/  the --convex-selfhost flag layer
templates/station/    the station overlay: server, CLI, web UI, Rust crate + napi addon,
                      its bun.lock and Cargo.lock
```

## Commands

`bun run check` is the full gate and what CI runs; it takes several minutes
because it installs and checks every generated variant. The station template
builds Rust, so it needs rustup; `templates/station/rust-toolchain.toml` pins
the toolchain, which rustup installs on first use. The pre-commit hook
runs lint on staged files, typecheck and the generator tests.
`bun run check:templates convex-web` checks one template.

## Working on a template

Template files are only valid once generated (they contain `__PROJECT__`), so
the root gates skip `templates/`. Iterate in a generated copy, then carry the
change back into the layer that owns the file:

```sh
bun run new convex-web .scratch/app && cd .scratch/app && bun install
# edit, run `bun run check` / `bun run setup` / `bun run dev` there, then copy back
```

`.scratch/` is ignored. When a template's manifests change, run
`bun run lock <template>` so its `bun.lock` matches; the check installs with
`--frozen-lockfile`. Generated sources that need a running Convex deployment
(`convex/_generated`, `routeTree.gen.ts`) are refreshed by running `bun run
setup` and a build in the generated copy and copying them back. Station's
`packages/native/index.js`, `index.d.ts` and `Cargo.lock` come from `bun run
setup` in a generated copy the same way (map the project name back to
`__PROJECT__`); `bun run lock` does not refresh `Cargo.lock`.

Put a file in the lowest layer that is true for every template using it:
baseline only for what holds in every stack. Baseline owns CI's `check` job;
stack-specific jobs go in `_partials/ci-jobs.yml`, not a replacement workflow.
A template adds to a baseline file with a merge file (JSON) or a partial (a section of a text file) rather
than replacing it, so baseline rules stay in one place.

## Adding a template

1. Add `templates/<id>/` with the overlay files, including the partials the
   baseline includes (`_partials/agents.md`, `_partials/readme.md`,
   `_partials/context.md`, `_partials/decisions.md`, `_partials/gitignore`)
   and a `package.merge.json` defining `setup`, `dev`, `check`, `typecheck`
   and `test` (the hook, CI and worktree script call them).
2. Register it in `src/templates.ts` with `layers: ["baseline", "<id>"]`.
3. Run `bun run lock <id>`, then `bun run check:templates <id>`.
4. Document it in README.md and record its decisions in docs/decisions.md.

## Adding a flag

1. Add a layer directory, such as `templates/<id>-<flag>/`, with the files the
   flag adds; use merge files and partials for changes to existing files.
2. Register it under the template's `flags` in `src/templates.ts`.
3. A flag must not change dependencies (see docs/decisions.md). The check
   generates every combination of flags, so keep flags independent.

## Rules

- Copy deliberate choices from the owner's recent projects (a reference project,
  a reference project, a reference project) rather than generic templates, and record why in
  docs/decisions.md.
- Every generated project must pass its own `bun run check` with no network
  services and no accounts; `check:templates` enforces it.
- Pin exact versions. Upgrade a template's versions together, then relock.
- Keep the STATUS section of docs/decisions.md current while work is in flight.
