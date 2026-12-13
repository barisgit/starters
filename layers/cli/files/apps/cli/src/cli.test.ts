// The CLI end to end against the fake server: it auto-starts apps/server
// --fake on a free port with a temp cache (so it never meets a real server;
// both end with the test process), and the tests check the server file's
// lifecycle, the version guard, BUSY with its holder, logs, a server lost
// mid-run and every exit code the CLI owns.
import { afterAll, expect, test } from "bun:test";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { userInfo } from "node:os";
import { join, resolve } from "node:path";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { ContractRouterClient } from "@orpc/contract";
import {
  CONTRACT_HEADER,
  CONTRACT_VERSION,
  type Contract,
} from "@__PROJECT__/contract";
import { isAlive, ServerInfo } from "@__PROJECT__/runtime/server-file";
import { removeTempDirs, tempDir } from "@__PROJECT__/runtime/temp-dirs";
import { z } from "zod";
import { exits } from "./outcome";

const main = resolve(import.meta.dir, "main.ts");
const serverMain = resolve(import.meta.dir, "../../server/src/main.ts");
const cache = await tempDir("cli-test");
const serverFile = join(cache, "server.json");
// The fake servers end with this process, also when a killed run skips afterAll.
const env = {
  ...Bun.env,
  __PROJECT_ENV___CACHE: cache,
  __PROJECT_ENV___PORT: "0",
  __PROJECT_ENV___FAKE_OWNER: String(process.pid),
};

/** One stdout line: a result, an error or a streamed event. */
const Json = z.looseObject({
  ok: z.boolean().optional(),
  type: z.string().optional(),
  devices: z.array(z.unknown()).optional(),
  error: z
    .object({
      code: z.string(),
      message: z.string(),
      data: z.unknown().optional(),
    })
    .optional(),
});
type Json = z.infer<typeof Json>;
type Result = {
  exit: number;
  /** The last stdout line: the result object. */
  json: Json;
  /** Every stdout line, parsed. */
  lines: Json[];
  stdout: string;
  stderr: string;
};

function start(args: string[], extra: Record<string, string> = {}) {
  return Bun.spawn([process.execPath, main, ...args], {
    env: { ...env, ...extra },
    stdout: "pipe",
    stderr: "pipe",
  });
}

async function finish(child: ReturnType<typeof start>): Promise<Result> {
  const [stdout, stderr, exit] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  const lines = stdout
    .trim()
    .split("\n")
    .filter((line) => line.startsWith("{"))
    .map((line) => Json.parse(JSON.parse(line)));
  return { exit, json: lines.at(-1) ?? {}, lines, stdout, stderr };
}

const cli = (...args: string[]) => finish(start(args));
const api = (url: string, version: string): ContractRouterClient<Contract> =>
  createORPCClient(
    new RPCLink({ url: `${url}rpc`, headers: { [CONTRACT_HEADER]: version } }),
  );
const info = () =>
  ServerInfo.parse(JSON.parse(readFileSync(serverFile, "utf8")));

afterAll(() => {
  if (existsSync(serverFile)) process.kill(info().pid, "SIGTERM");
  removeTempDirs();
});

test("devices list --fake starts the fake server in the background, which claims the server file", async () => {
  expect(existsSync(serverFile)).toBe(false);
  const first = await cli("devices", "list", "--fake");
  expect(first.exit).toBe(0);
  expect(first.stderr).toContain("started the fake server");
  expect(first.json.devices).toContainEqual(
    expect.objectContaining({ id: "dev-1", run: null, last: null }),
  );
  const server = info();
  expect(server).toMatchObject({
    contractVersion: CONTRACT_VERSION,
    fake: true,
  });
  expect(isAlive(server.pid)).toBe(true);
  // The next call finds it.
  const second = await cli("server", "start", "--fake");
  expect(second.stderr).not.toContain("started");
  expect(second.json).toMatchObject({
    ok: true,
    running: true,
    pid: server.pid,
  });
  expect(await cli("server", "status")).toMatchObject({
    exit: 0,
    json: { running: true, pid: server.pid, fake: true, compatible: true },
  });
});

test("a second server refuses to start while the first holds the server file", async () => {
  const holder = info();
  const second = Bun.spawn([process.execPath, serverMain, "--fake"], {
    env,
    stderr: "pipe",
  });
  expect(await second.exited).toBe(1);
  expect(await new Response(second.stderr).text()).toContain(
    `another server (pid ${holder.pid})`,
  );
  expect(info()).toEqual(holder);
});

test("run probe prints one summary object; the holder defaults to cli:<user>", async () => {
  const result = await cli("run", "probe", "--device", "dev-1", "--fake");
  expect(result.exit).toBe(0);
  expect(result.lines).toHaveLength(1);
  expect(result.json).toMatchObject({
    ok: true,
    action: "probe",
    device: "dev-1",
    heldBy: `cli:${userInfo().username}`,
    result: { ok: true },
  });
});

test("a run on a busy device, and server stop, are BUSY naming the holder; --stream prints events first", async () => {
  const first = start([
    "run",
    "probe",
    "--device",
    "dev-2",
    "--as",
    "agent-a",
    "--stream",
    "--fake",
  ]);
  // Polled in process, so the BUSY call lands well inside the slow device's probe.
  const server = api(info().url, String(CONTRACT_VERSION));
  const deadline = Date.now() + 5000;
  const held = async (): Promise<void> => {
    const list = await server.devices.list();
    if (list.some((device) => device.id === "dev-2" && device.run !== null))
      return;
    if (Date.now() > deadline)
      throw new Error("the first run never held the device");
    await Bun.sleep(20);
    return held();
  };
  await held();
  const second = await cli(
    "run",
    "probe",
    "--device",
    "dev-2",
    "--as",
    "agent-b",
    "--fake",
  );
  // Both refusals carry the contract's BUSY data, exactly.
  const stop = await cli("server", "stop", "--fake");
  for (const refused of [second, stop]) {
    expect(refused.exit).toBe(exits.BUSY.exit);
    expect(refused.json.error).toMatchObject({ code: "BUSY" });
    expect(refused.json.error?.data).toEqual({
      device: "dev-2",
      heldBy: "agent-a",
      action: "probe",
    });
  }
  const done = await finish(first);
  expect(done).toMatchObject({
    exit: 0,
    json: { ok: true, heldBy: "agent-a" },
  });
  const events = done.lines.slice(0, -1);
  expect(events.map((event) => event.type)).toContain("progress");
  expect(events.at(-1)).toMatchObject({ type: "done", result: { ok: true } });
}, 15_000);

test("logs prints the server log's text lines: the start line and each action, no refusals", async () => {
  const { pid, port } = info();
  const { stdout, exit } = await cli("logs", "--lines", "200");
  expect(exit).toBe(0);
  // `<ISO time> <level> <text>`, without the time.
  const lines = stdout.replaceAll(/^\S+ /gm, "");
  const startLine = `info start __PROJECT__ \\S+ contract v${CONTRACT_VERSION} pid ${pid} port ${port} fake `;
  expect(lines).toMatch(new RegExp(`^${startLine}`, "m"));
  expect(lines).toContain(
    `info action probe on dev-1 started by cli:${userInfo().username}\n`,
  );
  expect(lines).toContain("info action probe on dev-1 ended passed");
  // The BUSY refusal went to its caller only.
  expect(lines).not.toContain("BUSY");
  expect(lines).toContain(`another server (pid ${pid})`);
  expect((await cli("logs", "-n", "2")).stdout.trim().split("\n")).toHaveLength(
    2,
  );
});

test("logs --follow prints new lines as the server writes them", async () => {
  const follower = start(["logs", "-n", "1", "--follow"]);
  const reader = follower.stdout.getReader();
  let seen = "";
  /** Reads the follower's output until it holds `wanted`; fails after 10 s. */
  const until = async (
    wanted: string,
    deadline = Date.now() + 10_000,
  ): Promise<void> => {
    if (seen.includes(wanted)) return;
    if (Date.now() > deadline)
      throw new Error(`logs --follow never printed '${wanted}': ${seen}`);
    const { value } = await reader.read();
    seen += new TextDecoder().decode(value);
    return until(wanted, deadline);
  };
  await until("\n"); // the last line: following starts from its end
  await cli(
    "run",
    "probe",
    "--device",
    "dev-1",
    "--as",
    "follow-check",
    "--fake",
  );
  await until("action probe on dev-1 started by follow-check\n");
  await until("action probe on dev-1 ended passed");
  follower.kill("SIGINT");
  reader.releaseLock();
  expect(await follower.exited).toBe(0);
}, 15_000);

test("a bad __PROJECT_ENV___* value is a USAGE error naming it, before any server starts", async () => {
  const result = await finish(
    start(["devices", "list", "--fake"], { __PROJECT_ENV___PORT: "eighty" }),
  );
  expect(result.exit).toBe(exits.USAGE.exit);
  expect(result.json.error?.code).toBe("USAGE");
  expect(result.json.error?.message).toContain('__PROJECT_ENV___PORT="eighty"');
});

test("--help prints stricli's help as plain text with examples; the top level adds the exit codes", async () => {
  const top = await cli("--help");
  expect(top.exit).toBe(0);
  expect(top.stdout).toContain("devices");
  expect(top.stdout).toContain("BUSY");
  expect((await cli("help")).stdout).toBe(top.stdout);
  const probe = await cli("run", "probe", "--help");
  expect(probe.exit).toBe(0);
  expect(probe.stdout).toContain("--device");
  expect(probe.stdout).toContain("Examples:");
  for (const { stdout } of [top, probe]) {
    expect(stdout).not.toContain("\u001b[");
    expect(stdout).not.toMatch(/[ \t]$/m);
  }
});

test.each([
  ["an unknown command", ["nonsense"], "USAGE"],
  ["a group without its subcommand", ["server"], "USAGE"],
  ["an unknown flag", ["devices", "list", "--bogus"], "USAGE"],
  ["a boolean flag with a value", ["devices", "list", "--fake=yes"], "USAGE"],
  ["a short boolean flag with a value", ["logs", "-f=no"], "USAGE"],
  ["a negated boolean flag", ["devices", "list", "--no-fake"], "USAGE"],
  ["a flag before the command", ["--fake", "devices", "list"], "USAGE"],
  ["an extra argument", ["devices", "list", "extra"], "USAGE"],
  ["a missing required flag", ["run", "probe", "--fake"], "USAGE"],
  ["a flag without its value", ["run", "probe", "--device"], "USAGE"],
  [
    "passes out of range",
    ["run", "probe", "--device", "dev-1", "--passes", "9"],
    "USAGE",
  ],
  [
    "a device id that is not one",
    ["run", "probe", "--device", "Dev 1"],
    "USAGE",
  ],
  [
    "--as page, the page's own name",
    ["run", "probe", "--device", "dev-1", "--as", "page"],
    "USAGE",
  ],
  ["--lines that is not a number", ["logs", "--lines", "x"], "USAGE"],
  [
    "a device not attached",
    ["run", "probe", "--device", "dev-9", "--fake"],
    "NO_DEVICE",
  ],
  [
    "a failed probe",
    ["run", "probe", "--device", "dev-3", "--fake"],
    "ACTION_FAILED",
  ],
] as const)(
  "%s exits with its code and a JSON error",
  async (_, args, code) => {
    const result = await cli(...args);
    expect(result.lines).toHaveLength(1);
    expect(result.json.error?.code).toBe(code);
    expect(result.exit).toBe(exits[code].exit);
  },
);

test("a server of the other mode is SERVER_MODE, for a call and for server stop", async () => {
  const server = info();
  // The fake server's file rewritten as a real one: nothing real starts or is stopped.
  writeFileSync(serverFile, JSON.stringify({ ...server, fake: false }));
  try {
    const list = await cli("devices", "list", "--fake");
    const stop = await cli("server", "stop", "--fake", "--force");
    for (const result of [list, stop]) {
      expect(result.json.error?.code).toBe("SERVER_MODE");
      expect(result.exit).toBe(exits.SERVER_MODE.exit);
    }
    expect(isAlive(server.pid)).toBe(true);
  } finally {
    writeFileSync(serverFile, JSON.stringify(server));
  }
  const real = await cli("devices", "list");
  expect(real.json.error).toMatchObject({
    code: "SERVER_MODE",
    data: { server: "fake" },
  });
});

test("a server of another contract version is SERVER_OUTDATED, from its file and from the server", async () => {
  const server = info();
  const refusal = await api(server.url, "999")
    .devices.list()
    .then(
      () => null,
      (error: unknown) => error,
    );
  expect(refusal).toMatchObject({
    code: "SERVER_OUTDATED",
    data: { server: CONTRACT_VERSION, client: 999 },
  });
  writeFileSync(
    serverFile,
    JSON.stringify({ ...server, contractVersion: CONTRACT_VERSION + 1 }),
  );
  try {
    const result = await cli("devices", "list", "--fake");
    expect(result.exit).toBe(exits.SERVER_OUTDATED.exit);
    expect(result.json.error).toMatchObject({
      data: { server: CONTRACT_VERSION + 1 },
    });
    expect((await cli("server", "status")).json).toMatchObject({
      compatible: false,
    });
  } finally {
    writeFileSync(serverFile, JSON.stringify(server));
  }
});

test("the page's origin may call the API; another origin is refused with 403", async () => {
  const { url } = info();
  const call = (origin: string) =>
    fetch(`${url}rpc/devices/list`, {
      method: "POST",
      headers: {
        origin,
        "content-type": "application/json",
        [CONTRACT_HEADER]: "1",
      },
      body: "{}",
    });
  expect((await call(url.slice(0, -1))).status).toBe(200);
  expect((await call("https://evil.example")).status).toBe(403);
});

test("server stop ends the server, which removes its file; a stale file is never signalled", async () => {
  const server = info();
  const { pid } = server;
  expect(await cli("server", "stop", "--fake")).toMatchObject({
    exit: 0,
    json: { stopped: true, pid },
  });
  expect(isAlive(pid)).toBe(false);
  expect(existsSync(serverFile)).toBe(false);
  expect((await cli("server", "stop")).json).toMatchObject({
    ok: true,
    stopped: false,
  });
  // A file left by a killed server: no server runs.
  const gone = Bun.spawn(["true"]);
  await gone.exited;
  writeFileSync(serverFile, JSON.stringify({ ...server, pid: gone.pid }));
  expect((await cli("server", "status")).json).toMatchObject({
    ok: true,
    running: false,
  });
  // Its PID reused by another process, which does not answer: removed, not killed.
  const other = Bun.spawn(["sleep", "30"]);
  writeFileSync(
    serverFile,
    JSON.stringify({ ...server, pid: other.pid, url: "http://127.0.0.1:1/" }),
  );
  expect((await cli("server", "stop", "--fake", "--force")).json).toMatchObject(
    { stopped: false },
  );
  expect(existsSync(serverFile)).toBe(false);
  expect(isAlive(other.pid)).toBe(true);
  other.kill();
});

test("CLIs starting at once share one server", async () => {
  const results = await Promise.all(
    [1, 2, 3].map(() => cli("devices", "list", "--fake")),
  );
  expect(results.map((result) => result.exit)).toEqual([0, 0, 0]);
  const { pid } = info();
  expect(
    results.filter((result) => result.stderr.includes(`(pid ${pid})`)),
  ).toHaveLength(1);
  expect((await cli("server", "stop", "--fake")).json).toMatchObject({
    stopped: true,
    pid,
  });
}, 15_000);

test("a server stopped mid-stream is SERVER_UNAVAILABLE, not ERROR", async () => {
  // dev-2's slow link over five passes outlasts the stop by far.
  const run = start([
    "run",
    "probe",
    "--device",
    "dev-2",
    "--passes",
    "5",
    "--stream",
    "--fake",
  ]);
  const reader = run.stdout.getReader();
  const decoder = new TextDecoder();
  const rest = async (text: string): Promise<string> => {
    const { done, value } = await reader.read();
    return done ? text : rest(text + decoder.decode(value));
  };
  const first = await reader.read();
  expect(decoder.decode(first.value)).toContain('"type":"phase"');
  // As a restart or a crash would: the run still holds dev-2, so server stop refuses.
  process.kill(info().pid, "SIGTERM");
  const last = (await rest("")).trim().split("\n").at(-1) ?? "";
  expect(await run.exited).toBe(exits.SERVER_UNAVAILABLE.exit);
  expect(Json.parse(JSON.parse(last)).error).toMatchObject({
    code: "SERVER_UNAVAILABLE",
    message: expect.stringContaining("mid-call"),
  });
}, 15_000);

test("a server that cannot listen is SERVER_UNAVAILABLE, and logs why", async () => {
  const blocker = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: () => new Response(""),
  });
  const { port } = blocker;
  const result = await finish(
    start(["devices", "list", "--fake"], { __PROJECT_ENV___PORT: String(port) }),
  );
  await blocker.stop();
  expect(result.json.error).toMatchObject({ code: "SERVER_UNAVAILABLE" });
  expect(result.exit).toBe(exits.SERVER_UNAVAILABLE.exit);
  const log = join(cache, "server.log");
  expect(result.json.error?.data).toMatchObject({
    log,
    output: join(cache, "server.out"),
  });
  // The earlier start's output survives one more start.
  expect(existsSync(join(cache, "server.out.1"))).toBe(true);
  expect(readFileSync(log, "utf8")).toContain(
    `error not started: cannot listen on 127.0.0.1:${port}`,
  );
  expect(existsSync(serverFile)).toBe(false);
}, 15_000);
