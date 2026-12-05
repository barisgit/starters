## Storybook

- **Stories live in `packages/ui/stories`, Storybook in `apps/storybook`.**
  Stories change with the components they show, so they sit in the package
  that owns them and are typechecked with it; the app holds only Storybook's
  configuration and tests, and renders the ui package alone.
- **`bun run check` builds Storybook.** The Storybook test reads the built
  index, so a story that does not compile, or a component without a story,
  fails the check without a browser.
- **Story rendering runs in CI, not in `check`.** `bun run test:stories`
  renders every story in light and dark in Chromium with axe; it needs a
  browser, while `check` needs nothing beyond `bun install`.
- **No theme toolbar.** The tokens follow `prefers-color-scheme`, so the
  stories do too, and the render test switches the browser's colour scheme.
  A toolbar needs tokens keyed on an attribute (`html[data-theme]`) and a
  stored choice in the web app; add both together.
