# starters

Generates new projects with the primitives they otherwise get months later:
strict TypeScript, Biome, a pre-commit hook, one `check` command that CI runs,
env validation, a logger, a registry, a boundary conformance test and one
end-to-end test of a real path.

```sh
bun install
bun run new convex-web ../my-app          # name defaults to the directory name
bun run new convex-web ../my-app --convex-selfhost --name my-app
bun run new --help                        # templates and flags
```

Then follow the generated project's README (`bun run setup`, `bun run dev`).
`bun run check` here, and station projects, need rustup; the Rust toolchain
is pinned by station's `rust-toolchain.toml` and installs on first use.

| Template | What it is |
|---|---|
| `convex-web` | Turbo monorepo: TanStack Start web app, Convex backend with Better Auth, Radix + Tailwind 4 UI package, Playwright + axe journeys, Vercel config. Flags: `--convex-selfhost` adds a Docker Compose self-hosted Convex; `--i18n` adds English and Slovenian copy (i18next) with a locale switcher; `--storybook` adds Storybook with a story per UI component, built by `check` and rendered with axe in CI. |
| `station` | Turbo + Bun monorepo for tools that own local devices: a server (Bun.serve page + oRPC) as the only process touching devices, an agent CLI (stricli, JSON output, fixed exit codes), a Base UI page, and a Rust crate behind a napi-rs addon. Needs rustup. |

convex-web always includes Better Auth and Playwright + axe. Planned: a
`sql-web` template (Elysia, oRPC, Better Auth, Drizzle on Postgres) and
convex-web flags for a PWA and job queues.

## Commands

| Command | What it does |
|---|---|
| `bun run check` | Lint, typecheck and unit tests here, then every template variant generated into a temp dir with its own `bun install --frozen-lockfile` and `bun run check`. CI runs this. |
| `bun run check:templates [template...]` | Only the template part, optionally for some templates. Writes `.scratch/check-templates.json`; a failing variant's directory is kept and printed. |
| `bun run lock <template>` | Refreshes `templates/<template>/bun.lock`, which covers every flag, after its or a flag layer's manifests change. |
| `bun run fix` | Formats and applies safe lint fixes. |

See [AGENTS.md](AGENTS.md) for the layout and how to add a template or flag.
