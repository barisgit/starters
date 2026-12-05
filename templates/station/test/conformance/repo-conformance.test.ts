// The workspace boundaries hold in this repository, and the scan catches
// each kind of crossing.
import { afterAll, describe, expect, test } from "bun:test";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { policy } from "./policy";
import { scanRepository } from "./scan";

const root = join(import.meta.dir, "../..");
const workspaces = Object.keys(policy.imports);

/** Every fixture made, removed once the tests end. */
const fixtures: string[] = [];
afterAll(() => {
  for (const dir of fixtures) rmSync(dir, { recursive: true, force: true });
});

/** A project with this repository's workspaces plus `files`. */
function fixture(files: Readonly<Record<string, string>>): string {
  const dir = mkdtempSync(join(tmpdir(), "conformance-"));
  fixtures.push(dir);
  const all: Record<string, string> = {
    "package.json": JSON.stringify({ workspaces: ["apps/*", "packages/*"] }),
    ...Object.fromEntries(
      workspaces.map((workspace) => [
        `${workspace}/package.json`,
        JSON.stringify({ name: `@app/${workspace.split("/")[1]}` }),
      ]),
    ),
    ...files,
  };
  for (const [path, source] of Object.entries(all)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), source);
  }
  return dir;
}

describe("workspace boundaries", () => {
  test("the repository keeps them", () => {
    expect(scanRepository(root, policy)).toEqual([]);
  });

  test.each([
    [
      "apps/cli/src/a.ts",
      'import { router } from "@app/core/router";',
      "workspace_import",
    ],
    [
      "apps/cli/src/a.ts",
      'import * as addon from "@app/native";',
      "workspace_import",
    ],
    [
      "apps/cli/src/a.ts",
      'import { x } from "../../server/src/main";',
      "workspace_import",
    ],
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
    expect(scanRepository(fixture({ [file]: source }), policy)).toEqual([
      expect.objectContaining({ file, rule }),
    ]);
  });

  test("accepts allowed imports", () => {
    const source = [
      'import { contract } from "@app/contract";',
      'import { loadEnv } from "@app/runtime/env";',
      'import { z } from "zod";',
    ].join("\n");
    expect(
      scanRepository(fixture({ "apps/cli/src/a.ts": source }), policy),
    ).toEqual([]);
  });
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
