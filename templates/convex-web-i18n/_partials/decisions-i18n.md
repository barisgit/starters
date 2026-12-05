- **i18next + react-i18next in `packages/i18n`**, as in the owner's existing
  projects: one JSON file per namespace and locale, flat dotted keys
  (`keySeparator: false`), a new i18next instance per React tree from
  `createI18n` (no shared server-side language), bundled resources with no
  detector or backend, and `t` typed from the English catalog. The package
  imports `packages/domain` so copy for registry values (`itemStatusKeys`) is
  typed by the registry.
- **No generated resource files.** The catalog is small, so
  `src/resources.ts` imports the JSON by hand and i18next types keys from it.
  The owner's larger projects generate the registry and literal message types,
  which also type-check `{{placeholders}}`; adopt that when copy needs
  interpolation or the namespaces grow. The catalog test checks that every
  locale has every key with the same placeholders.
- **The locale is a cookie** read by the root route on the server, so the
  first render and `<html lang>` are in the reader's language and hydration
  matches; the switcher updates the page at once and saves the cookie through
  a server function. Rejected: a URL prefix (`/{-$locale}/...`), which moves
  every route and needs every hard navigation localized, and a preference in
  localStorage, which renders English first and switches after hydration.
- **Route titles and backend messages stay English.** `head()` titles are
  static and `ConvexError` messages are written on the server; translate them
  when a product needs it (titles from the route context's locale, errors as
  codes the web app maps to keys).
