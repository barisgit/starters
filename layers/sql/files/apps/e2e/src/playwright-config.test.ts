import { expect, test } from "bun:test";
import config from "../playwright.config";

test("journeys own their server rather than reuse another checkout", () => {
  expect(config.webServer).toMatchObject({ reuseExistingServer: false });
});
