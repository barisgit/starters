// Exercise both outcomes of a probe through the same page a device operator uses.
import { expect, test } from "@playwright/test";
import { expectAccessible } from "../src/accessible";

test("the probe reports a matching payload and a failed device", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 1, name: "__PROJECT__", exact: true }),
  ).toBeVisible();
  const first = page.getByRole("button", { name: /dev-1/ });
  await expect(first).toBeVisible();
  await expectAccessible(page);

  const probe = page.getByRole("button", { name: "Probe", exact: true });
  await first.click();
  await probe.click();
  await expect(
    page.getByRole("heading", { level: 2, name: "Passed" }),
  ).toBeVisible();
  await expect(page.getByRole("log", { name: "Run log" })).toContainText(
    "matches",
  );
  await expectAccessible(page);

  await page.getByRole("button", { name: /dev-3/ }).click();
  await probe.click();
  await expect(
    page.getByRole("heading", { level: 2, name: "Failed" }),
  ).toBeVisible();
  await expectAccessible(page);
});
