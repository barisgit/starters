### Self-hosted Convex (instead of the CLI's local backend)

Needs Docker. Instead of the first `bun run setup`:

```sh
bun run selfhost:up   # starts backend + dashboard, points packages/backend/.env.local at them
bun run setup         # sets the auth variables and pushes the functions
bun run dev
```

`selfhost:up` takes `CONVEX_SELFHOST_PORT` (default 3210; the HTTP-actions
site uses the next port) and `CONVEX_SELFHOST_DASHBOARD_PORT` (default 6791)
when those are taken. Use different ports for concurrently running checkouts.
It prints the dashboard URL; the dashboard asks for the
admin key in `packages/backend/.env.local`, refreshed from the running backend
on every startup, including after a reset. `CONVEX_SITE_URL_SELFHOST` keeps
the host-published HTTP-actions URL for the web app even when Convex dev
rewrites `CONVEX_SITE_URL` to the container's internal origin.

All lifecycle commands use `scripts/selfhost-compose.ts`, which hashes the
canonical checkout path into the Compose project name. Worktrees have separate
containers and data volumes. `bun run selfhost:logs` follows the backend logs;
`bun run selfhost:down` stops the containers and keeps the data. To delete only
this checkout's data and create a fresh instance:

```sh
bun run selfhost:down --volumes  # destructive: deletes this checkout's data
bun run selfhost:up
bun run setup
```

Keep the checkout at the same path to keep its Compose identity (symlink aliases
resolve to the same path). Moving it selects a new volume. Projects generated
before checkout isolation used `__PROJECT__-convex`; their old volume is left
untouched. Back it up and migrate deliberately if adopting this script; do not
reset the old project unless you mean to delete that data.
