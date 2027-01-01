# Apply browser-tests by hand

Apply this part before `web-app` or `playwright`, on a `turbo` project with
`web`. Paths below are relative to `layers/browser-tests/files` and the
project root. Replace `__PROJECT__` with the project's package name.

1. Copy `apps/e2e/` and `test/conformance/browser-tests-conformance.test.ts`,
   merging any existing files by hand.
2. Merge `package.merge.json` into `package.json` for `test:e2e` and
   `test/conformance/policy.merge.json` into `test/conformance/policy.json`
   for the `apps/e2e` imports.
3. Add `playwright-report/` and `test-results/` above `# starters:gitignore`
   in `.gitignore`. Copy `GUIDE.md` to `docs/layers/browser-tests.md`, link
   it above `<!-- starters:layers -->` in `AGENTS.md` with the guide's title
   and add `browser-tests` to `layers` in `.starters.json`.
4. Continue with the app layer. It supplies the journeys and
   `apps/e2e/src/servers.ts` before the project can pass its gate.
