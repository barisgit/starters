import { localeNativeNames, locales } from "@__PROJECT__/i18n";
import { Button } from "@__PROJECT__/ui";
import { useTranslation } from "react-i18next";
import { useLocale } from "./locale";

/** One button per locale, each named in its own language. */
export function LocaleSwitcher() {
  const { t } = useTranslation();
  const { locale, setLocale } = useLocale();
  return (
    <fieldset aria-label={t("locale.label")} className="flex gap-1">
      {locales.map((option) => (
        <Button
          key={option}
          size="sm"
          variant={option === locale ? "secondary" : "quiet"}
          lang={option}
          aria-pressed={option === locale}
          onClick={() => setLocale(option)}
        >
          {localeNativeNames[option]}
        </Button>
      ))}
    </fieldset>
  );
}
