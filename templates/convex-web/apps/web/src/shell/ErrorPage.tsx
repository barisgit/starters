import { Notice } from "@__PROJECT__/ui";
import { errorMessage } from "./errors";
import { Page } from "./Page";

/** What a route shows when loading or rendering it failed. */
export function ErrorPage({ error }: { error: unknown }) {
  return (
    <Page title="Something went wrong">
      <Notice tone="danger" role="alert">
        {errorMessage(error)}
      </Notice>
    </Page>
  );
}
