// The workspace boundaries hold in this repository, and the scan catches
// each kind of crossing. Each layer's own boundaries have their own test.
import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { scanFixture } from "./fixture";
import { policy } from "./policy";
import { type BoundaryPolicy, scanRepository } from "./scan";

test("the repository keeps its boundaries", () => {
  expect(scanRepository(join(import.meta.dir, "../.."), policy)).toEqual([]);
});

describe("the scan", () => {
  const sample: BoundaryPolicy = {
    imports: {
      "apps/site": ["packages/api"],
      "packages/api": [],
      "packages/model": [],
    },
    surfaces: { "packages/api": ["client"] },
  };

  test.each([
    [
      "apps/site/src/a.ts",
      'import { x } from "@app/model";',
      "workspace_import",
    ],
    [
      "packages/api/src/a.ts",
      'export * from "../../../apps/site/src/b";',
      "workspace_import",
    ],
    [
      "apps/site/src/a.ts",
      'import { x } from "@app/api/server";',
      "private_path",
    ],
    [
      "apps/site/src/a.ts",
      'const x = await import("../../../packages/api/server");',
      "private_path",
    ],
    [
      "apps/site/src/a.ts",
      'import { x } from "@app/api/clientx";',
      "private_path",
    ],
  ])("rejects %s: %s", (file, source, rule) => {
    expect(scanFixture(sample, { [file]: source })).toEqual([
      expect.objectContaining({ file, rule }),
    ]);
  });

  test("accepts allowed imports and ignores comments", () => {
    const source = [
      'import { client } from "@app/api/client";',
      'import { z } from "zod";',
      '// import { x } from "@app/model";',
    ].join("\n");
    expect(scanFixture(sample, { "apps/site/src/a.ts": source })).toEqual([]);
  });

  test("a workspace missing from the policy is reported", () => {
    expect(
      scanFixture(sample, {
        "packages/extra/package.json": JSON.stringify({ name: "@app/extra" }),
      }),
    ).toEqual([expect.objectContaining({ rule: "unlisted_workspace" })]);
  });
});
