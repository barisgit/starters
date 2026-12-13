// Writes schema.gen.ts from the service's committed OpenAPI document
// (`bun run generate`); codegen.test.ts fails while the two differ.
//
// openapi-typescript builds its output with the TypeScript 5 compiler API,
// which TypeScript 7 no longer ships, so its `typescript` import loads the
// `typescript5` alias instead. The project's own checks stay on 7.
import { plugin } from "bun";
import { join } from "node:path";

export const documentPath = join(
  import.meta.dir,
  "../../../../crates/service/openapi.json",
);
export const schemaPath = join(import.meta.dir, "schema.gen.ts");

const typescript5 = Bun.resolveSync("typescript5", import.meta.dir);
plugin({
  name: "typescript 5 for openapi-typescript",
  setup(build) {
    build.onLoad(
      { filter: /\/node_modules\/typescript\/lib\/version\.cjs$/ },
      () => ({
        contents: `import ts from ${JSON.stringify(typescript5)}; export default ts;`,
        loader: "js",
      }),
    );
  },
});

const header =
  "// Generated from crates/service/openapi.json by `bun run generate`; do not edit.\n\n";

/** The TypeScript the committed document generates. */
export async function generateSchema(): Promise<string> {
  const { default: openapiTS, astToString } = await import(
    "openapi-typescript"
  );
  const document = await Bun.file(documentPath).text();
  return header + astToString(await openapiTS(document));
}

if (import.meta.main) await Bun.write(schemaPath, await generateSchema());
