# Apply storybook by hand

`bun run add storybook <dir>` does every step it can and lists the rest.
Paths are relative to `layers/storybook/files` and the project root; when
copying by hand, replace `__PROJECT__` with the project's package name. The
layer requires `web` (packages/ui).

1. Copy the files the project lacks: `apps/storybook/` (including
   `.storybook/`), `packages/ui/stories/` and
   `test/conformance/storybook-conformance.test.ts`. Copy `GUIDE.md` to
   `docs/layers/storybook.md`.
2. Match the stories to the project's kit: delete stories for components
   packages/ui does not export, write one for each exported component that
   has none, and list compound parts in `compoundParts` in
   `apps/storybook/test/index.test.ts`.
3. Apply the JSON merges:
   - `package.merge.json` into `package.json`: scripts `setup`
     (`bun install && turbo run setup`, which runs `apps/storybook`'s), `storybook`,
     `test:stories`.
   - `biome.merge.json` into `biome.json`: console allowed in
     `apps/storybook/scripts/**`.
   - `packages/ui/package.merge.json` into `packages/ui/package.json`:
     dev dependencies `@storybook/react-vite` and `lucide-react` (stories use icons).
   - `packages/ui/tsconfig.merge.json` into `packages/ui/tsconfig.json`:
     `stories` in `include`, and `skipLibCheck` (Storybook's typings break `exactOptionalPropertyTypes`). A tsconfig with comments is not plain JSON and
     is reported; add the entry by hand.
   - `test/conformance/policy.merge.json` into
     `test/conformance/policy.json`: `apps/storybook` may import
     `packages/ui`.
4. Apply the inserts from `layer.json`, each directly above its anchor line:
   - `README.md` above `<!-- starters:readme -->`: the "Storybook" section.
   - `.github/workflows/ci.yml` above `# starters:ci-jobs`, at the anchor's
     indentation: the `stories` job.
   - `AGENTS.md` above `<!-- starters:layers -->`:
     `- [storybook](docs/layers/storybook.md): ` followed by GUIDE.md's
     title.
5. Add `storybook` to `starters.layers` in `package.json`.
6. Run `bun install`, `bun run fix` (formats and sorts imports in what you copied or merged), then `bun run check` (builds Storybook and
   checks a story per component). Run `bun run setup` (installs Chromium),
   then `bun run test:stories`.
