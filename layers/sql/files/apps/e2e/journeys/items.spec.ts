import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { failNextStatusChange } from "../src/fail-next-status-change";
import { hydrated } from "../src/hydrated";

/** Fails on any WCAG A or AA violation on the current page. */
async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(results.violations).toEqual([]);
}

// The canonical path: a new account signs up, adds an Item, sees it listed,
// marks it done, and finds it again after signing out and back in.
test("a user signs up, creates an item and finds it again", async ({
  page,
}) => {
  const fault = await failNextStatusChange(page);
  const email = `e2e-${crypto.randomUUID()}@example.com`;
  const password = "correct horse battery";
  const title = `Item ${Date.now()}`;

  await page.goto("/");
  await expect(page).toHaveURL(/\/sign-in$/);
  const createInstead = await hydrated(
    page.getByRole("button", { name: "Create an account instead" }),
  );
  await expectAccessible(page);
  await createInstead.click();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();

  await hydrated(page.getByRole("button", { name: "Add" }));
  await page.getByLabel("New item").fill(title);
  await page.getByRole("button", { name: "Add" }).click();
  const row = page
    .getByRole("list", { name: "Items" })
    .getByRole("listitem")
    .filter({ hasText: title });
  await expect(row).toContainText("Open");
  await row.getByRole("button", { name: "Mark done" }).click();
  await expect(row.getByRole("button", { name: "Mark done" })).toBeDisabled();
  fault.reject();
  await expect(row.getByRole("alert")).toHaveText(
    "Something went wrong. Try again.",
  );
  await expect(row.getByRole("button", { name: "Mark done" })).toBeEnabled();
  await expectAccessible(page);
  await row.getByRole("button", { name: "Mark done" }).click();
  await expect(row).toContainText("Done");
  await expect(row.getByRole("alert")).toHaveCount(0);
  await expectAccessible(page);

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await hydrated(page.getByRole("button", { name: "Sign in" }));
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(row).toContainText("Done");
});
