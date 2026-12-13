import { Link } from "@tanstack/react-router";
import { Button } from "@__PROJECT__/ui";
import { useTranslation } from "react-i18next";
import { Page } from "./Page";

/** What an address that matches no route shows. */
export function NotFoundPage() {
  const { t } = useTranslation();
  return (
    <Page title={t("notFound.title")}>
      <div>
        <Button render={<Link to="/" />} nativeButton={false}>
          {t("notFound.home")}
        </Button>
      </div>
    </Page>
  );
}
