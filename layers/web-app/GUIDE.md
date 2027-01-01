# Web app screens: shell, sign-in, domain rules and journeys

The part of the web app that is the same on every backend: the shell, the
sign-in page, the guarded routes, `packages/domain` and the error
journeys. [browser-tests](browser-tests.md) supplies the Playwright harness.
The backend layer (convex or sql) brings what differs: data and
auth wiring, the Items screen, `errors.ts`, the journeys' server and fault
injection. Its guide covers those.

## Layout

```text
apps/web/
  src/routes/index.tsx           the Items route, signed-in only
  src/routes/sign-in.tsx         the sign-in route, signed-out only
  src/auth/SignInPage.tsx        email and password sign-in and sign-up
  src/shell/                     AppShell, Brand, Account, Page, error and not-found pages
  src/server.ts                  server entry: a client's disconnect mid-request is not logged as a 500
  src/styles.css, tsconfig.json
apps/e2e/                      Playwright journeys against this checkout's stack
  journeys/errors.spec.ts        failed sign-up, sign-out and list refresh
  src/hydrated.ts                wait for hydration before clicking
  src/hosted.ts                  hosted origin and dev/built selection
packages/domain/               pure rules and registries shared by backend and web
test/conformance/              packages/domain import policy and its test
```

These files import what the backend layer provides at fixed paths:
`auth/auth-client.ts` (`authClient`, `signOut`), `auth/session.ts`
(`Viewer`), `shell/errors.ts` and `items/ItemsPage.tsx`; the journeys import
`src/fail-list-refreshes.ts` and Playwright loads `src/servers.ts`.
`server.ts` needs `h3` in `apps/web/package.json`. A difference between backends
goes into one of those files, never a condition here.

## Screens

- Screens use packages/ui components and token utilities only: no raw
  colours, no new stylesheet rules (`src/styles.css` only imports the kit's).
  Re-skin in the kit; replace the placeholder mark in `shell/Brand.tsx`.
- A screen renders inside `Page` (title row, actions); a route with a lone
  form sets `staticData: { column: "narrow" }` (`routes/sign-in.tsx`).
- Every request a screen makes ends in a visible state: a refusal or a
  failed request shows an alert (`role="alert"`) and leaves the action ready
  to retry. Sign-in catches a request that never reaches the server;
  `signOut()` reports failure and the shell shows it; a list whose refresh
  fails keeps its rows under an alert offering a reload
  (`journeys/errors.spec.ts`).
- Sign-in, sign-up and sign-out end in a full page load
  (`window.location.assign`), so the server render sees the new cookie.

## Domain

- `packages/domain` holds rules both sides read: `items.ts` has the status
  registry (`itemStatusIds`, `itemStatuses` with label, badge tone and next
  status) and `parseItemTitle`. A new status is one entry there;
  `items.test.ts` checks the registry.
- It imports no workspace, backend library or React
  (`test/conformance/web-app-conformance.test.ts`), so backend and web both
  load it.

## Playwright

- Journeys start this checkout's stack (`reuseExistingServer: false` on every
  server, a unit test guards it) because a server on :3000 may belong to
  another checkout. `E2E_SERVER=built` runs them against the built server.
- Each journey signs up its own `e2e-<uuid>@example.com` account, so journeys
  run in parallel and need no seed data.
- Wrap the first interaction on a server-rendered page in `hydrated()`; a
  click before hydration hits inert markup.
- Query by role and label, as a user would, and run `expectAccessible` (axe,
  WCAG 2.1 A/AA) after each state change worth checking.
- Inject failures at the network (`page.route`, or the backend's helpers)
  instead of adding test hooks to the app.

## Mistakes to avoid

- A backend check (`if convex`) in these files; put the difference in a file
  the backend layer provides.
- A status `switch` or a second status list instead of reading
  `itemStatuses`.
- Navigating with the router after sign-in; the server render would still
  see the old cookie.
- A request whose failure leaves a button loading or the screen unchanged.

## Remove

Remove it with its backend layer (convex or sql), which deletes `apps/web/`.
Follow [browser-tests](browser-tests.md#remove) to remove `apps/e2e/`. Delete
`packages/domain/`, `test/conformance/web-app-conformance.test.ts` and
`docs/layers/web-app.md`, take the `packages/domain` entry
out of `test/conformance/policy.json`, remove this layer's line in
`AGENTS.md`, and remove `web-app` from
`layers` in `.starters.json`.
