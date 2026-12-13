# Translations: i18next with typed keys, English and Slovenian

Every user-visible string in the web app comes from typed i18next catalogs in
English (default and fallback) and Slovenian, with a language menu in the
header and the choice kept in a cookie so the server renders in it.

## Layout

```text
packages/i18n/                     copy and i18next setup; imports only packages/domain
  src/locales/<locale>/<ns>.json     catalogs: common (shell, errors), auth, items
  src/resources.ts                   catalog registry: every locale and namespace
  src/locales.ts                     locales, defaultLocale, parseLocale, native names
  src/i18next.d.ts                   types `t` from the English catalog
  src/keys.ts                        TranslationKey, itemStatusKeys keyed by the status registry
  src/config.ts                      createI18n(locale): a new instance per tree or caller
  src/react.tsx                      I18nProvider
  test/catalog.test.ts               every key in every locale, same placeholders
apps/web/src/shell/
  locale-cookie.ts                   readLocale, saveLocale server functions
  locale.tsx                         LocaleProvider, useLocale
  LocaleMenu.tsx                     the header's language menu
apps/web/src/...                   the base screens, translated; they replace the convex layer's
apps/e2e/journeys/locale.spec.ts   switches to Slovenian and keeps it
```

## Rules

- No literal copy in `apps/web` components: `const { t } =
  useTranslation("items")`, then `t("items.title")`; another namespace takes
  its prefix (`t("common:error.retry")`). Screens show what the catalogs say,
  so a translator touches only JSON.
- Keys are flat, dotted by area inside their namespace file
  (`items.list.empty`), and name meaning, not wording (`keySeparator: false`
  in `config.ts`). An unknown key fails `bun run typecheck` because `t` is
  typed from the English catalog (`i18next.d.ts`).
- A new key goes into every locale's file; `test/catalog.test.ts` fails while
  a locale lacks it or its `{{placeholders}}` differ from English.
- A new namespace or locale is one import and one entry in
  `src/resources.ts`; a locale also goes in `locales` and
  `localeNativeNames` in `src/locales.ts`, whose type makes a missing name a
  compile error.
- Copy for a registry value is a key family typed by the registry
  (`itemStatusKeys` in `keys.ts`, `satisfies Record<ItemStatus, ...>`), never
  a key built at runtime: a new Item status fails the typecheck until it has
  copy.
- The locale is a cookie read by the root route on the server, so the page
  and `<html lang>` render in the reader's language and hydration matches. A
  URL prefix would move every route; localStorage would render English first.
- Change the language only through `useLocale().setLocale`. Each React tree
  gets its own instance (`I18nProvider`, `createI18n`); changing a shared
  instance would leak one request's language into another on the server.
- `errorMessage(error, fallback)` in `shell/errors.ts` takes a translated
  fallback. Messages the backend throws as `ConvexError` and unmapped Better
  Auth errors show as sent, in English. To translate a failure the reader can
  fix, map its code to a key, as `errorKeys` in `auth/SignInPage.tsx` does.
- Route `head()` titles are static and stay English.
- `src/resources.ts` imports the JSON by hand. Generate it, with literal
  message types, when copy needs interpolation or namespaces grow.

## The example

1. `packages/i18n/src/locales/{en,sl}/items.json`: the Items screen's copy,
   including `items.status.*` and `items.mark.*`.
2. `packages/i18n/src/keys.ts`: `itemStatusKeys` maps each status of
   `packages/domain`'s registry to its label and action keys.
3. `apps/web/src/items/ItemsPage.tsx`: `useTranslation(["items",
   "common"])`; the badge shows `t(itemStatusKeys[item.status].label)`, the
   row action `t(itemStatusKeys[status.next].action)`, failures fall back to
   `t("common:error.retry")`. The status tone still comes from the domain
   registry.
4. `apps/web/src/routes/__root.tsx`: `beforeLoad` reads the cookie
   (`readLocale`) beside the session token; `LocaleProvider` wraps the tree
   and `RootDocument` sets `<html lang>`. The root error component uses
   `defaultLocale`, since its `beforeLoad` failed.
5. `apps/web/src/shell/LocaleMenu.tsx`: a radio menu of `locales`, each named
   in its own language; `setLocale` swaps the instance and saves the cookie.
6. `packages/i18n/test/catalog.test.ts` and
   `apps/e2e/journeys/locale.spec.ts`: catalog completeness, then a user
   switches to Slovenian, signs up, adds an item, reloads and gets the page
   server-rendered in Slovenian.

## Mistakes to avoid

- A key added to `en` only, or a placeholder renamed in one locale.
- `` t(`items.status.${status}`) ``: untyped, and a new status silently shows
  the key.
- `i18n.changeLanguage` on an instance, or a module-level i18next instance.
- Building sentences from fragments (`"Mark " + label`); word order differs
  by language, so translate the whole phrase as one key.
- Reading `navigator.language` or localStorage for the initial locale; the
  server render would disagree with the client.
- A new screen or `Notice` with literal text; the typecheck does not catch
  plain strings, so review for them.

## Remove

1. Delete `packages/i18n/`, `apps/web/src/shell/locale-cookie.ts`,
   `locale.tsx`, `LocaleMenu.tsx`, `apps/e2e/journeys/locale.spec.ts` and
   `docs/layers/i18n.md`.
2. Put literal English back in the translated screens (`auth/SignInPage.tsx`,
   `items/ItemsPage.tsx`, `routes/__root.tsx`, `shell/Account.tsx`,
   `AppShell.tsx`, `ErrorPage.tsx`, `NotFoundPage.tsx`, `errors.ts`): take
   the copy from the English catalogs, drop `LocaleProvider` and
   `readLocale`, set `<html lang="en">`.
3. Undo the merges: `@__PROJECT__/i18n`, `i18next` and `react-i18next` in
   `apps/web/package.json`; the `packages/i18n` entry and `apps/web`'s
   `packages/i18n` import in `test/conformance/policy.json`.
4. Undo the inserts: the "Languages" section in `README.md` and this layer's
   line in `AGENTS.md`. Remove `i18n` from `starters.layers` in
   `package.json`, then `bun install` and `bun run check`.
