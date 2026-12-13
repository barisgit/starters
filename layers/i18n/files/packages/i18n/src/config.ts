import { createInstance } from "i18next";
import { defaultLocale, type Locale, locales } from "./locales";
import { resources } from "./resources";

/**
 * A new i18next instance fixed to one locale. Each React tree (one per server
 * request) and each caller outside React creates its own, so no request
 * changes a shared server-side language. Resources are bundled, so the
 * instance is ready synchronously: no detector, backend or suspense.
 */
export function createI18n(locale: Locale = defaultLocale) {
  const instance = createInstance();
  void instance.init({
    resources,
    lng: locale,
    fallbackLng: defaultLocale,
    supportedLngs: locales,
    ns: Object.keys(resources.en),
    defaultNS: "common",
    // Keys are flat and dotted by area (`items.list.empty`); dots never nest.
    keySeparator: false,
    initAsync: false,
    // React escapes rendered text.
    interpolation: { escapeValue: false },
    react: { useSuspense: false },
  });
  return instance;
}
