# Playwright: probe simulated devices in Chromium

`bun run test:e2e` starts `bun run fake` and drives the page through the
real server. With `local-server` this also builds and exercises the native
addon. Never point the journey at real devices.

`apps/e2e/journeys/probe.spec.ts` probes `dev-1`, checks the Passed heading
and the matching payload in the run log, then probes `dev-3` to check the
Failed state. The latter is deliberate. Both outcomes and the initial page
get [axe checks](browser-tests.md). CI runs the same journey in its `e2e` job.

Stop any server on port 8089 first, or set `__PROJECT_ENV___PORT` to a free
port when invoking `bun run test:e2e`. The test server uses its own lock in
`.cache/playwright/server`, so a dev server on another port can stay up.
Don't use `0`: the browser needs the address
before the server starts. Don't use fixed sleeps to wait for a probe; assert
on the visible result so Playwright can wait for it.

## Remove

Remove the `e2e` job from `.github/workflows/ci.yml`, the Browser journey
section from `README.md`, this guide and its `AGENTS.md` line, and
`playwright` from `.starters.json`. Follow [browser-tests](browser-tests.md#remove)
to remove `apps/e2e/` and its wiring, then run `bun run check`.
