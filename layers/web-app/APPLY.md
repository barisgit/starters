# Apply web-app by hand

`bun run add convex <dir>` or `bun run add sql <dir>` applies this part
first; it is never added alone. Paths are relative to `layers/web-app/files`
and the project root; replace `__PROJECT__` with the project's package name.

1. Copy the files the project lacks: `apps/web/` (the shell, sign-in, routes,
   `server.ts`, which needs `h3` in `apps/web/package.json`, `styles.css`,
   `tsconfig.json`), `apps/e2e/`, `packages/domain/` and
   `test/conformance/web-app-conformance.test.ts`. For a file the project
   already has, keep the project's and carry over what the layer's version
   adds.
2. Copy `GUIDE.md` to `docs/layers/web-app.md`.
3. Merge `test/conformance/policy.merge.json` into
   `test/conformance/policy.json`: the `apps/e2e` and `packages/domain`
   imports.
4. Add to `AGENTS.md` above `<!-- starters:layers -->`:
   `- [web-app](docs/layers/web-app.md): ` followed by GUIDE.md's title, and
   add `web-app` to `starters.layers` in `package.json`.
5. Continue with the backend layer's APPLY.md, which brings the files these
   import.
