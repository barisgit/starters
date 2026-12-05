import { Notice } from "@__PROJECT__/ui";
import { useTranslation } from "react-i18next";
import { errorMessage } from "./errors";
import { Page } from "./Page";

/** What a route shows when loading or rendering it failed. */
export function ErrorPage({ error }: { error: unknown }) {
  const { t } = useTranslation();
  return (
    <Page title={t("error.title")}>
      <Notice tone="danger" role="alert">
        {errorMessage(error, t("error.retry"))}
      </Notice>
    </Page>
  );
}
