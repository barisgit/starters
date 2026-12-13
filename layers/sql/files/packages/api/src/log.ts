// The one log line format: a message followed by `key=value` fields, readable
// in a terminal and in a host's log viewer. Each deployable supplies the sink
// and reads LOG_LEVEL through its own env module.

/** Log levels, least to most severe. */
export const logLevels = ["debug", "info", "warn", "error"] as const;

export type LogLevel = (typeof logLevels)[number];

/**
 * Fields of one line. Names follow the domain words (`userId`, `itemId`);
 * a name ending in `Ms` is a duration in milliseconds and is printed
 * rounded. `cause` takes the error that caused the line. Undefined
 * fields are left out.
 */
export type LogFields = {
  readonly cause?: unknown;
  readonly [name: string]: unknown;
};

export type Logger = {
  readonly debug: (message: string, fields?: LogFields) => void;
  readonly info: (message: string, fields?: LogFields) => void;
  readonly warn: (message: string, fields?: LogFields) => void;
  readonly error: (message: string, fields?: LogFields) => void;
  /** A logger that adds `fields` to every line, before the line's own. */
  readonly child: (fields: LogFields) => Logger;
};

/** Writes one formatted line; it is only called for enabled levels. */
export type LogSink = (level: LogLevel, line: string) => void;

/** A logger that drops lines below `threshold` and hands the rest to `sink`. */
export function createLogger(
  threshold: LogLevel,
  sink: LogSink,
  context: LogFields = {},
): Logger {
  const minimum = logLevels.indexOf(threshold);
  const at =
    (level: LogLevel) =>
    (message: string, fields: LogFields = {}): void => {
      if (logLevels.indexOf(level) < minimum) return;
      sink(
        level,
        formatLine(message, { ...context, ...fields }, level === "error"),
      );
    };
  return {
    debug: at("debug"),
    info: at("info"),
    warn: at("warn"),
    error: at("error"),
    child: (fields) => createLogger(threshold, sink, { ...context, ...fields }),
  };
}

/**
 * Formats `message key=value ...` for people to read. Values that contain
 * whitespace or quotes are JSON-quoted; URLs stay unquoted and clickable.
 * With `withStack`, an Error `cause` adds its stack frames on the lines that
 * follow.
 */
export function formatLine(
  message: string,
  fields: LogFields,
  withStack = false,
): string {
  let line = message;
  let stack = "";
  for (const [name, value] of Object.entries(fields)) {
    if (value === undefined) continue;
    if (name === "cause") {
      line += ` cause=${quote(describeCause(value))}`;
      if (withStack && value instanceof Error)
        stack = frames(value.stack ?? "");
      continue;
    }
    line += ` ${name}=${quote(formatValue(name, value))}`;
  }
  return line + stack;
}

function formatValue(name: string, value: unknown): string {
  if (typeof value === "number")
    return String(name.endsWith("Ms") ? Math.round(value) : value);
  if (typeof value === "string") return value;
  if (typeof value === "boolean" || typeof value === "bigint" || value === null)
    return String(value);
  return JSON.stringify(value) ?? typeof value;
}

/** The error's message and, through `cause`, the messages of what caused it. */
function describeCause(cause: unknown): string {
  if (!(cause instanceof Error)) return formatValue("cause", cause);
  const own = `${cause.name}: ${cause.message}`;
  return cause.cause === undefined
    ? own
    : `${own} <- ${describeCause(cause.cause)}`;
}

function quote(value: string): string {
  return value === "" || /[\s"]/.test(value) ? JSON.stringify(value) : value;
}

/** The `at ...` lines of a stack, indented; its message is already in `cause`. */
function frames(stack: string): string {
  return stack
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("at "))
    .map((line) => `\n    ${line}`)
    .join("");
}

/**
 * The server's logger: one line per call to the console, which the host
 * collects. The sink is the one place the API writes to the console.
 */
export function consoleLogger(threshold: LogLevel): Logger {
  return createLogger(threshold, (level, line) => console[level](line));
}

/**
 * The error to log for `error`. A failed query's error holds its SQL and
 * parameters (emails, session tokens), so only the bottom of the cause
 * chain is logged: the driver's error, which has neither.
 */
export function safeCause(error: unknown): unknown {
  return error instanceof Error && error.cause instanceof Error
    ? safeCause(error.cause)
    : error;
}
