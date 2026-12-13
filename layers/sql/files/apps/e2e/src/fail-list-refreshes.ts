import type { Page } from "@playwright/test";

/**
 * Once an item is added, answers every list request as a server fault until
 * `repair()`. The server render reads the list in-process, so a reload
 * still shows it.
 */
export async function failListRefreshes(page: Page) {
  let added = false;
  let repaired = false;
  await page.route("**/api/rpc/items/create", async (route) => {
    const response = await route.fetch();
    added = true;
    await route.fulfill({ response });
  });
  await page.route("**/api/rpc/items/list**", (route) => {
    if (!added || repaired) return route.fallback();
    return route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({
        json: {
          defined: false,
          code: "INTERNAL_SERVER_ERROR",
          status: 500,
          message: "Internal server error",
        },
      }),
    });
  });
  return {
    repair() {
      repaired = true;
    },
  };
}
