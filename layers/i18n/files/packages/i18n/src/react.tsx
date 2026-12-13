import { type ReactNode, useMemo } from "react";
import { I18nextProvider } from "react-i18next";
import { createI18n } from "./config";
import type { Locale } from "./locales";

/**
 * Gives a React tree its own i18next instance. On the server every request
 * renders its own tree, so requests never share a language; in the browser a
 * locale change swaps the instance instead of mutating it.
 */
export function I18nProvider({
  children,
  locale,
}: {
  readonly children: ReactNode;
  readonly locale: Locale;
}) {
  const instance = useMemo(() => createI18n(locale), [locale]);
  return <I18nextProvider i18n={instance}>{children}</I18nextProvider>;
}
