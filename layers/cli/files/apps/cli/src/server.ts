// Finding, starting and stopping the server, like adb: the server file names
// the running server; when there is none, the CLI starts apps/server headless
// in the background (its console in <cache>/server.out, the previous start's
// in server.out.1) and waits for its file. The CLI only talks HTTP to it: the
// server is the one process that touches devices.
import { spawn } from "node:child_process";
import { mkdirSync, openSync, readFileSync, renameSync } from "node:fs";
import { join, resolve } from "node:path";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { ContractRouterClient } from "@orpc/contract";
import {
  CONTRACT_HEADER,
  CONTRACT_VERSION,
  type Contract,
} from "@__PROJECT__/contract";
import type { Env } from "@__PROJECT__/runtime/env";
import {
  isAlive,
  readServerFile,
  removeStaleServerFile,
  type ServerInfo,
  serverFilePath,
} from "@__PROJECT__/runtime/server-file";
import { serverLogPath } from "@__PROJECT__/runtime/server-log";
import { CliError } from "./outcome";

export type Client = ContractRouterClient<Contract>;

/** The repository root: the server starts there, so Bun reads its bunfig.toml. */
const root = resolve(import.meta.dir, "../../..");
const serverMain = join(root, "apps/server/src/main.ts");
const startTimeoutMs = 20_000;
const stopTimeoutMs = 10_000;
const pollMs = 100;
/** How long to look for another CLI's server after ours exited having lost the race. */
const lostRaceMs = 1500;

/** The background server's console: crash output from before its log opened. */
const serverOut = (cache: string) => join(cache, "server.out");
const mode = (fake: boolean) => (fake ? "fake" : "real");

export function client(info: ServerInfo): Client {
  return createORPCClient(
    new RPCLink({
      url: `${info.url}rpc`,
      headers: { [CONTRACT_HEADER]: String(CONTRACT_VERSION) },
    }),
  );
}

/** Whether anything listens at `info`'s address. */
async function answers(info: ServerInfo): Promise<boolean> {
  try {
    await fetch(`${info.url}rpc/`, { signal: AbortSignal.timeout(2000) });
    return true;
  } catch {
    return false;
  }
}

/**
 * The server the file names, while its process lives and its address
 * answers. A file whose address refuses (a crashed server's PID reused) is
 * removed, never signalled.
 */
export async function liveServer(env: Env): Promise<ServerInfo | null> {
  const path = serverFilePath(env.__PROJECT_ENV___CACHE);
  const info = readServerFile(path);
  if (!info) return null;
  if (await answers(info)) return info;
  removeStaleServerFile(path, info);
  return null;
}

/** Refuses `info` when it runs another mode than `fake` asks for. */
export function checkMode(info: ServerInfo, fake: boolean) {
  if (info.fake !== fake)
    throw new CliError(
      "SERVER_MODE",
      `a ${mode(info.fake)} server runs (pid ${info.pid}), and this call asked for a ${mode(fake)} one`,
      {
        data: { server: mode(info.fake), requested: mode(fake) },
        hint: info.fake
          ? "add --fake to use the fake server"
          : "drop --fake to use the real server",
      },
    );
}

/** `info` when it runs `fake`'s mode and this contract version; else the refusal. */
function usable(info: ServerInfo, fake: boolean): ServerInfo {
  checkMode(info, fake);
  if (info.contractVersion !== CONTRACT_VERSION)
    throw new CliError(
      "SERVER_OUTDATED",
      `the server (pid ${info.pid}) speaks contract v${info.contractVersion}, this CLI v${CONTRACT_VERSION}`,
      {
        data: { server: info.contractVersion, client: CONTRACT_VERSION },
        hint: "server stop --force once no action runs, then rerun",
      },
    );
  return info;
}

/** Polls until `check` returns a value or `deadline` passes (then null). */
async function until<T>(
  check: () => T | null,
  deadline: () => number,
): Promise<T | null> {
  const value = check();
  if (value !== null || Date.now() > deadline()) return value;
  await Bun.sleep(pollMs);
  return until(check, deadline);
}

function tail(path: string): string {
  try {
    return readFileSync(path, "utf8").trim().split("\n").slice(-5).join("\n");
  } catch {
    return "";
  }
}

/** Starts the server in the background and waits until it holds the server file. */
async function startServer(env: Env, fake: boolean): Promise<ServerInfo> {
  const cache = env.__PROJECT_ENV___CACHE;
  mkdirSync(cache, { recursive: true });
  // The previous start's output survives one more start: it may say why that
  // server crashed. A CLI starting at the same time may have moved it already.
  try {
    renameSync(serverOut(cache), `${serverOut(cache)}.1`);
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "ENOENT"))
      throw error;
  }
  const out = openSync(serverOut(cache), "w");
  const child = spawn(
    process.execPath,
    [serverMain, ...(fake ? ["--fake"] : [])],
    {
      cwd: root,
      detached: true,
      stdio: ["ignore", out, out],
    },
  );
  child.unref();
  const pid = child.pid ?? -1;
  let deadline = Date.now() + startTimeoutMs;
  // Another CLI may start one at the same time: whichever claims the file is used.
  const info = await until(
    () => {
      if (child.exitCode !== null)
        deadline = Math.min(deadline, Date.now() + lostRaceMs);
      return readServerFile(serverFilePath(cache));
    },
    () => deadline,
  );
  if (info === null)
    throw new CliError(
      "SERVER_UNAVAILABLE",
      `the ${mode(fake)} server did not start`,
      {
        data: {
          log: serverLogPath(cache),
          output: serverOut(cache),
          tail: tail(serverOut(cache)),
        },
        hint: `read the output and the log (logs); another program may hold port ${env.__PROJECT_ENV___PORT} (__PROJECT_ENV___PORT)`,
      },
    );
  if (info.pid !== pid) return usable(info, fake);
  process.stderr.write(
    `__PROJECT__: started the ${mode(fake)} server (pid ${pid}) on ${info.url}\n`,
  );
  return info;
}

/** The running server of `fake`'s mode, started when none runs. */
export async function ensureServer(
  env: Env,
  fake: boolean,
): Promise<ServerInfo> {
  const info = await liveServer(env);
  return info ? usable(info, fake) : await startServer(env, fake);
}

/** A client of the running server of `fake`'s mode, started when none runs. */
export async function connect(env: Env, fake: boolean): Promise<Client> {
  return client(await ensureServer(env, fake));
}

/** SIGTERMs the server and waits until it is gone; false when it outlived the timeout. */
export async function stopServer(info: ServerInfo): Promise<boolean> {
  process.kill(info.pid, "SIGTERM");
  const deadline = Date.now() + stopTimeoutMs;
  const gone = await until(
    () => (isAlive(info.pid) ? null : true),
    () => deadline,
  );
  return gone === true;
}
