// `add` replaces a file a layer lists in `replaces` only while the project's
// copy is still what `new` generated, on real layers and real projects.
import { expect, test } from "bun:test";
import { join } from "node:path";
import { addLayer, createProject } from "../src/commands";
import { tempDir } from "./helpers";

async function convexProject(): Promise<string> {
  const target = join(await tempDir(), "app");
  await createProject({ target, name: "demo-app", layers: ["convex"] });
  return target;
}

const read = (root: string, path: string) => Bun.file(join(root, path)).text();

test("every recipe added to a fresh convex project leaves nothing to do", async () => {
  const root = await convexProject();
  for (const layer of ["i18n", "storybook", "convex-selfhost"]) {
    const { gaps } = await addLayer({ root, layer });
    expect(gaps).toEqual([]);
  }
  expect(await read(root, "apps/web/src/shell/AppShell.tsx")).toContain(
    "LocaleMenu",
  );
  expect(await read(root, "apps/web/src/env.ts")).toContain(
    "CONVEX_SITE_URL_SELFHOST",
  );
}, 60_000);

test("a file the run itself wrote is replaced: web, then add i18n", async () => {
  const root = join(await tempDir(), "app");
  await createProject({ target: root, name: "demo-app", layers: ["web"] });
  const { gaps, plan } = await addLayer({ root, layer: "i18n" });
  expect(plan.apply.map((layer) => layer.name)).toEqual([
    "web-app",
    "convex",
    "i18n",
  ]);
  expect(gaps).toEqual([]);
  expect(await read(root, "apps/web/src/shell/AppShell.tsx")).toContain(
    "LocaleMenu",
  );
}, 60_000);

test("a file the project changed is kept and reported", async () => {
  const root = await convexProject();
  const shell = "apps/web/src/shell/AppShell.tsx";
  const edited = `${await read(root, shell)}// the project's own line\n`;
  await Bun.write(join(root, shell), edited);
  const { gaps } = await addLayer({ root, layer: "i18n" });
  expect(gaps).toEqual([
    expect.objectContaining({ layer: "i18n", path: shell, problem: "exists" }),
  ]);
  expect(await read(root, shell)).toBe(edited);
  expect(await read(root, "apps/web/src/items/ItemsPage.tsx")).toContain(
    "useTranslation",
  );
}, 60_000);
