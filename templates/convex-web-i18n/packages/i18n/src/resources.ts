// The catalog registry: one JSON file per namespace and locale. A new
// namespace or locale is one import and one entry here; the catalog test
// checks that every locale has every key.
import enAuth from "./locales/en/auth.json";
import enCommon from "./locales/en/common.json";
import enItems from "./locales/en/items.json";
import slAuth from "./locales/sl/auth.json";
import slCommon from "./locales/sl/common.json";
import slItems from "./locales/sl/items.json";

export const resources = {
  en: { common: enCommon, auth: enAuth, items: enItems },
  sl: { common: slCommon, auth: slAuth, items: slItems },
} as const;
