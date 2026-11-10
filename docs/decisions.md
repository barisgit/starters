# Decisions

## STATUS

Updated as work lands; newest first.

- Generator, baseline and convex-web (with `--convex-selfhost`) committed.
  `bun run check` passes (both variants generated, installed, checked). A
  fresh generated project passed setup, the pre-commit hook, the journey test
  (CLI local backend and self-hosted), a production build with no generated
  drift, and rejected an `any`, an 80+ line function and a cross-app import.
- Next: independent review, then repairs.

## Open: assumptions the owner has not confirmed

These were accepted to start building. Each is reversible, but later templates
build on them, so confirm or correct them.

1. **One generator repository** with a shared baseline plus stack overlays,
   rather than separate template repositories. `bun run new <template> <dir>`
   emits a project; `bun run check` generates every variant and runs its
   install and check.
2. **Three templates are planned**: convex-web (built), sql-web (Elysia, oRPC,
   Better Auth, Postgres; ORM undecided between Drizzle and MikroORM) and
   cli/daemon/library. Only convex-web exists.
3. **The baseline** every project gets: pinned Bun, strict TypeScript 7, Biome
   with a reference project's rule set plus the quality-baseline size and
   complexity limits, a pre-commit hook, one `check` command reused by CI, a
   GitHub Actions workflow, AGENTS.md, CONTEXT.md, README, reference.json, a
   worktree script, env validation, a logger, one composition root, a sample
   registry, a boundary conformance test and one canonical end-to-end test.
4. **convex-web defaults**: Better Auth through @convex-dev/better-auth and
   Playwright + axe are on with no flag to turn them off; i18n, Storybook, PWA
   and job queues are later flags.
5. **Script names**: `typecheck`, not `check-types`.
6. **Exact version pins** taken from a reference project's manifests and bun.lock.

## Open: choices made here that the owner may want to change

7. **No CLAUDE.md in generated projects.** Of the seven recent repositories
   checked, only a reference project (`@AGENTS.md`) and a reference project (a one-line pointer)
   have one, so it is not the convention. Adding it is one baseline file.
8. **Email and password sign-in** in convex-web, not a reference project's magic
   links: it needs no mail delivery locally or in the journey test. Email
   verification is off until the project configures a mail sender.
9. **Biome omits `useBlockStatements`** to match a reference project's braceless
   style; the quality-baseline reference lists it.
10. **No quality-baseline suppression script.** A new project has nothing to
    grandfather; Biome already rejects unreasoned and unused suppressions.
    Add a reference project's ratchet when a project adopts existing code.

## Settled here

- **Layers, not copies.** A template is an ordered list of directories under
  `templates/`. A later layer replaces files, `<name>.merge.json` deep-merges
  into `<name>.json`, and `_partials/<file>` fills an `include` line of an
  earlier layer's file. This keeps baseline files (Biome rules, hook, CI,
  AGENTS.md rules) in one place while templates add to them.
- **Flags are layers.** `--<flag>` adds one layer on top. Flag layers may not
  change dependencies, so one `bun.lock` per template serves every variant;
  `check:templates` installs each variant with `--frozen-lockfile`, which fails
  if a flag breaks this. Revisit when a flag needs dependencies (i18n,
  Storybook): give that template one lockfile per variant.
- **Templates are not linted in place.** They hold `__PROJECT__` placeholders
  and are only valid once generated, so the root gates exclude `templates/`
  and `check:templates` runs each generated project's own gates.
- **Convex types without a deployment.** `convex codegen` needs a deployment
  once a component (Better Auth) is installed, so convex-web ships its
  `convex/_generated` and `routeTree.gen.ts`, as a reference project commits them.
  `check` therefore needs no Convex account or running service. CI's second
  job regenerates both against an anonymous local deployment and fails on a
  diff, and runs the journey test.
- **Local Convex, no account.** `bun run setup` creates an anonymous local
  deployment (`CONVEX_AGENT_MODE=anonymous`) whose data lives in the
  checkout's `packages/backend/.convex`, so worktrees are isolated; the CLI
  picks free ports when 3210 is taken.
