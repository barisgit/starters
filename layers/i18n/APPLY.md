# Apply i18n by hand

`bun run add i18n <dir>` does every step it can and lists the rest. It never
overwrites the project's files, so the translated screens always need step 2.
Paths are relative to `layers/i18n/files` and the project root; when copying
by hand, replace `__PROJECT__` with the project's package name. The layer
requires `convex` and `web`.

1. Copy the new files: `packages/i18n/`,
   `apps/web/src/shell/locale-cookie.ts`, `apps/web/src/shell/locale.tsx`,
   `apps/web/src/shell/LocaleMenu.tsx` and
   `apps/e2e/journeys/locale.spec.ts`. Copy `GUIDE.md` to
   `docs/layers/i18n.md`.
2. Merge the translated screens by hand. The layer's versions of these files
   are the convex layer's screens translated; `add` reports each as
   existing:
   - `apps/web/src/routes/__root.tsx`: `readLocale()` in `beforeLoad` beside
     the token, `locale` in the context, `LocaleProvider` around the tree and
     the root error component (with `defaultLocale`), `<html lang={locale}>`.
   - `apps/web/src/shell/AppShell.tsx`: `LocaleMenu` in the header, shown
     signed in or out.
   - `apps/web/src/shell/errors.ts`: `fallback` becomes a required argument;
     the typecheck then lists every caller to give a translated fallback.
   - `apps/web/src/auth/SignInPage.tsx`, `items/ItemsPage.tsx`,
     `shell/Account.tsx`, `shell/ErrorPage.tsx`, `shell/NotFoundPage.tsx`:
     literals replaced by `t(...)` keys.
   If a screen is unchanged since generation, replace it with the layer's
   version; otherwise apply the same edits to the project's version. Screens
   the project added since need the same treatment and their own keys in
   every locale.
3. Apply the JSON merges:
   - `apps/web/package.merge.json` into `apps/web/package.json`:
     `@__PROJECT__/i18n`, `i18next`, `react-i18next`.
   - `test/conformance/policy.merge.json` into
     `test/conformance/policy.json`: `apps/web` may import `packages/i18n`,
     which may import `packages/domain`.
4. Apply the inserts from `layer.json`, each directly above its anchor line:
   - `README.md` above `<!-- starters:readme -->`: the "Languages" section.
   - `AGENTS.md` above `<!-- starters:layers -->`:
     `- [i18n](docs/layers/i18n.md): ` followed by GUIDE.md's title.
5. Add `i18n` to `starters.layers` in `package.json`.
6. Run `bun install`, then `bun run check`, then `bun run test:e2e` with
   nothing on :3000.
