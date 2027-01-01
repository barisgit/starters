# AGENTS.md

A generator for new projects, built from layers: each layer is one part of a
stack with a finished example feature and a guide, so a project uses each
tool well from its first commit. Layers can also be added to a generated
project later. Projects have one of two roots: `turbo` (Bun and TypeScript)
or `moon` (Rust first). The generator itself is Bun, strict TypeScript 7 and
Biome. Words are defined in [CONTEXT.md](CONTEXT.md).

## Layout

```text
src/cli.ts        `bun run new` and `bun run add`: arguments and output
src/commands.ts   createProject and addLayer: plan, apply, record (.starters.json), format, lockfile
src/layers.ts     the registry (layer.json) and planning: requirements, conflicts, order
src/apply.ts      applying one layer: copy, replace, merge, guide, inserts; gaps for `add`
src/anchors.ts    the anchor grammar and inserting above an anchor
src/variants.ts   the combinations the check generates
scripts/          check-templates (the combinations and recipes), e2e (a project's journeys), lock (the union bun.lock)
test/             generator unit tests; anchors.test.ts holds the byte-exact insert cases
skills/starters/  the agent skill for using the generator; skill managers install it from this repository
layers/<name>/    files/, GUIDE.md, APPLY.md, layer.json
layers/typescript/bun.lock  the Bun lockfile for every supported layer
```

## Commands

`bun run check` is the full gate and what CI runs; it takes several minutes
because it installs and checks the combinations and recipes, and needs rustup
(local-server and the moon layers) and proto (moon projects install moon
with it). `bun run check:templates <layer>...` checks only
the combinations containing every named supported layer and the named
recipes. `bun run e2e <layer>` runs a generated project's CI e2e job (its
browser journeys on the simulated local server or the hosted app's dev and
built servers); CI runs it for playwright, convex and sql, so a layer's e2e
job steps must work on a fresh runner.

## Working on a layer

Layer files are only valid once generated (they contain `__PROJECT__`), so
the root gates skip `layers/`. Iterate in a generated copy, then carry the
change back into the layer that owns the file:

```sh
bun run new .scratch/app --layers convex && cd .scratch/app && bun install
# edit, run `bun run check` / `bun run setup` / `bun run dev` there, then copy back
```

A moon project instead: `proto install && moon run :check` there.

`.scratch/` is ignored. When a supported layer's manifests change, run
`bun run lock` so `layers/typescript/bun.lock` matches; the check installs each
combination with `--frozen-lockfile` and fails if it resolved a package the
lockfile lacks. Recipes are not in the lockfile: `add` leaves the install to
the project. Generated sources that need a running Convex deployment
(`convex/_generated`, `routeTree.gen.ts`) are refreshed by running `bun run
setup` and a build in the generated copy and copying them back; the sql
layer's `routeTree.gen.ts` needs only the build, and drizzle's
`packages/db/drizzle/` comes from `bun run generate` there. The local
server's `packages/native/index.js`, `index.d.ts` and `Cargo.lock` come from
`bun run setup` in a generated copy the same way (map the project name back
to `__PROJECT__`); `bun run lock` does not refresh `Cargo.lock`. Cargo
package names carry no project token (local-server's `devices`, `native`;
the moon layers' `xtask`, `app-core`, `app-cli`, `app-service`): one would reorder
`Cargo.lock` per name and break `--locked`. A binary may carry it. Each moon
layer with crates carries the `Cargo.lock` of its combination and
`replaces` the one below; refresh it with a build in a generated copy.
rust-service's `crates/service/openapi.json` comes from `cargo run -p
app-service -- openapi` and `packages/openapi/src/schema.gen.ts` from `bun
run generate` in `packages/openapi`, both in a generated copy; tests fail while
either is stale.

## Running from GitHub

`bunx github:barisgit/starters` runs `src/cli.ts` as an installed package
from `main`, so a merge is a release; bunx may reuse a cached copy for up to
a day, so the skill's commands name the latest commit. Whatever `src/` imports or runs belongs
in `dependencies`, resolved as a module: a dependency is not under the
package's own `node_modules`. CI generates a project both ways and compares
them. `skills/starters/SKILL.md` names common layers; update its table when a
supported layer is added, renamed or removed.

## Layer rules

- `layer.json`: `name` (the directory), `tier` (`supported`, `part` or `recipe`),
  `provides` and `requires` (capabilities), `anchors` (the anchor names its
  files declare), `replaces` (project paths a required layer writes that
  this layer's version replaces), `inserts` (`file`, `at`, `text` as a
  string or a list of lines) and, on a root, `check` (the commands that
  install a new project and run its gate). A layer requires the capabilities
  its files build on: `turbo` or `moon` for what only works on that root,
  `root` for what works on either; a root requires `baseline`. Of two
  layers providing a required capability, the one that does not clash with
  the layers already chosen fills it, so the root decides
  (`bun-workspaces`: turbo, or the moon-bun part under moon). A project
  whose layers need no particular root gets `turbo`.
- Put a file in the lowest layer that is true for every project using it;
  baseline only for what holds in every stack.
- A layer extends another layer's file without replacing it: JSON through a
  merge file, other text through an insert above an anchor. Two layers in
  one combination writing the same path fail `new` unless the later one
  lists it in `replaces`.
- A difference between combinations goes into a file one layer owns and
  another replaces, never a condition inside a shared file. `new` writes the
  replacing version; `add` overwrites the project's file only while it is
  byte-identical to what `new` would produce from the project's layers, and
  reports it otherwise. Keep a replaced file small: split the part that
  differs into its own module.
- An insert names an anchor some layer of its requirements declares; tests
  hold each declared anchor present in the layer's files and absent from
  JSON. Insert text goes above the anchor with its indentation; it brings its
  own blank lines and the generator adds or removes none.
- Every combination `new` can produce must pass its project's `bun run
  check` with no network services and no accounts. A recipe must pass after
  `add` on its minimal base with nothing reported, and so must every recipe
  added in turn to one base.
- GUIDE.md: title line, then rules with reasons, the example explained,
  mistakes to avoid and a Remove section. APPLY.md: the steps to wire the
  layer into an existing project by hand.
- A layer adding a workspace extends `test/conformance/policy.json` with a
  `policy.merge.json` and tests its own boundaries in
  `test/conformance/<layer>-conformance.test.ts`.
- Pin exact versions. Upgrade shared versions across layers together, then
  relock.
- A file two supported layers would carry identically goes into a `part`
  both require (`web-app` holds hosted screens and domain rules; `browser-tests`
  holds the Playwright and axe harness for hosted and local apps). A part's
  files may import paths each requiring layer provides, but hold no condition
  on which one did.

## Repository rules

- Copy deliberate choices from the owner's existing projects rather than
  generic templates.
- The repository is public: no personal names or private repository names in
  any text (say "the owner's existing projects").
- The typescript part's Biome owns the limits for every TypeScript project;
  layers add no second linter. It omits max-depth (no stable Biome rule;
  cognitive complexity weighs nesting) and `useBlockStatements` (the owner's
  style is braceless). The rust part holds the same limits and the one
  Rust lint policy for every Rust project (its `Cargo.toml` workspace lints
  and `clippy.toml`); file length is held by the layer building the Rust:
  moon's `cargo xtask quality`, the local server's `scripts/headers.ts`,
  which stays with that layer.
