# Decisions

## STATUS

Updated as work lands; newest first.

- `--storybook` for convex-web: `apps/storybook` (Storybook 10.5.10, React +
  Vite) with stories in `packages/ui/stories`. `check:templates convex-web`
  passes all four variants; a generated project's check fails on a story
  with a bad import or a type error, and `bun run test:stories` renders all
  stories in light and dark with axe. Its CI job has not run on GitHub yet.
- convex-web `--i18n` landed on its branch: `check:templates convex-web`
  passes all four variants; a generated `--i18n` project passed both
  journeys (the canonical one in English, one switching to Slovenian and
  keeping it across a reload). Its pairing with `--storybook` is checked
  after both branches merge and the lockfile is regenerated.

- Flags may now add dependencies (one union lockfile per template, pruned at
  generation; pairwise coverage from four flags). `--i18n` for convex-web is
  in progress.

- station's CLI moved from citty to @stricli/core 1.3.0, mirroring the owner's newest
  CLI (no hand-written tree walk left; help is plain text from stricli).
  `bun run check` passes for all three variants; a generated project passed
  the walkthrough (JSON and exit codes, BUSY 11, `logs --follow`, USAGE exit 2
  for an unknown flag, `--fake=yes`, a bad `--passes` and an unknown command).
- station accepted: independent review approved after one repair round; a
  Playwright check of the fake server's page showed the device list, live
  phase and progress during a CLI run, and `?item=` following selection, in
  the dark theme. History scanned for private names before publishing as
  `barisgit/starters`. Its CI has not run on GitHub yet.

- station review round 1 repaired: dev and fake servers restart on edits
  (`bun --watch`) instead of hot-reloading, so a reload can no longer drop the
  per-device lock; the UI kit is cut to what the page uses and the theme is
  dark only; help text is plain; `server stop`'s BUSY carries the contract's
  data; conformance fixtures are removed after the tests (station and
  convex-web). `bun run check` passes for all three variants.
- station template committed (generator token, baseline lint/CI hook, the
  overlay, docs). `bun run check` passes for all three variants; a generated
  station project passed the fake-server CLI walkthrough (JSON results, exit
  codes, BUSY, `logs --follow`, usage errors) and rejected a 601-line file, a
  complexity-16 function and an `any`.
- Review repairs complete: checkout-specific Compose lifecycle, fresh admin keys,
  retry-safe status commands with row pending/error feedback, baseline-owned CI
  and stack job partials, and Playwright-owned servers. `bun run check` passes
  for both variants. Both generated journeys and production builds pass with
  no generated-code drift; desktop/narrow pending, error and success states
  inspected. Pinned-image up/reset/up/setup/journey passed on nondefault ports;
  resetting one of two same-named checkouts preserved the peer's data. Logs
  stream live. Runtime verification also found and fixed Convex dev replacing
  the browser-facing HTTP-actions URL with the container's internal origin.
- Generator, baseline and convex-web (with `--convex-selfhost`) committed.
  `bun run check` passes (both variants generated, installed, checked). A
  fresh generated project passed setup, the pre-commit hook, the journey test
  (CLI local backend and self-hosted), a production build with no generated
  drift, and rejected an `any`, an 80+ line function and a cross-app import.

## Open: choices made here that the owner may want to change

1. **Biome omits `useBlockStatements`** to match the braceless style of
   the owner's projects; the quality-baseline reference lists it.
2. **No quality-baseline suppression script.** A new project has nothing to
   grandfather; Biome already rejects unreasoned and unused suppressions.
   Add the ratchet one of the owner's projects uses when a project adopts
   existing code.

## Settled by the owner

- **The third template is `station`**: a local daemon, an agent-facing CLI, a
  web UI and a native module (napi-rs), extracted from one of the owner's
  tools and generalised. `station` is the final name (chosen over rig and workbench).
- **station's CLI uses @stricli/core** (pinned exactly), mirroring the owner's
  newest CLI: one `buildCommand` per command, flag values parsed with the
  contract's zod schemas, results through a typed context, stricli's errors
  mapped to USAGE JSON and exit 2, a boolean `--x=value` refused before
  stricli runs, examples in an `Examples:` block of `fullDescription`, and
  `outcome.ts` owning JSON output and exit codes. Rejected: trpc-cli
  (superseded before a spike), citty (not strict: exits 1 on usage errors
  and accepts unknown flags and extra arguments, which needed a hand-written
  tree walk), commander (swallows `--opt --flag` as the option's value
  without guards).
- **Confirmed assumptions.** One generator repository with a shared
  baseline plus stack overlays, not separate template repositories; three
  templates (convex-web, sql-web, station); the baseline every project gets
  (pinned Bun, strict TypeScript 7, Biome with the owner's rule set plus the
  quality-baseline limits, pre-commit hook, one `check` reused by CI, a
  GitHub Actions workflow, AGENTS.md, CONTEXT.md, README, reference.json, a
  worktree script, env validation, a logger, one composition root, a sample
  registry, a boundary conformance test, one canonical end-to-end test);
  script name `typecheck`, not `check-types`; exact version pins from the
  owner's existing projects' manifests and lockfiles.
- **convex-web always has Better Auth and Playwright + axe**, with no flag to
  turn them off; i18n and Storybook are flags, PWA and job queues later
  flags.
- **Email and password sign-in** in convex-web, not magic links: it needs no
  mail delivery locally or in the journey test. Email verification stays off
  until a project configures a mail sender.
- **sql-web uses Drizzle** (Elysia, oRPC, Better Auth, Postgres). MikroORM
  comes only as a later flag, when a project needs a unit of work or an
  identity map. Not built yet.
- **The file-header check stays station-only.** station's `scripts/headers.ts`
  (an ownership comment atop every handwritten source file, a 600-line cap
  on Rust files) is not promoted to the baseline.
- **A station call cut off mid-stream exits 4 (`SERVER_UNAVAILABLE`)**, not
  1: a server stop, crash or `bun --watch` restart surfaces as
  `ECONNRESET`, which the CLI maps next to `ECONNREFUSED`; other errors stay
  `ERROR`. An end-to-end test kills the server during a streamed run.
- **Generated projects get a CLAUDE.md** containing only `@AGENTS.md`
  (baseline layer), so Claude Code loads the same rules as other agents
  without a second copy to keep current.
- **Published publicly** as `barisgit/starters`, after a scan of the full
  history and working tree for private names.

- **Flags may add dependencies; one lockfile per template.** (Replaces "flag
  layers may not change dependencies".) A flag layer carries a
  `package.merge.json` for each package it changes. `bun run lock <template>`
  generates the template with every flag on, so its one `bun.lock` covers the
  union. `bun run new` prunes it when a flag is off (`bun install
  --lockfile-only`, which resolves from the lockfile and drops the rest), so
  every generated project has an exact lockfile and passes `--frozen-lockfile`.
  `check:templates` fails a variant whose pruned lockfile holds a package
  entry the template's lockfile lacks. Rejected: one lockfile per variant
  (doubles with each flag) and shipping the union unpruned (Bun accepts a
  missing workspace but not a dependency removed from a present one).
- **Pairwise coverage from four flags.** Below four flags `check:templates`
  generates every combination; from four, a pairwise cover: every two flags
  in all four on/off states (none, all, and for each bit of a flag's index
  the flags with and without it: 2 + 2 * ceil(log2 n) variants). It writes
  `.scratch/check-templates.json` (template, coverage, flags, result, time).

## Settled here

- **convex-web's `--storybook` mirrors the owner's existing projects.**
  Storybook and @storybook/react-vite 10.5.10 with the same Vite, React and
  Tailwind pins as convex-web; `.storybook/main.ts` globs
  `packages/ui/stories`, its Vite config has only React and Tailwind, and
  `scripts/test-stories.ts` (playwright-core 1.62.1, axe-core 4.14.0) renders
  every built story. Stories live in `packages/ui/stories`, beside the
  components, typechecked by the ui package (the flag adds
  `@storybook/react-vite` to its dev dependencies and `stories` to its
  tsconfig); `apps/storybook` may import only `packages/ui`. The generated
  check builds Storybook through `apps/storybook`'s test, which reads the
  built index and requires a `Components/<Name>` story for every component
  the ui package exports: the build fails on a broken import, the ui
  typecheck on a type error. Rendering needs a browser, so it is a CI job
  (`ci-jobs-storybook.yml`, a hook in convex-web's `ci-jobs.yml`), not part of
  `check`. convex-web's tokens follow `prefers-color-scheme`, so there is no
  theme toolbar; the render test switches the browser's colour scheme
  instead.
- **convex-web `--i18n`** mirrors the owner's existing projects: i18next
  26.2.0 and react-i18next 17.0.14 in a `packages/i18n` workspace (per
  namespace JSON, flat keys, an instance per React tree, keys typed from the
  English catalog). The locale is a cookie the root route reads on the
  server, so SSR and `<html lang>` match the reader's choice; the layer
  replaces `__root.tsx`, the page shell and both screens. The generated
  project's docs/decisions.md records the rest.

- **`__PROJECT_ENV__`** is a second placeholder: the project name upper-cased
  with `-` as `_`. Environment variables carry it as a prefix, so two
  generated projects on one machine never read each other's settings.
- **The generator formats what it rewrote.** A substituted name changes line
  lengths and, through `@<name>/` imports, import order, so a file valid for
  one name can fail Biome for another. `bun run new` runs Biome's formatter and
  import sorting (not its linter) on every file a merge or a placeholder
  changed, not only merged JSON.
- **Baseline Biome owns the limits for every template**: 600 lines per file,
  1000 per test file (an override, since cases repeat one shape), 80
  non-blank lines per function, cognitive complexity 15, `noExplicitAny`, and
  `useMaxParams` 4 (stable since Biome 2.2; convex-web passes). No max-depth:
  Biome 2.5.15 has no stable rule for it (`noExcessiveNestedCallbacks` is a
  nursery rule about callbacks), and cognitive complexity already weighs
  nesting. Templates add no second linter.
- **station's headers check is a script** (`scripts/headers.ts`, part of its
  `check`): Biome cannot require a leading comment, and clippy has no
  file-length lint.
- **Stack setup in the baseline check job.** Baseline's check job has a
  column-0 `# include: ci-check-setup.yml` before the install, empty in the
  baseline; station fills it with `rustup toolchain install` (reading its
  `rust-toolchain.toml`) and the Rust cache, so the parallel cargo tasks never
  race to install the toolchain. The starters' own CI installs the same pinned
  toolchain from `templates/station` before `bun run check`. Rust needs rustup
  on the machine; no system libraries.
- **station's CLI skips library typings.** @stricli/core 1.3.0 (the newest)
  ships typings that break `exactOptionalPropertyTypes`
  (`OptionalBooleanFlagParameter` narrows `default` to `undefined`), so
  `apps/cli/tsconfig.json` alone sets `skipLibCheck`. Loosening
  `exactOptionalPropertyTypes` would weaken checks of our own code; the rest of
  station and the baseline keep `skipLibCheck` off.
- **station's fake keeps the Rust path.** `--fake` and the tests replace
  device IO but keep the addon's checksum, so the crate runs on every probe;
  tests and `--fake` therefore need the addon built (`bun run setup`, and
  turbo builds it before tests). The real device source is `crates/devices`,
  which ships no driver: it lists nothing and reads fail with "no driver".
- **station's Rust names carry no project token.** Cargo packages are
  `devices` and `native` (a token would reorder `Cargo.lock` per name and
  break `--locked`); the addon's binary is `__PROJECT__-native`. Cargo
  dependencies are pinned with `=` and `Cargo.lock` is committed.
- **station's lib checks stay on.** `@orpc/shared`'s typings reference the
  optional peer `@opentelemetry/api`, so station pins it as a dev dependency
  instead of turning on `skipLibCheck`.

- **Layers, not copies.** A template is an ordered list of directories under
  `templates/`. A later layer replaces files, `<name>.merge.json` deep-merges
  into `<name>.json`, and `_partials/<file>` fills an `include` line of an
  earlier layer's file. This keeps baseline files (Biome rules, hook, CI,
  AGENTS.md rules) in one place while templates add to them.
- **Flags are layers.** `--<flag>` adds one layer on top. The conformance
  policy of a template with flags is JSON (`test/conformance/policy.json`)
  so a flag adding a workspace extends it with a merge file.
- **Templates are not linted in place.** They hold `__PROJECT__` placeholders
  and are only valid once generated, so the root gates exclude `templates/`
  and `check:templates` runs each generated project's own gates.
- **Convex types without a deployment.** `convex codegen` needs a deployment
  once a component (Better Auth) is installed, so convex-web ships its
  `convex/_generated` and `routeTree.gen.ts`, as the owner's projects commit them.
  `check` therefore needs no Convex account or running service. CI's second
  job regenerates both against an anonymous local deployment and fails on a
  diff, and runs the journey test.
- **Local Convex, no account.** `bun run setup` creates an anonymous local
  deployment (`CONVEX_AGENT_MODE=anonymous`) whose data lives in the
  checkout's `packages/backend/.convex`, so worktrees are isolated; the CLI
  picks free ports when 3210 is taken.
- **Self-hosted isolation.** All Compose commands go through one wrapper using
  the canonical checkout path's SHA-256 prefix as the project suffix. Worktrees
  get separate containers and volumes; simultaneous checkouts still need distinct
  host ports. Reset uses `bun run selfhost:down --volumes`, then up and setup.
  Every up fetches an admin key from the running instance: a cached key cannot
  identify a backend after its data volume is replaced. Old project volumes are
  not deleted or migrated automatically. The web app prefers
  `CONVEX_SITE_URL_SELFHOST`, written by selfhost up: Convex dev overwrites
  `CONVEX_SITE_URL` with the container's internal HTTP-actions origin, which
  breaks auth when host ports differ.
- **Retry-safe row actions.** Item status mutations take a validated target status,
  not a toggle. Rows disable their action while pending and display failures;
  the canonical journey holds and rejects one mutation before retrying it.
- **Journeys own their server.** Playwright never reuses a server on :3000, even
  locally; refusing an occupied port is simpler than verifying checkout identity
  or introducing checkout-specific web origins and auth configuration.
