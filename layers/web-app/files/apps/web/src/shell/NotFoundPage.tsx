import { Button } from "@__PROJECT__/ui";
import { Link } from "@tanstack/react-router";
import { Page } from "./Page";

/** What an address that matches no route shows. */
export function NotFoundPage() {
  return (
    <Page title="Page not found">
      <div>
        <Button render={<Link to="/" />} nativeButton={false}>
          Go to the home page
        </Button>
      </div>
    </Page>
  );
}
