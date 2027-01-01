# Context

The words this repository uses in code, docs and commit messages.

- **Layer**: a directory under `layers/` holding `files/` (copied into projects), `GUIDE.md`, `APPLY.md` and `layer.json`. Everything a project gets comes from layers.
- **Capability**: a name a layer `provides` or `requires`, such as `root`, `web` or `server`. Two layers providing one capability conflict; a missing required capability is filled by the supported layer or part providing it, or, of two, by the one that does not clash with the layers already chosen (in practice the root).
- **Root layer**: the layer providing `root`: the repository shape, its gate, hook and CI. `turbo` (Bun workspaces, Turborepo) or `moon` (a Cargo workspace run by moon). A project has one; it is `turbo` unless a layer requires `moon`.
- **Tier**: `supported` layers make up new projects and their combinations are checked; a `part` is what several supported layers share, brought in only as their requirement and never asked for by name (`browser-tests`, `web-app`, `typescript`, `rust`, `moon-bun`); `recipe` layers are only added to a generated project with `starters add`, each checked once on its minimal base.
- **Combination**: the layers of one project `starters new` can produce, after requirements are filled. `bun run check:templates` checks every one (or a pairwise cover once there are many).
- **Minimal base**: the root and the supported layers a recipe requires, directly or through their own requirements, and nothing else.
- **Anchor**: a comment line `starters:<name>` (after `//`, `#` or `<!--`) in a layer's file, declared in its `layer.json` `anchors`; another layer's insert goes directly above it.
- **Insert**: `{ file, at, text }` in `layer.json`: text a layer puts above an anchor. Skipped when the exact lines are already there.
- **Replace**: a layer's `replaces` lists project paths a layer it requires writes, whose file this layer's version replaces in its combinations. `new` writes the replacing version; `add` overwrites only a file still as generated.
- **Merge file**: `<name>.merge.json` in a layer's files, deep-merged into the project's `<name>.json`. JSON files take no anchors.
- **Guide**: a layer's `GUIDE.md`, copied to `docs/layers/<name>.md`; its title is the layer's line in the project's AGENTS.md.
- **Gap**: something `starters add` could not do in an existing project (a file it has and may not replace, a missing anchor); it is reported with the layer's `APPLY.md`.
- **Project placeholder**: `__PROJECT__`, replaced by the project name in paths and contents.
- **Env placeholder**: `__PROJECT_ENV__`, replaced by the project's environment-variable prefix: the name upper-cased with `-` as `_` (`my-rig` gives `MY_RIG`).
- **Record**: `.starters.json` in a generated project: its name and layers, which `add` reads.
