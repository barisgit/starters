## Translations (i18n)

English (`en`, the default and fallback) and Slovenian (`sl`), on i18next and
react-i18next.

```text
packages/i18n/        copy and i18next setup; imports only packages/domain
  src/locales/<locale>/<namespace>.json  copy: common (shell), auth, items
  src/resources.ts    the catalog registry: every locale and namespace
  src/i18next.d.ts    types `t` from the English catalog
  src/keys.ts         TranslationKey, and itemStatusKeys keyed by the status registry
  src/config.ts       createI18n(locale): one instance per React tree or caller
  src/react.tsx       I18nProvider
  test/catalog.test.ts  every key in every locale, status copy per locale
apps/web/src/shell/   locale.tsx (LocaleProvider, useLocale), locale-cookie.ts,
                      LocaleMenu.tsx (in the AppShell header)
apps/e2e/journeys/locale.spec.ts  switches to Slovenian and keeps it
```

- All user-visible text in `apps/web` comes from the catalogs: in components
  `const { t } = useTranslation("items")`, then `t("items.title")`; another
  namespace takes its prefix (`t("common:error.retry")`).
- Keys are flat and dotted by area inside their namespace file
  (`"items.list.empty"`); they name meaning, not wording. An unknown key
  fails `bun run typecheck`.
- A new key goes into every locale's file; `bun run check` fails while any
  locale lacks one. A new namespace or locale is one import and one entry in
  `src/resources.ts` (a locale also needs `locales.ts` and its native name).
- Copy for a registry value is a key family typed by the registry, like
  `itemStatusKeys` (`satisfies Record<ItemStatus, ...>`), not a key built at
  runtime: a new Item status then fails the typecheck until it has copy.
- The locale is a cookie the root route reads on the server, so the page and
  `<html lang>` render in the reader's language and hydration matches (a URL
  prefix would move every route; localStorage would render English first).
  Use `useLocale()` to read or change it; never change a shared i18next
  instance.
- `src/resources.ts` imports the JSON by hand and i18next types keys from
  it; `test/catalog.test.ts` checks every locale has every key with the same
  `{{placeholders}}`. Generate the registry and literal message types when
  copy needs interpolation or the namespaces grow.
- Route `head()` titles are static and stay English. Messages the backend
  throws (`ConvexError`) and Better Auth's other errors are shown as sent, in
  English; translate a failure the reader can fix by giving it a code the web
  app maps to a key, as `SignInPage` does.
