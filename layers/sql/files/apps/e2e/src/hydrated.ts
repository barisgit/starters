import { expect, type Locator } from "@playwright/test";

/**
 * Waits until React has hydrated the element, so a click reaches its
 * handler rather than the server-rendered markup, and returns it.
 */
export async function hydrated(locator: Locator): Promise<Locator> {
  await expect
    .poll(
      async () => {
        try {
          return await locator.evaluate((element) =>
            Object.keys(element).some((key) => key.startsWith("__reactProps$")),
          );
        } catch (error) {
          // Initial redirects can replace the DOM while the readiness check runs.
          if (
            error instanceof Error &&
            error.message.includes("Execution context was destroyed")
          )
            return false;
          throw error;
        }
      },
      { intervals: [100] },
    )
    .toBe(true);
  return locator;
}
