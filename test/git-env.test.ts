// A pre-commit hook runs with GIT_DIR and GIT_INDEX_FILE set. Run from a
// linked worktree, a `git init` that inherited them reinitialized the main
// repository as bare (core.bare=true). `new` must create its own repository.
import { expect, test } from "bun:test";
import { chmod } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tempDir, writeTree } from "./helpers";

const cli = resolve(import.meta.dir, "../src/cli.ts");

// This test runs inside this repository's own pre-commit hook, so its git
// commands drop the hook's GIT_* variables as well.
const env = Object.fromEntries(
  Object.entries(Bun.env).filter(([key]) => !key.startsWith("GIT_")),
);

/** A shell word: `path` in single quotes. */
const quote = (path: string) => `'${path.replaceAll("'", `'\\''`)}'`;

async function git(cwd: string, ...args: string[]): Promise<string> {
  const child = Bun.spawn(
    [
      "git",
      "-c",
      "user.name=test",
      "-c",
      "user.email=test@example.com",
      "-c",
      "commit.gpgsign=false",
      ...args,
    ],
    { cwd, env, stdout: "pipe", stderr: "pipe" },
  );
  const [out, err, code] = await Promise.all([
    child.stdout.text(),
    child.stderr.text(),
    child.exited,
  ]);
  if (code !== 0) throw new Error(`git ${args.join(" ")}: ${err}`);
  return out.trim();
}

test("`new` from a hook in a linked worktree leaves the main repository non-bare", async () => {
  const root = await tempDir();
  const main = join(root, "main");
  const worktree = join(root, "worktree");
  const target = join(root, "generated");
  await writeTree(main, {
    "README.md": "main\n",
    ".hooks/pre-commit": `#!/bin/sh\nset -e\nbun ${quote(cli)} new ${quote(target)}\n`,
  });
  await chmod(join(main, ".hooks/pre-commit"), 0o755);
  await git(main, "init", "-q", "-b", "main");
  await git(main, "add", "-A");
  await git(main, "commit", "-q", "-m", "init");
  await git(main, "worktree", "add", "-q", worktree, "-b", "work");
  await writeTree(worktree, { "change.md": "change\n" });
  await git(worktree, "add", "change.md");

  await git(worktree, "-c", "core.hooksPath=.hooks", "commit", "-q", "-m", "c");

  expect(await git(main, "config", "--bool", "core.bare")).toBe("false");
  expect(await git(target, "rev-parse", "--git-dir")).toBe(".git");
});
