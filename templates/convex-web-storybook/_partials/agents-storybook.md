## Storybook

```text
packages/ui/stories/   one *.stories.tsx per component, beside the package it documents
apps/storybook/        Storybook (React + Vite + Tailwind only; no router, Convex or auth)
  .storybook/            main.ts (story glob), preview.tsx (page frame), preview.css (tokens)
  test/                  the built index has a story for every packages/ui component
  scripts/test-stories.ts  renders every story in light and dark with axe
```

| Command | What it does |
|---|---|
| `bun run storybook` | Storybook on http://localhost:6006. |
| `bun run test:stories` | Builds Storybook, renders every story in light and dark in Chromium and fails on axe (WCAG A/AA) violations or console errors. Needs the browser from `bun run setup`; CI runs it. |

- Every component `packages/ui` exports has a story titled
  `Components/<Name>` (a compound's parts, such as `MenuItem`, appear in
  `Components/Menu`); `bun run check` builds Storybook and fails when one is
  missing or a story does not compile.
- Stories show each variant, state (disabled, loading, invalid) and long text,
  using the components' props and token utilities only.
- Themes follow the system colour scheme as in the web app; switch the
  browser or system theme to review dark, and run `bun run test:stories`
  after changing `packages/ui`. A theme toolbar would need tokens keyed on an
  attribute (`html[data-theme]`) and a stored choice in the web app; add
  both together.
- `apps/storybook` imports `packages/ui` and no other workspace; stories
  import the ui package's own sources (`../src`).
