import { isLocale, localeNativeNames, locales } from "@__PROJECT__/i18n";
import {
  Button,
  Menu,
  MenuContent,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from "@__PROJECT__/ui";
import { ChevronDown, Languages } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useLocale } from "./locale";

/** The interface language: a menu of the locales, each named in its own language. */
export function LocaleMenu() {
  const { t } = useTranslation();
  const { locale, setLocale } = useLocale();
  return (
    // Not modal: the page stays reachable while the menu is open.
    <Menu modal={false}>
      <MenuTrigger asChild>
        <Button variant="quiet" size="sm">
          <Languages aria-hidden="true" />
          <span className="sr-only">{t("locale.label")}: </span>
          {locale.toUpperCase()}
          <ChevronDown aria-hidden="true" />
        </Button>
      </MenuTrigger>
      <MenuContent>
        <MenuRadioGroup
          value={locale}
          onValueChange={(value) => {
            if (isLocale(value)) setLocale(value);
          }}
        >
          {locales.map((option) => (
            <MenuRadioItem key={option} value={option} lang={option}>
              {localeNativeNames[option]}
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuContent>
    </Menu>
  );
}
