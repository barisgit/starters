// SITE_URL's origin: the session cookie belongs to it.
export const baseURL = "http://localhost:3000";

// biome-ignore lint/style/noProcessEnv: the journeys' one setting, read where Playwright starts
const { E2E_SERVER } = process.env;
export const server = E2E_SERVER === "built" ? "built" : "dev";
