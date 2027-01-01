---
name: starters
description: Generate a project with the starters generator, or add a layer
  such as Storybook or i18n to one it generated. Use when
  scaffolding a new web app, API, CLI, library, local server or Rust service,
  when asked which starter or layers fit, and when a project has a
  .starters.json. Pair with build-from-scratch when building a whole product.
---
# Starters

The generator builds a project from layers. Each layer brings strict gates, one finished example feature and a guide. It runs from GitHub and needs only Bun and Git:

```sh
starters() { bunx "github:barisgit/starters#$(git ls-remote https://github.com/barisgit/starters refs/heads/main | cut -f1)" "$@"; }
starters --help                          # every layer: tier, provides, requires
starters new ../my-app --layers convex   # --name defaults to the directory name
starters add storybook                   # in the project, or pass its directory
```

Define the function in each new shell. It pins the latest commit, because plain `bunx github:barisgit/starters` can reuse a copy up to a day old.

`--help` is the current layer list. Read it before choosing; the table below only maps common needs.

| Need | `--layers` |
|---|---|
| Hosted web app with sign-in, realtime data | `convex` |
| Hosted web app with sign-in on Postgres | `sql` |
| Local React app or file server with Bun.serve, oRPC and TanStack Query, no Rust | `bun-app` |
| Same app with Playwright and axe browser tests in CI | `bun-app,playwright` |
| Local app with Rust device drivers via napi-rs | `local-server`; add `cli` for an agent CLI, `playwright` for browser tests |
| Rust command-line tool | `rust-cli` |
| Rust daemon with an API, CLI and page | `rust-service` |
| Rust library | `rust-lib` |

`web` alone is the UI kit, not a running app. `convex` and `sql` already include browser tests.

Name only the layers the project needs; `new` fills in what they require. The root (`turbo` for TypeScript, `moon` for Rust) follows from the layers, and switching it later is a migration. A project has one root, one backend and one CLI; two layers providing the same one are refused. Layers with tier `recipe` go in through `add` after `new`. If no layer fits, say so rather than bending the closest one.

## After `new`

1. Follow the project's README for setup, then run its full check before changing anything.
2. Read `docs/layers/<layer>.md` for each layer you touch. The guides hold the rules, the reasons and how to remove the layer.
3. Build the first real feature by following the example, then remove the example.

## Adding to a project

Commit first, so the diff shows exactly what `add` did. It only works when `.starters.json` exists. In any other project, use a layer's `files/` and `APPLY.md` in [the repository](https://github.com/barisgit/starters/tree/main/layers) as a reference and wire it by hand.

`add` overwrites a file only when it still matches the generator's current version of it. It lists what it left undone and prints the layer's `APPLY.md`: finish each listed item by hand, keep the project's own changes, then run the project's fix and check commands.

Keep `starters:` comments when editing. They mark where later layers insert code.

## When a default is wrong

If a generated default gets in the way in a real project, fix the project, then tell the user which layer caused it so the layer can be fixed at its source.
