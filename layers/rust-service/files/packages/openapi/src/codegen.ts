// Writes schema.gen.ts from the service's committed OpenAPI document
// (`bun run generate`); codegen.test.ts fails while the two differ.
//
// openapi-typescript builds its output with the TypeScript 5 compiler API,
// which TypeScript 7 no longer ships: this package pins typescript 5 for
// it, and the project's own checks stay on 7.
import { join } from "node:path";
import openapiTS, { astToString } from "openapi-typescript";

export const documentPath = join(
  import.meta.dir,
  "../../../crates/service/openapi.json",
);
export const schemaPath = join(import.meta.dir, "schema.gen.ts");

const header =
  "// Generated from crates/service/openapi.json by `bun run generate`; do not edit.\n\n";

/** The TypeScript the committed document generates. */
export async function generateSchema(): Promise<string> {
  const document = await Bun.file(documentPath).text();
  return header + astToString(await openapiTS(document));
}

if (import.meta.main) await Bun.write(schemaPath, await generateSchema());
