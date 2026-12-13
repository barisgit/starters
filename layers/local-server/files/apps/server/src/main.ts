// The server: one Bun process serving the page (bundled on the fly from
// web/index.html) and the typed API on /rpc, and the only process that
// touches devices. It reads the env once, holds the server file while it
// runs so the CLI finds it, and appends what it does to the server log.
// `--fake` serves simulated devices; __PROJECT_ENV___PORT=0 picks a free port.

import { ORPCError, onError } from "@orpc/server";
import { RPCHandler } from "@orpc/server/fetch";
import { CONTRACT_HEADER, CONTRACT_VERSION } from "@__PROJECT__/contract";
import { realClock } from "@__PROJECT__/core/clock";
import { Devices } from "@__PROJECT__/core/devices";
import type { NativeApi } from "@__PROJECT__/core/native";
import { router } from "@__PROJECT__/core/router";
import { type Env, loadEnv } from "@__PROJECT__/runtime/env";
import {
  claimServerFile,
  releaseServerFile,
  serverFilePath,
} from "@__PROJECT__/runtime/server-file";
import {
  openServerLog,
  type ServerLog,
  serverLogPath,
} from "@__PROJECT__/runtime/server-log";
import page from "../web/index.html";
import { startFake } from "./fake";
import { isLocalRequest } from "./origin";

const say = (text: string) => process.stdout.write(`${text}\n`);
const complain = (text: string) => process.stderr.write(`${text}\n`);
const describe = (error: unknown) =>
  error instanceof Error ? (error.stack ?? error.message) : String(error);

let env: Env;
try {
  env = loadEnv();
} catch (error) {
  complain(error instanceof Error ? error.message : String(error));
  process.exit(2);
}
const fake = process.argv.includes("--fake");
const log = openServerLog({
  path: serverLogPath(env.__PROJECT_ENV___CACHE),
  trace: env.__PROJECT_ENV___TRACE,
});

/** Logs what killed the server; Bun exits on an unhandled rejection without uncaughtException. */
function crash(error: unknown) {
  complain(describe(error));
  log.error(`uncaught: ${describe(error)}`);
  process.exit(1);
}
process.on("uncaughtException", crash);
process.on("unhandledRejection", crash);

/** The addon `bun run native` builds; both device sources need its checksum. */
async function loadAddon(): Promise<NativeApi> {
  try {
    return await import("@__PROJECT__/native");
  } catch (error) {
    complain(
      `__PROJECT__: the native addon is not built (${describe(error)}); run \`bun run setup\``,
    );
    return process.exit(1);
  }
}

/** The device source and run-log cache: the driver's and the env's, or `--fake`'s. */
async function deviceSource(): Promise<{ native: NativeApi; cache: string }> {
  const addon = await loadAddon();
  if (fake) return startFake(env, addon);
  return { native: addon, cache: env.__PROJECT_ENV___CACHE };
}

/**
 * Logs a failed request that is a server error. Contract refusals (BUSY,
 * SERVER_OUTDATED ...) are the API working: a page polling every second
 * would fill the log with them.
 */
function logFailure(error: unknown, serverLog: ServerLog) {
  if (error instanceof ORPCError && error.defined) return;
  serverLog.error(`request failed: ${describe(error)}`);
}

/** The checked-out commit, so a log line says which code ran. */
function version(): string {
  const git = Bun.spawnSync(["git", "describe", "--always", "--dirty"], {
    cwd: import.meta.dir,
  });
  return git.success ? git.stdout.toString().trim() : "unknown";
}

const { native, cache } = await deviceSource();
const context = {
  cache,
  log,
  devices: new Devices({ native, clock: realClock }),
};
const handler = new RPCHandler(router, {
  interceptors: [onError((error) => logFailure(error, log))],
});

let server: ReturnType<typeof Bun.serve>;
try {
  server = Bun.serve({
    hostname: "127.0.0.1",
    port: env.__PROJECT_ENV___PORT,
    // Action streams stay quiet longer than Bun's default 10 s idle timeout.
    idleTimeout: 0,
    development: env.NODE_ENV !== "production",
    routes: {
      "/": page,
      "/rpc/*": async (request) => {
        if (!isLocalRequest(request, server.port ?? 0))
          return new Response("Forbidden", { status: 403 });
        const { matched, response } = await handler.handle(request, {
          prefix: "/rpc",
          context: {
            ...context,
            contract: request.headers.get(CONTRACT_HEADER),
          },
        });
        return matched ? response : new Response("Not found", { status: 404 });
      },
    },
  });
} catch (error) {
  complain(describe(error));
  log.error(
    `not started: cannot listen on 127.0.0.1:${env.__PROJECT_ENV___PORT}: ${String(error)}`,
  );
  process.exit(1);
}

const serverFile = serverFilePath(env.__PROJECT_ENV___CACHE);
const holder = claimServerFile(serverFile, {
  pid: process.pid,
  port: server.port ?? 0,
  url: server.url.href,
  contractVersion: CONTRACT_VERSION,
  fake,
  startedAt: new Date().toISOString(),
});
if (holder) {
  const message = `another server (pid ${holder.pid}) runs on ${holder.url}; not starting`;
  complain(`__PROJECT__: ${message}`);
  log.error(`pid ${process.pid} ${message}`);
  process.exit(1);
}
process.on("exit", (code) => {
  log.info(`stop pid ${process.pid} exit ${code}`);
  releaseServerFile(serverFile, process.pid);
});
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.on(signal, () => {
    log.info(`${signal} pid ${process.pid}`);
    process.exit(0);
  });

log.info(
  `start __PROJECT__ ${version()} contract v${CONTRACT_VERSION} pid ${process.pid} port ${server.port} ${fake ? "fake" : "real"} ${server.url.href}${env.__PROJECT_ENV___TRACE ? " trace" : ""}`,
);
say(`__PROJECT__${fake ? " (fake devices)" : ""} on ${server.url.href}`);
