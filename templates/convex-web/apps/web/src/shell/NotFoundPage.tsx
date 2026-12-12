import { Button } from "@__PROJECT__/ui";
import { Link } from "@tanstack/react-router";
import { Page } from "./Page";

/** What an address that matches no route shows. */
export function NotFoundPage() {
  return (
    <Page title="Page not found">
      <div>
        <Button asChild variant="primary">
          <Link to="/">Go to the home page</Link>
        </Button>
      </div>
    </Page>
  );
}
