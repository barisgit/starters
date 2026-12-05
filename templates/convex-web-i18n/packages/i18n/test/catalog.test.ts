import { describe, expect, test } from "bun:test";
import { itemStatusIds } from "@__PROJECT__/domain";
import {
  createI18n,
  defaultLocale,
  itemStatusKeys,
  locales,
  parseLocale,
  resources,
} from "../src/index";

// The key set comes from the catalogs themselves: every key any locale
// defines, per namespace. A key added to one locale only fails here.
const catalogs: Record<
  string,
  Record<string, Record<string, string>>
> = resources;
const namespaces = [
  ...new Set(locales.flatMap((locale) => Object.keys(catalogs[locale] ?? {}))),
];
const keysOf = (namespace: string) => [
  ...new Set(
    locales.flatMap((locale) =>
      Object.keys(catalogs[locale]?.[namespace] ?? {}),
    ),
  ),
];
const placeholders = (message: string) =>
  [...message.matchAll(/\{\{\s*(\w+)/g)].map((match) => match[1]).sort();

describe("catalog", () => {
  test.each(
    locales.flatMap((locale) =>
      namespaces.flatMap((namespace) =>
        keysOf(namespace).map((key) => [locale, `${namespace}:${key}`]),
      ),
    ),
  )("%s has %s", (locale, qualified) => {
    const [namespace = "", key = ""] = qualified.split(":");
    const message = catalogs[locale]?.[namespace]?.[key];
    expect(message?.trim()).toBeTruthy();
    const source = catalogs[defaultLocale]?.[namespace]?.[key] ?? "";
    expect(placeholders(message ?? "")).toEqual(placeholders(source));
  });

  // Status copy is keyed by the domain registry, so a new status needs its
  // keys in every locale.
  test.each(
    locales.flatMap((locale) =>
      itemStatusIds.flatMap((status) =>
        Object.values(itemStatusKeys[status]).map((key) => [locale, key]),
      ),
    ),
  )("%s has status copy %s", (locale, qualified) => {
    const [namespace = "", key = ""] = qualified.split(":");
    expect(catalogs[locale]?.[namespace]?.[key]?.trim()).toBeTruthy();
  });
});

describe("locales", () => {
  test("an unknown or missing locale falls back to the default", () => {
    expect(parseLocale("sl")).toBe("sl");
    expect(parseLocale("de")).toBe(defaultLocale);
    expect(parseLocale(undefined)).toBe(defaultLocale);
  });

  test("instances are independent and fixed to their locale", () => {
    const sl = createI18n("sl");
    expect(sl.t("items:items.status.done")).toBe("Končano");
    expect(createI18n().t("items:items.status.done")).toBe("Done");
  });
});
