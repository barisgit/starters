import { expect, type Page, test } from "@playwright/test";
import { expectAccessible } from "../src/accessible";
import { failListRefreshes } from "../src/fail-list-refreshes";
import { hydrated } from "../src/hydrated";

// What a user sees when a request fails: an alert they can act on, and the
// action ready to try again.

const password = "correct horse battery";

/** Fills in the create-account form of the sign-in page. */
async function fillSignUp(page: Page) {
  await page.goto("/sign-in");
  await (
    await hydrated(
      page.getByRole("button", { name: "Create an account instead" }),
    )
  ).click();
  await page.getByLabel("Email").fill(`e2e-${crypto.randomUUID()}@example.com`);
  await page.getByLabel("Password").fill(password);
}

async function signUp(page: Page) {
  await fillSignUp(page);
  await page.getByRole("button", { name: "Create account" }).click();
  await hydrated(page.getByRole("button", { name: "Add" }));
}

test("signing up without a connection says so and can be retried", async ({
  page,
}) => {
  await fillSignUp(page);
  await page.route("**/api/auth/sign-up/email", (route) => route.abort());
  const submit = page.getByRole("button", { name: "Create account" });
  await submit.click();
  await expect(page.getByRole("alert")).toHaveText(
    "Could not reach the server. Check your connection and try again.",
  );
  await expect(submit).toBeEnabled();
  await expectAccessible(page);

  await page.unroute("**/api/auth/sign-up/email");
  await submit.click();
  await expect(page.getByRole("heading", { name: "Items" })).toBeVisible();
});

test("a failed sign-out says so and keeps the user signed in", async ({
  page,
}) => {
  await signUp(page);
  await page.route("**/api/auth/sign-out", (route) => route.abort());
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("alert")).toHaveText(
    "Sign-out failed. Check your connection and try again.",
  );
  await expect(page).toHaveURL(/\/$/);
  await expectAccessible(page);

  await page.unroute("**/api/auth/sign-out");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
});

test("a list that fails to refresh after an add says so", async ({ page }) => {
  const fault = await failListRefreshes(page);
  await signUp(page);
  const title = `Item ${Date.now()}`;
  await page.getByLabel("New item").fill(title);
  await page.getByRole("button", { name: "Add" }).click();
  // Queries retry a failed fetch before they report it.
  await expect(page.getByRole("alert")).toContainText(
    "The list could not be refreshed, so it may be out of date.",
    { timeout: 20_000 },
  );
  await expectAccessible(page);

  fault.repair();
  await page.getByRole("button", { name: "Reload page" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: title })).toHaveCount(1);
  await expect(page.getByRole("alert")).toHaveCount(0);
});
