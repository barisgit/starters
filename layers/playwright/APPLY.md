# Apply playwright by hand

`starters add playwright <dir>` applies what it can. For the rest, start with
`bun-app` and apply `layers/browser-tests/APPLY.md` first. Keep a project's
own edits when merging the files below.

1. Copy `layers/playwright/files/apps/e2e/` into `apps/e2e/`. Replace
   `__PROJECT__` with the project name and `__PROJECT_ENV__` with its
   upper-case, underscore form (`my-app` gives `MY_APP`).
2. Insert the text in `layer.json` above `<!-- starters:readme -->` in
   `README.md` and above `# starters:ci-jobs` in `.github/workflows/ci.yml`
   at the anchor's indentation.
3. Copy `GUIDE.md` to `docs/layers/playwright.md`, link it with its title
   above `<!-- starters:layers -->` in `AGENTS.md` and add `playwright` to
   `layers` in `.starters.json`.
4. Run `bun run setup`, `bun run check` and `bun run test:e2e`.
