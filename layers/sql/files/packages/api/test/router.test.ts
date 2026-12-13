import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import type { Database } from "@__PROJECT__/db";
import { createTestDatabase } from "@__PROJECT__/db/testing";
import { type Auth, createAuth } from "../src/auth";
import { createLogger } from "../src/log";
import { createApiClient } from "../src/router";

let db: Database;
let auth: Auth;
beforeEach(async () => {
  db = await createTestDatabase();
  auth = createAuth({
    database: db.auth,
    baseURL: "http://localhost:3000",
    secret: "test-secret-at-least-32-characters-long",
  });
});
afterEach(() => db.close());

/** The API as called by a request with `headers`. */
function clientFor(headers: Headers) {
  return createApiClient(
    { auth, items: db.items, log: createLogger("error", () => undefined) },
    () => headers,
  );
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
  const client = createApiClient(
    { auth, items: db.items, log: createLogger("error", () => undefined) },
    () => current,
  );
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
