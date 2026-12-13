// Prepares this checkout's local Convex deployment for `bun run dev`. It
// creates the deployment on first run (no Convex account: its data lives in
// packages/backend/.convex), sets the variables convex/env.ts requires when
// they are missing, and pushes the functions once. Rerunning it changes
// nothing that is already in place. Development only; deployed environments
// set their variables with `bunx convex env set`.

import { fileURLToPath } from "node:url";

const backendDir = fileURLToPath(new URL("../", import.meta.url));
const envLocalPath = `${backendDir}.env.local`;
// Anonymous mode runs the CLI without login or prompts against a local deployment.
const convexEnv = { ...Bun.env, CONVEX_AGENT_MODE: "anonymous" };

type Output = "inherit" | "capture";

async function convex(args: string[], output: Output = "capture") {
  const child = Bun.spawn(["bunx", "convex", ...args], {
    cwd: backendDir,
    env: convexEnv,
    stdout: output === "inherit" ? "inherit" : "pipe",
    stderr: output === "inherit" ? "inherit" : "pipe",
  });
  const [stdout, stderr, code] = await Promise.all([
    output === "capture" ? new Response(child.stdout).text() : "",
    output === "capture" ? new Response(child.stderr).text() : "",
    child.exited,
  ]);
  return { ok: code === 0, stdout, stderr };
}

function fail(stage: string, detail: string, rerun = "bun run setup"): never {
  console.error(
    `Setup failed at: ${stage}\n${detail.trim()}\nFix the cause, then rerun \`${rerun}\`.`,
  );
  process.exit(1);
}

async function envLocalValue(name: string): Promise<string | undefined> {
  const file = Bun.file(envLocalPath);
  if (!(await file.exists())) return undefined;
  const line = (await file.text())
    .split("\n")
    .find((entry) => entry.startsWith(`${name}=`));
  return line?.slice(name.length + 1).trim();
}

function randomSecret(): string {
  return Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString(
    "base64",
  );
}

/** Whether .env.local names a deployment: the CLI's local one or a self-hosted one. */
async function deploymentConfigured(): Promise<boolean> {
  return (
    (await envLocalValue("CONVEX_DEPLOYMENT")) !== undefined ||
    (await envLocalValue("CONVEX_SELF_HOSTED_URL")) !== undefined
  );
}

// 1. The deployment. The first `convex dev --once` writes .env.local; its push
// is expected to fail because the variables below are not set yet.
if (!(await deploymentConfigured())) {
  console.log("Creating the local Convex deployment...");
  const created = await convex(["dev", "--once"]);
  if (!(await deploymentConfigured()))
    fail(
      "create the local Convex deployment",
      created.stderr || created.stdout,
    );
}

// 2. The variables convex/env.ts requires.
const listed = await convex(["env", "list"]);
if (!listed.ok) fail("read the deployment's variables", listed.stderr);
const present = new Set(
  listed.stdout.split("\n").map((line) => line.split("=")[0]),
);
const defaults: Record<string, () => string> = {
  SITE_URL: () => "http://localhost:3000",
  BETTER_AUTH_SECRET: randomSecret,
};
for (const [name, value] of Object.entries(defaults)) {
  if (present.has(name)) continue;
  const set = await convex(["env", "set", name, value()]);
  if (!set.ok) fail(`set ${name}`, set.stderr);
  console.log(`Set ${name} on the deployment.`);
}

// 3. One push, which also regenerates convex/_generated. A running
// `bun run dev` holds the CLI's local deployment (it answers only while that
// runs) and pushes every change itself; a self-hosted backend always answers
// and takes a push at any time.
const url = await envLocalValue("CONVEX_URL");
const selfHosted =
  (await envLocalValue("CONVEX_SELF_HOSTED_URL")) !== undefined;
const devRunning =
  !selfHosted &&
  url !== undefined &&
  (await fetch(`${url}/version`, { signal: AbortSignal.timeout(2000) })
    .then((response) => response.ok)
    .catch(() => false));
if (devRunning)
  console.log("Convex dev is running and pushes functions itself.");
else {
  const pushed = await convex(["dev", "--once"], "inherit");
  if (!pushed.ok) fail("push functions", "See the Convex output above.");
}

console.log(
  `\nReady. Convex deployment: ${url ?? "see packages/backend/.env.local"}\nNext: bun run dev, then open http://localhost:3000`,
);
