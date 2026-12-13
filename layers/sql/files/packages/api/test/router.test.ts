// The API in-process and over HTTP on a migrated PGlite database, with real
// Better Auth sessions: ownership, refusals, CSRF and what gets logged.

import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { SimpleCsrfProtectionLinkPlugin } from "@orpc/client/plugins";
import type { RouterClient } from "@orpc/server";
import { rpcPath } from "@__PROJECT__/contract";
import type { Database } from "@__PROJECT__/db";
import { createTestDatabase } from "@__PROJECT__/db/testing";
import { type Auth, createAuth, createAuthHandler } from "../src/auth";
import { createApiClient, createRpcHandler } from "../src/handlers";
import { createLogger } from "../src/log";
import type { ApiServices, router } from "../src/router";

const origin = "http://localhost:3000";

let db: Database;
let dbOpen: boolean;
let auth: Auth;
/** Every line logged at warn or above during the test. */
let logged: string[];
let services: ApiServices;
beforeEach(async () => {
  db = await createTestDatabase();
  dbOpen = true;
  logged = [];
  const log = createLogger("warn", (_level, line) => logged.push(line));
  auth = createAuth({
    database: db.auth,
    baseURL: origin,
    secret: "test-secret-at-least-32-characters-long",
    log,
  });
  services = { auth, items: db.items, log };
});
afterEach(() => (dbOpen ? db.close() : undefined));

/** Takes the database away, as when Postgres goes down. */
async function stopDatabase() {
  dbOpen = false;
  await db.close();
}

/** The API as called by a request with `headers`. */
function clientFor(headers: Headers) {
  return createApiClient(services, () => headers);
}

/** A new user's session cookie. */
async function signUp(email: string): Promise<Headers> {
  const { headers } = await auth.api.signUpEmail({
    body: { email, password: "correct horse battery", name: email },
    returnHeaders: true,
  });
  const cookie = headers
    .getSetCookie()
    .map((entry) => entry.split(";")[0])
    .join("; ");
  return new Headers({ cookie });
}

/** Signs a new user up and returns the API as called with their cookie. */
async function signedIn(email: string) {
  return clientFor(await signUp(email));
}

// The server render keeps one client; each call must be its own request's.
test("one in-process client answers each call as that call's request", async () => {
  const ada = await signUp("ada@example.com");
  let current = ada;
  const client = createApiClient(services, () => current);
  await client.items.create({ title: "Ada's" });
  current = new Headers();
  await expect(client.items.list()).rejects.toMatchObject({
    code: "UNAUTHORIZED",
  });
  current = ada;
  expect((await client.items.list()).map((item) => item.title)).toEqual([
    "Ada's",
  ]);
});

describe("items", () => {
  test("a user creates Items and lists only their own, newest first", async () => {
    const ada = await signedIn("ada@example.com");
    const bob = await signedIn("bob@example.com");
    await ada.items.create({ title: " First " });
    await ada.items.create({ title: "Second" });
    await bob.items.create({ title: "Bob's" });

    const items = await ada.items.list();
    expect(items.map((item) => [item.title, item.status])).toEqual([
      ["Second", "open"],
      ["First", "open"],
    ]);
  });

  test("signed-out callers are refused with a message for users", async () => {
    const anonymous = clientFor(new Headers());
    await expect(anonymous.items.list()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      defined: true,
      message: "Sign in to continue.",
    });
  });

  test("an empty title is refused with the domain's reason", async () => {
    const ada = await signedIn("ada@example.com");
    await expect(ada.items.create({ title: "  " })).rejects.toMatchObject({
      code: "INVALID_TITLE",
      defined: true,
      message: "Enter a title.",
    });
  });

  test("only the owner sets an Item's status, idempotently", async () => {
    const ada = await signedIn("ada@example.com");
    const bob = await signedIn("bob@example.com");
    const { id } = await ada.items.create({ title: "Task" });
    await expect(
      bob.items.setStatus({ id, status: "done" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND", message: "Item not found." });

    await ada.items.setStatus({ id, status: "done" });
    await ada.items.setStatus({ id, status: "done" });
    expect((await ada.items.list())[0]?.status).toBe("done");
    await ada.items.setStatus({ id, status: "open" });
    expect((await ada.items.list())[0]?.status).toBe("open");
  });
});

describe("over HTTP", () => {
  /** The browser's client, as src/orpc.ts builds it, sending `cookie`. */
  function browserClient(cookie: Headers): RouterClient<typeof router> {
    const handle = createRpcHandler(services);
    return createORPCClient(
      new RPCLink({
        url: `${origin}${rpcPath}`,
        headers: Object.fromEntries(cookie),
        plugins: [new SimpleCsrfProtectionLinkPlugin()],
        fetch: (request) => handle(request),
      }),
    );
  }

  test("the browser's client calls the API with its cookie", async () => {
    const ada = browserClient(await signUp("ada@example.com"));
    await ada.items.create({ title: "Over HTTP" });
    expect((await ada.items.list()).map((item) => item.title)).toEqual([
      "Over HTTP",
    ]);
  });

  // A page on another site can post a form to /api/rpc, and the browser
  // sends the session cookie with it; it cannot add a custom header.
  test("a cross-site form post with the cookie is refused", async () => {
    const cookie = await signUp("ada@example.com");
    const form = new FormData();
    form.set("data", JSON.stringify({ json: { title: "Forged" } }));
    const response = await createRpcHandler(services)(
      new Request(`${origin}${rpcPath}/items/create`, {
        method: "POST",
        headers: {
          cookie: cookie.get("cookie") ?? "",
          origin: "https://evil.example",
        },
        body: form,
      }),
    );
    expect(response.status).toBe(403);
    expect(await clientFor(cookie).items.list()).toEqual([]);
  });
});

describe("logging", () => {
  test("refusals the caller handles are not logged; faults are", async () => {
    await expect(clientFor(new Headers()).items.list()).rejects.toThrow();
    const ada = await signedIn("ada@example.com");
    await expect(ada.items.create({ title: " " })).rejects.toThrow();
    expect(logged).toEqual([]);

    await stopDatabase();
    await expect(ada.items.list()).rejects.toThrow();
    expect(logged.some((line) => line.startsWith("Call failed"))).toBe(true);
  });

  /** Signs in through Better Auth's HTTP handler. */
  function signInOverHttp(password: string) {
    return createAuthHandler(
      auth,
      services.log,
    )(
      new Request(`${origin}/api/auth/sign-in/email`, {
        method: "POST",
        headers: { "content-type": "application/json", origin },
        body: JSON.stringify({ email: "ada@example.com", password }),
      }),
    );
  }

  test("a wrong password is Better Auth's answer, not a fault", async () => {
    await signUp("ada@example.com");
    expect((await signInOverHttp("not the password")).status).toBe(401);
    // Better Auth notes the failed attempt itself ("Invalid password").
    expect(logged.some((line) => line.startsWith("Auth request failed"))).toBe(
      false,
    );
  });

  test("Better Auth's failed queries are logged without their parameters", async () => {
    const printed = spyOn(console, "error");
    await stopDatabase();
    expect((await signInOverHttp("correct horse battery")).status).toBe(500);
    expect(logged.some((line) => line.startsWith("Auth request failed"))).toBe(
      true,
    );
    expect(logged.join("\n")).not.toContain("ada@example.com");
    expect(printed).not.toHaveBeenCalled();
    printed.mockRestore();
  });
});
