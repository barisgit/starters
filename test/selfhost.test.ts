import { expect, test } from "bun:test";
import { chmod, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { applyLayer } from "../src/apply";
import { build, newProject, tempDir } from "./helpers";

/** A convex project with the convex-selfhost recipe added. */
async function selfhostProject(): Promise<string> {
  const { project, registry } = await build(["convex"]);
  const recipe = registry.get("convex-selfhost");
  if (recipe === undefined) throw new Error("no convex-selfhost layer");
  const adding = newProject(project.root, "report");
  await applyLayer(adding, recipe);
  expect(adding.gaps).toEqual([]);
  return project.root;
}

// Exercise the emitted commands, not a second implementation of their identity.
test("selfhost commands isolate checkouts and refresh the admin key after reset", async () => {
  const root = await tempDir();
  {
    const bin = join(root, "bin");
    await mkdir(bin);
    const log = join(root, "docker.log");
    await Bun.write(
      join(bin, "docker"),
      `#!/bin/sh\nprintf '%s\\n' "$*" >> "$DOCKER_LOG"\ncase "$*" in *generate_admin_key.sh*) echo fresh-key;; esac\n`,
    );
    await chmod(join(bin, "docker"), 0o755);
    const identities: string[] = [];
    const { PATH: searchPath } = Bun.env;
    for (const _checkout of ["main", "worktree"]) {
      const target = await selfhostProject();
      const envPath = join(target, "packages/backend/.env.local");
      await Bun.write(
        envPath,
        "KEEP_ME=yes\nCONVEX_SELF_HOSTED_URL=http://127.0.0.1:3210\nCONVEX_SELF_HOSTED_ADMIN_KEY=deleted-instance-key\n",
      );
      for (const args of [
        ["selfhost:up"],
        ["selfhost:down", "--volumes"],
        ["selfhost:up"],
        ["selfhost:logs"],
      ]) {
        const child = Bun.spawn([process.execPath, "run", ...args], {
          cwd: target,
          env: { ...Bun.env, PATH: `${bin}:${searchPath}`, DOCKER_LOG: log },
          stdout: "pipe",
          stderr: "pipe",
        });
        const stderr = await new Response(child.stderr).text();
        expect(await child.exited, stderr).toBe(0);
      }
      const env = await Bun.file(envPath).text();
      expect(env).toContain("CONVEX_SELF_HOSTED_ADMIN_KEY=fresh-key");
      expect(env).toContain("KEEP_ME=yes");
      expect(env).toContain("CONVEX_SITE_URL_SELFHOST=http://127.0.0.1:3211");
      const calls = (await Bun.file(log).text()).trim().split("\n");
      expect(
        calls.filter((call) => call.includes("generate_admin_key.sh")),
      ).toHaveLength(2);
      const projects = calls.map(
        (call) => call.match(/(?:^| )-p ([a-z0-9-]+)/)?.[1],
      );
      expect(projects.every((project) => project !== undefined)).toBe(true);
      expect(new Set(projects).size).toBe(1);
      const identity = projects[0];
      if (identity === undefined) throw new Error("Missing Compose identity");
      identities.push(identity);
      await Bun.write(log, "");
    }
    expect(new Set(identities).size).toBe(2);
  }
});
