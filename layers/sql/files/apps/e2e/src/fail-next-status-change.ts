import type { Page } from "@playwright/test";

/**
 * Holds the next status change pending, then answers it as a server fault
 * whose message holds internals, which the app must not show.
 */
export async function failNextStatusChange(page: Page) {
  let reject: () => void = () => {
    throw new Error("No status change is pending.");
  };
  let intercepted = false;
  await page.route("**/api/rpc/items/setStatus", async (route) => {
    if (intercepted) return route.fallback();
    intercepted = true;
    await new Promise<void>((resolve) => {
      reject = resolve;
    });
    await route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({
        json: {
          defined: false,
          code: "INTERNAL_SERVER_ERROR",
          status: 500,
          message: "connect ECONNREFUSED 10.0.0.5:5432",
        },
      }),
    });
  });
  return { reject: () => reject() };
}
