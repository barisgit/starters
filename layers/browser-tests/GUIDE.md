# Browser tests: Playwright and axe

`apps/e2e` tests the running app as a user would. It imports no other
workspace. `playwright.config.ts` runs `journeys/*.spec.ts` in Chromium and
keeps a trace on failure. `src/servers.ts` comes from the app's layer and
supplies the origin and server commands, run from the project root.

- Run `bun run setup` once to install Chromium, then `bun run test:e2e`.
  Stop the dev server first: a process on the same port may serve a different
  checkout. `src/playwright-config.test.ts` guards against reusing it.
- Query by role and label. After a meaningful state change, call
  `expectAccessible(page)` from `src/accessible.ts` to check WCAG 2.1 A/AA
  with axe. Check the visible outcome too: axe cannot tell whether a probe
  or a sign-up worked.
- Journeys run in parallel. Give each its own data rather than depending on
  another test's state. Don't replace the app's API with a mock for a happy
  path: the journey should catch a broken connection.

## Remove

Remove the layer supplying the journeys first. Delete `apps/e2e/`, the root
`test:e2e` script, `playwright-report/` and `test-results/` from `.gitignore`,
`test/conformance/browser-tests-conformance.test.ts` and the `apps/e2e`
entry in `test/conformance/policy.json`. Delete this guide and its `AGENTS.md`
line, remove `browser-tests` from `.starters.json` and run `bun install`.
