// The drift check: the committed types are what the committed document
// generates. The document's own check is the Rust test beside it.
import { expect, test } from "bun:test";
import { generateSchema, schemaPath } from "./codegen";

test("schema.gen.ts matches crates/service/openapi.json; else `bun run generate`", async () => {
  expect(await Bun.file(schemaPath).text()).toBe(await generateSchema());
});
