# Context

The words this repository uses in code, docs and commit messages.

- **Template**: a kind of project the generator emits, such as `convex-web`. Defined in `src/templates.ts` as an ordered list of layers and its flags.
- **Layer**: a directory under `templates/` holding files of a generated project. Later layers overlay earlier ones.
- **Baseline**: the first layer of every template; what every project gets regardless of stack.
- **Flag**: an opt-in choice of a template (`--convex-selfhost`), implemented as one more layer.
- **Variant**: a template with one combination of its flags. `bun run check` generates every variant.
- **Merge file**: `<name>.merge.json` in a layer, deep-merged into `<name>.json` from an earlier layer.
- **Partial**: `_partials/<file>` in a layer; fills an `include` line of an earlier layer's file and is not emitted itself.
- **Project placeholder**: `__PROJECT__`, replaced by the project name in paths and contents.
- **Env placeholder**: `__PROJECT_ENV__`, replaced by the project's environment-variable prefix: the name upper-cased with `-` as `_` (`my-rig` gives `MY_RIG`).
