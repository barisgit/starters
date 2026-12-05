/** The locales the app ships. English is the source catalog and the fallback. */
export const locales = ["en", "sl"] as const;

export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = "en";

export function isLocale(value: unknown): value is Locale {
  return locales.some((locale) => locale === value);
}

/** A stored or requested value as a supported locale, else the default. */
export function parseLocale(value: unknown): Locale {
  return isLocale(value) ? value : defaultLocale;
}

// Each language is named in itself, so a reader finds theirs whatever the
// interface language is. The type makes a missing entry a compile error.
export const localeNativeNames: Readonly<Record<Locale, string>> = {
  en: "English",
  sl: "Slovenščina",
};
