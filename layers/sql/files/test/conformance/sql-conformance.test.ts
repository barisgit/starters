// The web app reaches the database only through the API: it imports the
// contract, the API's server entry, domain and ui, never packages/db. The
// contract imports only zod, the oRPC contract and domain, so the browser
// can load it; the journeys import no app.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { scanFixture } from "./fixture";
import { policy } from "./policy";

const root = join(import.meta.dir, "../..");

test.each([
  ["apps/web/src/a.ts", 'import { x } from "@app/db";', "workspace_import"],
  [
    "apps/web/src/a.ts",
    'import { router } from "@app/api/src/router";',
    "private_path",
  ],
  [
    "apps/e2e/journeys/a.ts",
    'import { x } from "@app/web/src/b";',
    "workspace_import",
  ],
  [
    "packages/contract/src/a.ts",
    'import { x } from "@app/db";',
    "workspace_import",
  ],
  [
    "packages/domain/src/a.ts",
    'import { x } from "@app/ui";',
    "workspace_import",
  ],
])("rejects %s: %s", (file, source, rule) => {
  expect(scanFixture(policy, { [file]: source })).toEqual([
    expect.objectContaining({ file, rule }),
  ]);
});

test("the web app may import the contract, the API's server entry, domain and ui", () => {
  const source = [
    'import type { Contract } from "@app/contract";',
    'import { api } from "@app/api/server";',
    'import { itemStatuses } from "@app/domain";',
    'import { Button } from "@app/ui";',
  ].join("\n");
  expect(scanFixture(policy, { "apps/web/src/a.ts": source })).toEqual([]);
});

test("the contract imports only zod, the oRPC contract and domain, so the browser can load it", () => {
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
  expect([...new Set(imports)].sort()).toEqual(
    ["@__PROJECT__/domain", "@orpc/contract", "zod"].sort(),
  );
});
