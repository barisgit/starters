import { Button, Notice } from "@__PROJECT__/ui";
import { RotateCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { errorMessage } from "./errors";
import { Page } from "./Page";

/** What a route shows when loading or rendering it failed. */
export function ErrorPage({ error }: { error: unknown }) {
  const { t } = useTranslation();
  return (
    <Page title={t("error.title")}>
      <Notice
        tone="bad"
        role="alert"
        actions={
          <Button variant="secondary" onClick={() => window.location.reload()}>
            <RotateCw aria-hidden="true" />
            {t("error.reload")}
          </Button>
        }
      >
        {errorMessage(error, t("error.page"))}
      </Notice>
    </Page>
  );
}
