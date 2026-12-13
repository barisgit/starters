// The drift check: the committed types are what the committed document
// generates. The document's own check is the Rust test beside it.
import { expect, test } from "bun:test";
import { generateSchema, schemaPath, typeOf } from "./codegen";

test("schema.gen.ts matches crates/service/openapi.json; else `bun run generate`", async () => {
  expect(await Bun.file(schemaPath).text()).toBe(await generateSchema());
});

test("an optional schemars field is a union with null", () => {
  const status = { $ref: "#/components/schemas/Status" };
  expect(typeOf({ anyOf: [status, { type: "null" }] })).toBe(
    'components["schemas"]["Status"] | null',
  );
  expect(typeOf({ type: "array", items: { type: ["string", "null"] } })).toBe(
    "(string | null)[]",
  );
});

test("a schema the generator does not know fails generation", () => {
  const allOf = JSON.parse('{ "allOf": [{ "type": "string" }] }');
  expect(() => typeOf(allOf)).toThrow("unsupported schema keyword allOf");
  expect(() => typeOf({ type: "file" })).toThrow("unsupported schema");
  // schemars' flattened enum: the object's own fields beside the variants.
  const flattened = {
    type: "object",
    properties: { kind: { type: "string" } },
    oneOf: [{ type: "object" }],
  };
  expect(() => typeOf(flattened)).toThrow("combining oneOf, structure, type");
});
