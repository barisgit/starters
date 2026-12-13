// The locale preference lives in a cookie so the server renders the page,
// and `<html lang>`, in the reader's language from the first byte.
import { type Locale, parseLocale } from "@__PROJECT__/i18n";
import { createServerFn } from "@tanstack/react-start";
import { getCookie, setCookie } from "@tanstack/react-start/server";

const cookieName = "__PROJECT__-locale";

export const readLocale = createServerFn({ method: "GET" }).handler(
  (): Locale => parseLocale(getCookie(cookieName)),
);

export const saveLocale = createServerFn({ method: "POST" })
  .validator(parseLocale)
  .handler(({ data }) => {
    setCookie(cookieName, data, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
      httpOnly: true,
    });
  });
