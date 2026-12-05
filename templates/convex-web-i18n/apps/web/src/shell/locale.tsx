import type { Locale } from "@__PROJECT__/i18n";
import { I18nProvider } from "@__PROJECT__/i18n/react";
import { createContext, type ReactNode, useContext, useState } from "react";
import { saveLocale } from "./locale-cookie";

type LocaleState = {
  readonly locale: Locale;
  readonly setLocale: (locale: Locale) => void;
};

const LocaleContext = createContext<LocaleState | null>(null);

/**
 * Owns the interface language. It starts from the cookie the server rendered
 * with, so hydration matches; a change applies at once in the browser and is
 * saved for the next server render.
 */
export function LocaleProvider({
  initial,
  children,
}: {
  initial: Locale;
  children: ReactNode;
}) {
  const [locale, setLocaleState] = useState(initial);
  function setLocale(next: Locale) {
    setLocaleState(next);
    void saveLocale({ data: next });
  }
  return (
    <LocaleContext value={{ locale, setLocale }}>
      <I18nProvider locale={locale}>{children}</I18nProvider>
    </LocaleContext>
  );
}

export function useLocale(): LocaleState {
  const state = useContext(LocaleContext);
  if (state === null) throw new Error("useLocale needs a LocaleProvider.");
  return state;
}
