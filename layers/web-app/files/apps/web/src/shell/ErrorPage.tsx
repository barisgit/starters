import { Button, Notice } from "@__PROJECT__/ui";
import { RotateCw } from "lucide-react";
import { errorMessage } from "./errors";
import { Page } from "./Page";

/** What a route shows when loading or rendering it failed. */
export function ErrorPage({ error }: { error: unknown }) {
  return (
    <Page title="Something went wrong">
      <Notice
        tone="bad"
        role="alert"
        actions={
          <Button variant="secondary" onClick={() => window.location.reload()}>
            <RotateCw aria-hidden="true" />
            Reload page
          </Button>
        }
      >
        {errorMessage(error, "This page could not be loaded.")}
      </Notice>
    </Page>
  );
}
