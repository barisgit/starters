# SQL web app: TanStack Start, oRPC, Better Auth, Postgres, Playwright

A TanStack Start (React 19) web app whose server serves an oRPC API and
Better Auth (email and password) from the same origin, on Postgres through
`packages/db` (the `drizzle` layer). Local Postgres runs in Docker, one
container per checkout. Items is the finished example feature: every new
feature copies its shape.

## Layout

```text
apps/web/                      TanStack Start app and its server
  src/router.tsx                 composition root: query client, router context
  src/orpc.ts                    the oRPC client: in-process on the server, /api/rpc in the browser
  src/routes/                    file routes; routeTree.gen.ts is generated and committed
  src/routes/__root.tsx          viewer from the session cookie, document, shell
  src/routes/api/auth/$.ts       /api/auth/*: Better Auth
  src/routes/api/rpc/$.ts        /api/rpc/*: the oRPC API
  src/auth/                      auth client, viewer (session.ts), sign-in page
  src/items/ItemsPage.tsx        the Items screen
  src/shell/                     AppShell, Brand, Account, Page, error and not-found pages, errors.ts
apps/e2e/                      Playwright journeys against this checkout's stack
  journeys/items.spec.ts         the canonical journey
  journeys/errors.spec.ts        failed sign-up, sign-out and list refresh
  src/hydrated.ts                wait for hydration before clicking
  src/accessible.ts              axe, WCAG 2.1 A/AA
  src/fail-*.ts                  fault injection on the API routes
packages/contract/             the API: procedures, Zod schemas, declared errors; zod, oRPC contract and domain only
packages/api/                  the server: implements the contract, builds Better Auth
  src/server.ts                  composition root: env, database, auth, logger, handlers (`./server`)
  src/router.ts                  procedures; the session middleware
  src/handlers.ts                the API over HTTP (CSRF check) and in-process; fault logging
  src/auth.ts                    Better Auth options, its HTTP handler and log bridge
  src/env.ts                     the server's only environment reader
  test/router.test.ts            the API in-process and over HTTP on PGlite, real sessions
packages/domain/               pure rules and registries shared by API and web
postgres/compose.yml           the local Postgres service
scripts/postgres-up.ts         start this checkout's Postgres, write .env.local
scripts/postgres-compose.ts    docker compose with this checkout's project name
test/conformance/              policy entries for these workspaces and their test
```

## Commands

| Command | What it does |
|---|---|
| `bun run setup` | Install, start Postgres, write `.env.local`, apply migrations, install Playwright's Chromium. Safe to rerun. |
| `bun run dev` | The web app and API on http://localhost:3000. |
| `bun run test:e2e` | Journeys with axe; starts its own web server and fails if :3000 is taken. Needs `bun run setup`. |
| `E2E_SERVER=built bun run test:e2e` | The same journeys against the built server (`bun run build` first) with `.env.local`. CI runs both. |
| `bun run postgres:up` / `postgres:down` / `postgres:logs` | Start, stop (`--volumes` deletes the data) or tail this checkout's Postgres. |

`bun run check` needs no database or network: API and store tests run on
PGlite.

## Local Postgres

- `scripts/postgres-up.ts` starts the database: it runs Compose with the
  project `__PROJECT__-postgres-<hash of the checkout path>`, publishes on
  `127.0.0.1` at a port from the same hash (override with
  `__PROJECT_ENV___POSTGRES_PORT`), waits for the health check and writes
  `.env.local`. `postgres:down` and `postgres:logs` go through
  `scripts/postgres-compose.ts`, which derives the same project name. Reason:
  worktrees and checkouts each get their own data and port, so none migrates
  or tests another's database.
- `.env.local` (root, ignored by git) holds `DATABASE_URL`, `SITE_URL` and
  `BETTER_AUTH_SECRET`. `DATABASE_URL` follows the port on every run; the
  others are written once and kept, so sessions survive a rerun. The web
  app's `dev` script loads it with `bun --env-file`.
- `bun run setup` runs `//#postgres:up`, then `@__PROJECT__/db#setup`
  (migrate) after it (`turbo.json`). Migrations never run when the server
  starts; deployed, run them before the release (README, Deploy).

## oRPC

- The contract is the API: inputs, outputs and errors live in
  `packages/contract`, the server implements it with `implement(contract)`
  (`router.ts`), the web app calls it through a
  `ContractRouterClient<Contract>` (`orpc.ts`). A change there is a compile
  error on whichever side is stale.
- The contract imports only zod, `@orpc/contract` and `packages/domain`
  (`test/conformance/sql-conformance.test.ts`), so the browser can load it.
  Constants both sides need, such as `rpcPath`, live there too.
- Every procedure starts from `procedure` (carrying `baseErrors`) and runs
  behind the router's session middleware, which refuses signed-out calls
  with UNAUTHORIZED and hands the handler `context.userId` and a logger bound
  to it. A deliberately public procedure needs its own `implement` chain
  without that middleware.
- A refusal the user should read is a declared error with a message written
  for them (`INVALID_TITLE`, `NOT_FOUND`), thrown with `errors.X()`. The web
  app shows only declared errors (`shell/errors.ts`); anything else shows a
  generic message. Both ways in (`handlers.ts`) log faults only: an error
  that is not an `ORPCError`, or one with status 500 and up. Refusals are
  the caller's to handle and are not logged.
- Every call over HTTP carries the header `SimpleCsrfProtectionLinkPlugin`
  adds (`orpc.ts`), and the handler refuses calls without it with 403.
  Reason: another site can post a form to `/api/rpc` and the browser sends
  the session cookie with it, but it cannot add a header. A new HTTP client
  needs the same link plugin.
- Another user's record is NOT_FOUND, like a missing one, so ids reveal
  nothing; the stores scope by owner in SQL, so the handler only maps null.
- Calls a user can repeat take the target state (`setStatus` with `status`),
  not a toggle, so a retry after a lost response is safe.
- `src/orpc.ts` is isomorphic: during the server render it calls the router
  in-process with the request's cookie (no HTTP hop); in the browser it posts
  to `/api/rpc`. Screens use `orpc.x.y.queryOptions()` with
  `useSuspenseQuery`, and `orpc.x.y.mutationOptions()` with `useMutation`;
  the server render's data is handed to the browser
  (`@tanstack/react-router-ssr-query`).
- The build bundles every server dependency, React included
  (`vite.config.ts`): left external, CommonJS code from packages the app
  does not list (Base UI's `use-sync-external-store`) loads a second React
  and every signed-in render fails with "Invalid hook call". The e2e job
  runs the journeys on the built server to catch that.
- Browser code imports `@__PROJECT__/api/server` only inside a server
  function or the server branch of `createIsomorphicFn`; any other value
  import from it pulls Postgres into the client bundle.

## Better Auth

- Better Auth runs in the web app's server (`packages/api/src/auth.ts`,
  `better-auth/minimal`) and stores users, sessions and accounts in Postgres
  through `packages/db`'s `database.auth`. `routes/api/auth/$.ts` serves it
  at `/api/auth/*`, so the session cookie is first-party.
- The API knows a user by `session.user.id`; store that as the owner
  (`owner_id`), not an email.
- The root route's `beforeLoad` reads the viewer on the server
  (`auth/session.ts`, a server function) and puts `isAuthenticated` and
  `viewer` in the router context; route guards read
  `context.isAuthenticated` (`routes/index.tsx`, `routes/sign-in.tsx`).
- Sign-in, sign-up and sign-out end in a full page load
  (`window.location.assign`), so the server render sees the new cookie.
- `tanstackStartCookies()` is the last plugin (`auth.ts`): reading the
  session inside a request renews it once a day, and the plugin puts the
  renewed cookie on the response. Without it the cookie expires after seven
  days however active the user is. Plugins added later go before it.
- Better Auth's lines go through the project's logger (`logger.log` in
  `auth.ts`), and a fault in an auth request leaves Better Auth
  (`onAPIError.throw`) for `createAuthHandler` to log. Both log only the
  bottom of an error's cause chain: a failed query's error holds its
  parameters (emails, session tokens).
- `SITE_URL` is Better Auth's base URL and trusted origin; set it to the
  public origin when deployed. `BETTER_AUTH_SECRET` signs sessions; rotating
  it signs everyone out.
- Email verification is off because no mail sender is configured. Add a
  sender and `requireEmailVerification: true` in `auth.ts` before real users
  sign up. A plugin's tables go in `packages/db` (schema, `authTables`,
  migration); its client plugin goes in `auth/auth-client.ts`.

## Web app

- Screens use packages/ui components and token utilities only: no raw
  colours, no new stylesheet rules (`src/styles.css` only imports the kit's).
  Re-skin in the kit; replace the placeholder mark in `shell/Brand.tsx`.
- A screen renders inside `Page` (title row, actions); a route with a lone
  form sets `staticData: { column: "narrow" }` (`routes/sign-in.tsx`).
- Data: `useSuspenseQuery(orpc.items.list.queryOptions())` under a
  `Suspense` with a loading message. Writes: `useMutation` whose `onSuccess`
  returns the list's invalidation, so the row stays pending until the list
  shows the change; the row shows `errorMessage(mutation.error)` and leaves
  the action to retry (`ItemsPage.tsx`).
- Every request a screen makes ends in a visible state: a refusal or a
  failed request shows an alert (`role="alert"`) and leaves the action ready
  to retry. Sign-in catches a request that never reaches the server;
  `signOut()` reports failure and the shell shows it; a list whose refresh
  fails keeps its rows under an alert offering a reload
  (`journeys/errors.spec.ts`).

## Playwright

- Journeys start this checkout's web server (`reuseExistingServer: false`, a
  unit test guards it) because a server on :3000 may belong to another
  checkout. They use the checkout's Postgres, so run `bun run setup` first.
- Each journey signs up its own `e2e-<uuid>@example.com` account, so journeys
  run in parallel and need no seed data.
- Wrap the first interaction on a server-rendered page in `hydrated()`; a
  click before hydration hits inert markup.
- Query by role and label, as a user would, and run axe (WCAG 2.1 A/AA) after
  each state change worth checking.
- Inject failures at the API route with `page.route`
  (`fail-next-status-change.ts` answers one `setStatus` with an undeclared
  error whose message holds internals; `fail-list-refreshes.ts` fails the
  list after an add) instead of adding test hooks to the app.

## The example: Items

1. `packages/domain/src/items.ts`: the status registry (`itemStatusIds`,
   `itemStatuses` with label, badge tone and next status) and
   `parseItemTitle`. A new status is one entry here.
2. `packages/db`: the `items` table, its migration and `ItemStore` (see the
   drizzle guide).
3. `packages/contract/src/contract.ts`: `Item` (status from the registry) and
   `items.list`, `items.create` (INVALID_TITLE), `items.setStatus`
   (NOT_FOUND).
4. `packages/api/src/router.ts`: the handlers. `create` parses the title and
   throws its reason as INVALID_TITLE; every output is parsed with `Item`, so
   a stored status outside the registry fails loudly.
   `test/router.test.ts`: isolation between users, signed-out refusal, title
   validation, owner-only and idempotent status changes.
5. `apps/web/src/items/ItemsPage.tsx`: form, list and row; each row disables
   its action while pending and shows the error with the action left to
   retry; `routes/index.tsx` guards it and sets the title.
6. `apps/e2e/journeys/items.spec.ts`: sign up, add, a failed then retried
   status change, sign out and back in, axe at each step.

A new feature adds the same pieces: registry and rules, table and store with
migration, contract, handlers and their test, screen and route, journey step.

## Mistakes to avoid

- Importing `packages/api` from anywhere but `apps/web`, or a path other than
  `@__PROJECT__/api/server`; conformance rejects it.
- A procedure that reads `context.headers` or the session itself instead of
  `context.userId`.
- Throwing `new Error("...")` or an undeclared `ORPCError` for a refusal the
  user should read; it shows as the generic message.
- Showing `error.message` of an arbitrary error; use `errorMessage`.
- A status `switch` or a second status list in web or API code instead of
  reading `itemStatuses`.
- Committing a route change without the regenerated `routeTree.gen.ts`
  (`bun run dev` or `bun run build` writes it); CI's e2e job fails on a diff.
- Navigating with the router after sign-in; the server render would still
  see the old cookie.
- Running `bun run test:e2e` while `bun run dev` holds :3000: it fails by
  design; stop the dev server.
- Ignoring Vite's "new dependencies optimized" after an upgrade; add the
  modules to `optimizeDeps.include` in `vite.config.ts`, or the first journey
  on a fresh checkout fails.
- Putting `DATABASE_URL` in a committed file, or reading `process.env`
  outside `packages/api/src/env.ts`.

## Remove

Removing this layer leaves `drizzle` (packages/db) in place; remove it after
if nothing else uses it.

1. Delete `apps/web/`, `apps/e2e/`, `packages/api/`, `packages/contract/`,
   `packages/domain/`, `postgres/`, `scripts/postgres-up.ts`,
   `scripts/postgres-compose.ts`, `test/conformance/sql-conformance.test.ts`
   and `docs/layers/sql.md`. Stop the database first with
   `bun run postgres:down --volumes` if its data can go.
2. Undo the merges: in `package.json` the scripts `postgres:up`,
   `postgres:down`, `postgres:logs`, `test:e2e` and the
   `@opentelemetry/api` devDependency; in `packages/db/package.json` the
   `setup` script; in `biome.json` the `!!**/routeTree.gen.ts` entry and the
   `packages/api/src/log.ts` override; in `turbo.json` the `build` task's
   `env` and `.output/**` output and the `//#postgres:up` and
   `@__PROJECT__/db#setup` tasks; in `test/conformance/policy.json` the
   `apps/web`, `apps/e2e`, `packages/api`, `packages/contract` and
   `packages/domain` entries and the `packages/api` surface.
3. Undo the inserts: the "Run the web app" section in `README.md`, the User,
   Item and Item status entries in `CONTEXT.md`, the five `.gitignore` lines
   from `.output/` to `test-results/`, the `e2e` job in
   `.github/workflows/ci.yml`, and this layer's line in `AGENTS.md`.
4. Remove `sql` from `starters.layers` in `package.json`, delete
   `.env.local`, then `bun install` and `bun run check`.
