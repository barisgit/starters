# Apply the Base UI kit by hand

On a moon project, apply `layers/moon-bun/APPLY.md` first: it makes
`apps/*` and `packages/*` moon projects with Bun tasks. Turbo projects have
that already.

1. Copy `layers/web/files/packages/ui` to `packages/ui` (replace `__PROJECT__`
   with the project name). If the project already has a `packages/ui`, keep it
   and move its screens onto the kit's components one at a time instead.
2. Merge `layers/web/files/biome.merge.json` into `biome.json`
   (`css.parser.tailwindDirectives: true`) and
   `layers/web/files/test/conformance/policy.merge.json` into
   `test/conformance/policy.json` (`"packages/ui": []`).
3. In each app that renders the kit: add `"@__PROJECT__/ui": "workspace:*"` to
   its dependencies, allow `packages/ui` in its `policy.json` imports, and start
   its stylesheet with `@import "@__PROJECT__/ui/styles.css";` and
   `@source "./";`.
4. `bun install`, `bun run fix` (formats and sorts imports in what you copied or merged), then the project's gate (`bun run check`, or `moon run :check` on moon).
