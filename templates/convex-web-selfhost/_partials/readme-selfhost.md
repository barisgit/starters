### Self-hosted Convex (instead of the CLI's local backend)

Needs Docker. Instead of the first `bun run setup`:

```sh
bun run selfhost:up   # starts backend + dashboard, points packages/backend/.env.local at them
bun run setup         # sets the auth variables and pushes the functions
bun run dev
```

`selfhost:up` takes `CONVEX_SELFHOST_PORT` (default 3210; the HTTP-actions
site uses the next port) and `CONVEX_SELFHOST_DASHBOARD_PORT` (default 6791)
when those are taken. It prints the dashboard URL; the dashboard asks for the
admin key in `packages/backend/.env.local`. `bun run selfhost:down` stops the
containers and keeps the data volume; `docker compose -f
convex-selfhost/compose.yml down -v` deletes the data.
