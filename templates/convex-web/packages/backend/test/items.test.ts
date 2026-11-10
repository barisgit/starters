import { describe, expect, test } from "bun:test";
import { api } from "../convex/_generated/api";
import { backend } from "./harness";

describe("items", () => {
  test("a user creates Items and lists only their own, newest first", async () => {
    const t = backend();
    const ada = t.withIdentity({ subject: "ada" });
    const bob = t.withIdentity({ subject: "bob" });
    await ada.mutation(api.items.create, { title: " First " });
    await ada.mutation(api.items.create, { title: "Second" });
    await bob.mutation(api.items.create, { title: "Bob's" });

    const items = await ada.query(api.items.list, {});
    expect(items.map((item) => [item.title, item.status])).toEqual([
      ["Second", "open"],
      ["First", "open"],
    ]);
  });

  test("signed-out callers are refused", async () => {
    const t = backend();
    await expect(t.query(api.items.list, {})).rejects.toThrow("Sign in");
    await expect(t.mutation(api.items.create, { title: "x" })).rejects.toThrow(
      "Sign in",
    );
  });

  test("an empty title is refused", async () => {
    const ada = backend().withIdentity({ subject: "ada" });
    await expect(
      ada.mutation(api.items.create, { title: "  " }),
    ).rejects.toThrow("Enter a title.");
  });

  test("only the owner sets an Item's status, idempotently", async () => {
    const t = backend();
    const ada = t.withIdentity({ subject: "ada" });
    const id = await ada.mutation(api.items.create, { title: "Task" });
    await expect(
      t
        .withIdentity({ subject: "bob" })
        .mutation(api.items.setStatus, { id, status: "done" }),
    ).rejects.toThrow("Item not found.");

    await ada.mutation(api.items.setStatus, { id, status: "done" });
    await ada.mutation(api.items.setStatus, { id, status: "done" });
    const [item] = await ada.query(api.items.list, {});
    expect(item?.status).toBe("done");
    await ada.mutation(api.items.setStatus, { id, status: "open" });
    expect((await ada.query(api.items.list, {}))[0]?.status).toBe("open");
  });
});
