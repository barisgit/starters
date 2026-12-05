// Copy for every locale and the i18next setup. React components translate
// with react-i18next's `useTranslation` under `I18nProvider` (./react).
import type {} from "./i18next";

export { createI18n } from "./config";
export { itemStatusKeys, type Namespace, type TranslationKey } from "./keys";
export {
  defaultLocale,
  isLocale,
  type Locale,
  localeNativeNames,
  locales,
  parseLocale,
} from "./locales";
export { resources } from "./resources";
