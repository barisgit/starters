# Baseline: Biome, strict TypeScript, pre-commit hook, CI, boundary conformance scan

The quality floor every project shares: one Biome config, one strict
`tsconfig.base.json`, a hook, a CI `check` job and a scan that holds workspace
boundaries. AGENTS.md states the rules; this guide says where they live and how
to extend them.

## Layout

```text
biome.json                     lint + format; every limit and ban (limits: AGENTS.md)
tsconfig.base.json             the one TypeScript config; workspaces extend it
tsconfig.json                  root check of test/ and scripts/ (`tsc` at the root)
.githooks/pre-commit           staged-file lint, then `typecheck` and `test`
.github/workflows/ci.yml       job `check`: install --frozen-lockfile, `bun run check`
scripts/worktree-new.sh        `bun run worktree <branch>`
test/conformance/
  policy.json                  workspace -> allowed imports, plus public surfaces
  policy.ts                    types policy.json as BoundaryPolicy
  scan.ts                      the scan: reads workspaces from package.json, checks imports
  fixture.ts                   scanFixture(policy, files): scan a temp repo for tests
  repo-conformance.test.ts     the repo obeys the policy; each violation kind is caught
openspec/  reference.json  CONTEXT.md  README.md  CLAUDE.md   project docs and conventions
```

Anchors (`starters:layers`, `readme`, `context`, `gitignore`, `ci-setup`,
`ci-jobs`) are the places other layers insert text. Keep them.

## Commands

| Command | What it does |
|---|---|
| `bun run lint` | `biome check --error-on-warnings .`: warnings fail too. |
| `bun run fix` | Format and apply safe fixes. |
| `bun run worktree <branch>` | Isolated checkout in `.worktrees/`, installed; run `bun run setup` there. |

`check`, `typecheck` and `test` come from the root layer, not from here: the
hook and CI call them by name.

## Rules

- Add a lint rule in `biome.json`, never a second linter: one tool means one
  place to read why a line fails. Tests get a 1000-line limit through an
  override; `scripts/**` may use `console` because scripts talk to a terminal.
- `noProcessEnv`, `noConsole`, `noImportCycles` and `noUndeclaredDependencies`
  are errors: configuration enters through each deployable's env module, output
  through its logger, and a package imports only what its own `package.json`
  declares.
- Do not weaken `tsconfig.base.json`. `erasableSyntaxOnly` means no enums,
  namespaces or parameter properties (Bun and Node strip types, they do not
  transform them); `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`
  make absence explicit. A workspace's tsconfig extends the base and adds only
  `types`, `lib`, `include` or `jsx`. `skipLibCheck: false` stays unless a
  dependency's typings are broken (then one workspace opts out, with a comment).
- Every workspace appears in `test/conformance/policy.json` under `imports`,
  even with an empty list: the scan reports an unlisted workspace, so a new one
  cannot skip the boundary check. Apps never import apps; packages never import
  apps.
- `surfaces` narrows what other workspaces may import from one workspace: path
  prefixes relative to it, matched against the import (`@x/core/router` is
  `router`; a relative import into `src/...` is not a surface). A workspace
  without an entry exposes everything. Expose modules through the package's
  `exports` and list the same names here.
- A layer extends the policy with its own `policy.merge.json` and tests its
  own boundaries in its own `*-conformance.test.ts`, using `scanFixture`;
  `repo-conformance.test.ts` stays generic.
- The hook is installed by `bun install` (`prepare` sets `core.hooksPath`);
  `--no-verify` skips what CI will fail anyway. It runs `typecheck` and `test`
  through the task runner's cache, so unchanged workspaces cost nothing.
- CI has one `check` job that runs the same `bun run check` as a developer,
  once per change: on pull requests and on pushes to `main`. A push to a
  branch with an open pull request would otherwise run it twice.
  Other layers add toolchain steps at `ci-setup` and extra jobs at `ci-jobs`;
  do not fork the job into a second pipeline that drifts from `check`.

## The example

The boundary scan is the example. `policy.json` maps each workspace to its
allowed imports. `scan.ts` finds workspaces from the root `package.json`
`workspaces` globs, reads every source file outside tool and output
directories, extracts import specifiers (comments skipped), resolves each to a
workspace path and returns `unlisted_workspace`, `workspace_import` or
`private_path` violations. `repo-conformance.test.ts` runs it on this repo
(`[]` expected) and on a sample policy through `scanFixture`, one case per
violation kind. To forbid a new crossing: change `policy.json`, then add a
case to the test that holds it.

## Mistakes to avoid

- Raising a Biome limit or adding a suppression to make `check` pass; split
  the code instead.
- Adding a workspace without a `policy.json` entry, or granting
  `imports` to silence a violation instead of moving the code.
- Listing a surface prefix that is a prefix of another file name (`native`
  also matches `native-extra`); use the exact module name.
- Reading `process.env` or `Bun.env` outside an env module, or `console.log`
  in app code.
- Hand-editing a `*.gen.ts` file: Biome skips them, so nothing flags it;
  regenerate instead.
- Putting anchors inside JSON: they exist only in text files; JSON is changed
  through `*.merge.json`.

## Remove

Baseline is required by every other layer and is not removed on its own. To
drop it from a project that has no other layers: delete the files listed under
Layout, the `lint`, `fix`, `worktree`, `prepare` scripts and the three
devDependencies (`@biomejs/biome`, `@types/bun`, `typescript`) from
`package.json`, `core.hooksPath` from the git config, and the `layers` line
for it in AGENTS.md.
