// The stores and Better Auth on a migrated PGlite database: ownership
// scoping, and sign-up and sign-in on the schema's auth tables.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { betterAuth } from "better-auth/minimal";
import type { Database } from "../src";
import { createTestDatabase } from "../src/testing";

let db: Database;
beforeEach(async () => {
  db = await createTestDatabase();
});
afterEach(() => db.close());

/** Signs a user up through Better Auth on these tables; returns their id. */
async function signUp(email: string): Promise<string> {
  const auth = betterAuth({
    baseURL: "http://localhost:3000",
    secret: "test-secret-at-least-32-characters-long",
    database: db.auth,
    emailAndPassword: { enabled: true },
  });
  const { user } = await auth.api.signUpEmail({
    body: { email, password: "correct horse battery", name: "Test" },
  });
  const signedIn = await auth.api.signInEmail({
    body: { email, password: "correct horse battery" },
  });
  expect(signedIn.user.id).toBe(user.id);
  return user.id;
}

test("an owner lists only their own items, newest first", async () => {
  const ada = await signUp("ada@example.com");
  const bob = await signUp("bob@example.com");
  await db.items.create(ada, { title: "First", status: "open" });
  await db.items.create(ada, { title: "Second", status: "open" });
  await db.items.create(bob, { title: "Bob's", status: "open" });

  const listed = await db.items.list(ada);
  expect(listed.map((item) => item.title)).toEqual(["Second", "First"]);
});

test("only the owner changes an item's status", async () => {
  const ada = await signUp("ada@example.com");
  const bob = await signUp("bob@example.com");
  const item = await db.items.create(ada, { title: "Task", status: "open" });

  expect(await db.items.setStatus(bob, item.id, "done")).toBeNull();
  expect((await db.items.setStatus(ada, item.id, "done"))?.status).toBe("done");
  expect((await db.items.list(ada))[0]?.status).toBe("done");
});
