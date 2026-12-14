import { sanitizeErrorMessage } from "./error-reporter";

export type LogFields = Record<string, unknown>;

type LogLevel = "debug" | "info" | "warn" | "error";

export interface StructuredLogger {
  debug(message: string, fields?: LogFields): void;
  info(message: string, fields?: LogFields): void;
  warn(message: string, fields?: LogFields): void;
  error(message: string, fields?: LogFields): void;
  with(fields: LogFields): StructuredLogger;
}

function consoleFor(level: LogLevel): (line: string) => void {
  switch (level) {
    case "debug":
      return console.debug;
    case "warn":
      return console.warn;
    case "error":
      return console.error;
    default:
      return console.log;
  }
}

function safeValue(value: unknown): unknown {
  if (value instanceof Error) {
    return { name: value.name, message: sanitizeErrorMessage(value.message) };
  }
  if (typeof value === "bigint") return value.toString();
  return value;
}

function serializeLine(record: Record<string, unknown>): string {
  try {
    return JSON.stringify(record, (_key, value) => safeValue(value));
  } catch {
    return JSON.stringify({
      ts: record.ts,
      level: record.level,
      tag: record.tag,
      msg: record.msg,
      serialization: "failed",
    });
  }
}

export function createLogger(
  tag: string,
  baseFields: LogFields = {},
): StructuredLogger {
  const emit = (level: LogLevel, message: string, fields?: LogFields) => {
    consoleFor(level)(
      serializeLine({
        ts: new Date().toISOString(),
        level,
        tag,
        msg: message,
        ...baseFields,
        ...fields,
      }),
    );
  };

  return {
    debug: (message, fields) => emit("debug", message, fields),
    info: (message, fields) => emit("info", message, fields),
    warn: (message, fields) => emit("warn", message, fields),
    error: (message, fields) => emit("error", message, fields),
    with: (fields) => createLogger(tag, { ...baseFields, ...fields }),
  };
}
