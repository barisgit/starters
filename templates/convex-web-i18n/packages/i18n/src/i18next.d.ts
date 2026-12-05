import "i18next";
import type { resources } from "./resources";

// i18next reads keys from the English catalog's types, so `t` rejects a key
// English does not define.
declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: "common";
    keySeparator: false;
    strictKeyChecks: true;
    resources: (typeof resources)["en"];
  }
}
