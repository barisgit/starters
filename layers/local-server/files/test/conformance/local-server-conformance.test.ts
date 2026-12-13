// Only the server reaches devices: it alone imports core (the router and
// actions) and the native addon. contract, runtime and native import no other
// workspace, and the contract stays loadable by any client.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { scanFixture } from "./fixture";
import { policy } from "./policy";

const root = join(import.meta.dir, "../..");

test.each([
  [
    "packages/contract/src/a.ts",
    'import { x } from "@app/runtime/env";',
    "workspace_import",
  ],
  [
    "packages/core/src/a.ts",
    'import { x } from "@app/ui/button";',
    "workspace_import",
  ],
  [
    "apps/server/src/a.ts",
    'import { x } from "@app/core/src/probe";',
    "private_path",
  ],
  [
    "apps/server/src/a.ts",
    'import { x } from "../../../packages/runtime/src/x";',
    "private_path",
  ],
])("rejects %s: %s", (file, source, rule) => {
  expect(scanFixture(policy, { [file]: source })).toEqual([
    expect.objectContaining({ file, rule }),
  ]);
});

test("the contract imports only zod and the oRPC contract, so any client can load it", () => {
  const imports = [
    ...new Bun.Glob("packages/contract/src/**/*.ts").scanSync({ cwd: root }),
  ]
    .flatMap((file) =>
      [
        ...readFileSync(join(root, file), "utf8").matchAll(
          /\bfrom\s*"([^"]+)"/g,
        ),
      ].map((match) => match[1] ?? ""),
    )
    .filter((specifier) => !specifier.startsWith("."));
  expect([...new Set(imports)].sort()).toEqual(["@orpc/contract", "zod"]);
});
