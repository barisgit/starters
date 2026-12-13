# Self-hosted Convex: Docker Compose backend and dashboard per checkout

Runs the Convex backend and dashboard in Docker instead of the Convex CLI's
local backend, isolated per checkout, with the dashboard on a local port.
`bun run setup` and `bun run dev` work unchanged against it.

## Layout

```text
convex-selfhost/compose.yml    backend and dashboard images, pinned by digest; ports on 127.0.0.1
scripts/selfhost-compose.ts    the one Compose entry point: per-checkout project name and ports
scripts/selfhost-up.ts         starts the stack, writes its URLs and admin key to packages/backend/.env.local
apps/web/src/env.ts, vite-env.d.ts       replace the convex layer's: the host's HTTP-actions URL
packages/backend/scripts/deployment.ts   replaces the convex layer's: setup knows a self-hosted deployment
```

## Commands

| Command | What it does |
|---|---|
| `bun run selfhost:up` | Start backend and dashboard, wait for health, write `.env.local`, print the URLs. Run it before `bun run setup`. |
| `bun run selfhost:logs` | Follow the backend's logs. |
| `bun run selfhost:down` | Stop the containers; data stays. `--volumes` also deletes this checkout's data. |

`CONVEX_SELFHOST_PORT` (default 3210; HTTP actions on the next port) and
`CONVEX_SELFHOST_DASHBOARD_PORT` (default 6791) move the ports, for example
for a second checkout running at the same time.

## Rules

- Run Compose only through `scripts/selfhost-compose.ts`. It names the
  project `__PROJECT__-convex-<hash of the checkout path>`, so worktrees get
  separate containers and volumes; plain `docker compose` would act on a
  different project.
- Keep the checkout at one path: moving it changes the hash and selects a new
  empty volume (symlinks resolve to the same path).
- `CONVEX_SITE_ORIGIN` in `compose.yml` stays the container's internal
  `http://127.0.0.1:3211`: Better Auth's token issuer and the JWKS URL the
  backend fetches from itself use it, whatever the host port is.
- The web app reads the host's HTTP-actions URL from
  `CONVEX_SITE_URL_SELFHOST`, because Convex dev rewrites `CONVEX_SITE_URL`
  to the internal origin (`apps/web/src/env.ts` prefers the former).
- `selfhost-up.ts` owns the `CONVEX_SELF_HOSTED_*`, `CONVEX_URL`,
  `CONVEX_SITE_URL` and `CONVEX_SITE_URL_SELFHOST` lines of `.env.local` and
  removes `CONVEX_DEPLOYMENT`, since the CLI refuses both; it keeps other
  lines and refreshes the admin key on every start.
- Ports bind to 127.0.0.1 only; the stack is for development, not a
  deployment.
- Raise the backend and dashboard image digests together; they are released
  as a pair.

## The example

1. `bun run selfhost:up`: `selfhost-compose.ts` validates the ports and runs
   `up -d --wait` on `compose.yml`; the dashboard starts once the backend's
   `/version` health check passes.
2. `selfhost-up.ts` runs `generate_admin_key.sh` in the backend container and
   writes the URLs and key to `packages/backend/.env.local`.
3. `bun run setup`: `packages/backend/scripts/setup.ts`, through this
   layer's `deployment.ts`, sees `CONVEX_SELF_HOSTED_URL`, skips creating a
   local deployment, sets
   `SITE_URL` and `BETTER_AUTH_SECRET` and pushes the functions (a
   self-hosted backend takes a push at any time).
4. `bun run dev`: Convex dev pushes to the container; Vite reads the same
   `.env.local`. The dashboard (default http://127.0.0.1:6791) asks for the
   admin key from `.env.local`.

## Mistakes to avoid

- `bun run selfhost:down --volumes` to fix a problem; it deletes the data.
  Read `bun run selfhost:logs` first.
- Copying an admin key into another checkout or a committed file; it is per
  instance and `.env.local` is ignored.
- Switching back to the CLI's local backend while `.env.local` still holds
  `CONVEX_SITE_URL_SELFHOST`; the web app keeps using the old site URL.
  Remove every line `selfhost-up.ts` writes, then `bun run setup`.
- Exposing the ports beyond 127.0.0.1.
- Moving the checkout and assuming the data moved with it.

## Remove

1. Stop the stack (`bun run selfhost:down`, adding `--volumes` only to
   delete the data).
2. Delete `convex-selfhost/`, `scripts/selfhost-compose.ts`,
   `scripts/selfhost-up.ts` and `docs/layers/convex-selfhost.md`.
3. Delete the lines `selfhost-up.ts` wrote to `packages/backend/.env.local`,
   then `bun run setup` to create the CLI's local deployment.
4. Undo the merge: scripts `selfhost:up`, `selfhost:down`, `selfhost:logs` in
   `package.json`.
5. Restore `apps/web/src/env.ts`, `apps/web/src/vite-env.d.ts` and
   `packages/backend/scripts/deployment.ts` from the convex layer.
6. Undo the inserts: the "Self-hosted Convex" section in `README.md` and this
   layer's line in `AGENTS.md`. Remove `convex-selfhost` from
   `starters.layers` in `package.json`, then `bun run check`.
