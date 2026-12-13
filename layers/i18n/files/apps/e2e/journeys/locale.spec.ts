import { expect, test } from "@playwright/test";
import { hydrated } from "../src/hydrated";

// The language menu changes the language in place, and the choice holds for
// the next server render: after sign-up's full page load and a reload.
test("a user switches to Slovenian and keeps it", async ({ page }) => {
  const email = `e2e-${crypto.randomUUID()}@example.com`;

  await page.goto("/sign-in");
  await (
    await hydrated(page.getByRole("button", { name: /^Language/ }))
  ).click();
  await page.getByRole("menuitemradio", { name: "Slovenščina" }).click();
  await expect(page.getByRole("heading", { name: "Prijava" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "sl");

  await page.getByRole("button", { name: "Raje ustvarite račun" }).click();
  await page.getByLabel("E-pošta").fill(email);
  await page.getByLabel("Geslo").fill("correct horse battery");
  await page.getByRole("button", { name: "Ustvari račun" }).click();

  await expect(page.getByRole("heading", { name: "Postavke" })).toBeVisible();
  await hydrated(page.getByRole("button", { name: "Dodaj" }));
  await page.getByLabel("Nova postavka").fill("Mleko");
  await page.getByRole("button", { name: "Dodaj" }).click();
  const row = page.getByRole("listitem").filter({ hasText: "Mleko" });
  await expect(row).toContainText("Odprto");
  await expect(
    row.getByRole("button", { name: "Označi kot končano" }),
  ).toBeVisible();

  // The server renders the saved locale, so the page arrives in Slovenian.
  const reloaded = await page.reload();
  expect(await reloaded?.text()).toContain('<html lang="sl"');
  await expect(page.getByRole("heading", { name: "Postavke" })).toBeVisible();

  await (await hydrated(page.getByRole("button", { name: /^Jezik/ }))).click();
  await page.getByRole("menuitemradio", { name: "English" }).click();
  await expect(page.getByRole("heading", { name: "Items" })).toBeVisible();
  await expect(row).toContainText("Open");
});
