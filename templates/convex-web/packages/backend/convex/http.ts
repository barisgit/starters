import { httpRouter } from "convex/server";
import { authComponent, createAuth } from "./auth";

const http = httpRouter();

// Better Auth's endpoints; the web app proxies /api/auth/* here so the
// session cookie stays first-party.
authComponent.registerRoutes(http, createAuth);

export default http;
