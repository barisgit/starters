# Storybook: stories for packages/ui, checked with axe in light and dark

A story for every component packages/ui exports, a Storybook app that renders
them without the web app, and a check that renders each story in both colour
schemes and fails on accessibility violations or console errors.

## Layout

```text
packages/ui/stories/                    one <component>.stories.tsx per component
apps/storybook/                         Storybook: React, Vite and Tailwind only
  .storybook/main.ts                      story glob (packages/ui/stories)
  .storybook/preview.tsx, preview.css     page frame; the kit's tokens and Tailwind sources
  .storybook/vite.config.ts               React and Tailwind plugins, nothing else
  test/index.test.ts                      the built index has a story per exported component
  scripts/test-stories.ts                 renders every story in light and dark with axe
  turbo.json                              test and test:stories depend on the build
test/conformance/storybook-conformance.test.ts  import boundaries of Storybook and stories
```

## Commands

| Command | What it does |
|---|---|
| `bun run storybook` | Storybook on http://localhost:6006. |
| `bun run test:stories` | Builds Storybook, renders every story in light and dark in Chromium, fails on WCAG 2.2 A/AA violations or console errors. CI runs it as the `stories` job. |

`bun run check` builds Storybook (the `test` task depends on `build`), so a
story that does not compile fails it. `test:stories` needs Chromium:
`bun run setup` installs it when the project has the convex layer; otherwise
run `bunx playwright-core install chromium` in `apps/storybook`.

## Rules

- Every component packages/ui exports has a story titled
  `Components/<Name>`; `test/index.test.ts` fails when one is missing. A
  compound's parts appear in their root's story and are listed in that
  test's `compoundParts`, so they are not demanded separately.
- A story shows each variant, state (disabled, loading, invalid) and long
  text, using the component's props and token utilities only; it is the
  kit's reference, so a state missing from it goes unreviewed.
- Stories import the kit's own sources (`../src`) and nothing from other
  workspaces; `apps/storybook` imports only packages/ui. Storybook then shows
  the kit alone, without router, Convex or auth, and the conformance test
  keeps it so.
- Themes follow `prefers-color-scheme`, as the apps do, so there is no theme
  toolbar; `test-stories.ts` emulates both schemes. A toolbar would need
  tokens keyed on an attribute and a stored choice in the apps; add both
  together.
- Run `bun run test:stories` after changing packages/ui; contrast failures
  show only in the rendered result.
- Tailwind scans only the kit's `src` by itself: classes used in stories
  compile because `preview.css` adds `@source` for the stories folder.

## The example

1. `packages/ui/stories/button.stories.tsx`: `meta` titled
   `Components/Button` with `satisfies Meta<typeof Button>`; one story each
   for variants, sizes, disabled, loading and as-a-link, with realistic labels.
2. `apps/storybook/.storybook/main.ts` collects it by glob; `preview.tsx`
   frames it on the page background.
3. `apps/storybook/test/index.test.ts` reads `dist/index.json` and finds a
   `Components/Button` story for the `Button` export.
4. `apps/storybook/scripts/test-stories.ts` serves `dist/`, opens each story
   in light and dark with reduced motion, waits for the DOM to settle and
   runs axe.
5. The `stories` CI job installs Chromium and runs `bun run test:stories`.

## Mistakes to avoid

- A new kit component without a story, or a story titled other than
  `Components/<ExportName>`.
- A new compound part export without adding it to `compoundParts`.
- Importing the kit through `@__PROJECT__/ui` inside `packages/ui/stories`
  instead of `../src`, or importing an app's component into a story.
- Adding a router, Convex or auth decorator to `preview.tsx`; a component
  that needs them belongs in the app, not the kit.
- Arbitrary colour values or inline styles in stories to make a state look
  right; fix the component or its tokens.
- Suppressing an axe rule in the script instead of fixing the component.

## Remove

1. Delete `apps/storybook/`, `packages/ui/stories/`,
   `test/conformance/storybook-conformance.test.ts` and
   `docs/layers/storybook.md`.
2. Undo the merges: scripts `storybook` and `test:stories` in `package.json`;
   the `apps/storybook/scripts/**` override in `biome.json`;
   `@storybook/react-vite` and `lucide-react` in `packages/ui/package.json`;
   `stories` and `skipLibCheck` in `packages/ui/tsconfig.json`; the `apps/storybook` entry in
   `test/conformance/policy.json`.
3. Undo the inserts: the "Storybook" section in `README.md`, the `stories`
   job in `.github/workflows/ci.yml` and this layer's line in `AGENTS.md`.
4. Remove `storybook` from `starters.layers` in `package.json`, then `bun
   install` and `bun run check`.
