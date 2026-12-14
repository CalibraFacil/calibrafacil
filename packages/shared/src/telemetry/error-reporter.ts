export type ErrorReporter = {
  captureException(
    error: unknown,
    context?: { tags?: Record<string, string> },
  ): void;
  flush(timeoutMs?: number): Promise<void>;
};

export type LogErrorReporterOptions = {
  service?: string;
  environment?: string;
  release?: string;
  write?: (line: string) => void;
};

export type ErrorLogRecord = {
  level: "error";
  message: string;
  name: string;
  stack?: string;
  tags: Record<string, string>;
  service?: string;
  environment?: string;
  release?: string;
  timestamp: string;
};

const MAX_MESSAGE_LENGTH = 2_000;
const MAX_STACK_LENGTH = 8_000;

const SECRET_PATTERNS: Array<[RegExp, string]> = [
  [/\nparams:[\s\S]*?(?=\n\s+at |$)/g, "\nparams: ***"],
  [/\/\/[^/\s@]+@/g, "//***@"],
  [/\b(bearer|basic)\s+[\w.+/=-]+/gi, "$1 ***"],
  [
    /\b(password|passwd|secret|token|api[_-]?key|authorization|cookie|credential)s?\b(\s*[=:]\s*)\S+/gi,
    "$1$2***",
  ],
  [/\beyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{4,}\b/g, "***"],
  [/\b[A-Za-z0-9+/_-]{40,}={0,2}\b/g, "***"],
];

function scrub(text: string, maxLength: number): string {
  let sanitized = text.slice(0, maxLength);
  for (const [pattern, replacement] of SECRET_PATTERNS) {
    sanitized = sanitized.replace(pattern, replacement);
  }
  return sanitized;
}

export function sanitizeErrorMessage(message: string): string {
  return scrub(message, MAX_MESSAGE_LENGTH);
}

export function sanitizeErrorStack(stack: string): string {
  return scrub(stack, MAX_STACK_LENGTH);
}

export function errorMessage(error: unknown): string {
  return describeThrowable(error).message;
}

function describeThrowable(error: unknown): {
  name: string;
  message: string;
  stack?: string;
} {
  if (error instanceof Error) {
    return {
      name: error.name !== "" ? error.name : "Error",
      message: sanitizeErrorMessage(error.message),
      ...(error.stack ? { stack: sanitizeErrorStack(error.stack) } : {}),
    };
  }
  let message: string;
  try {
    message = String(error);
  } catch {
    message = "unserializable throwable";
  }
  return { name: "Error", message: sanitizeErrorMessage(message) };
}

export function buildErrorLogRecord(
  error: unknown,
  options: LogErrorReporterOptions & { tags?: Record<string, string> } = {},
): ErrorLogRecord {
  const { name, message, stack } = describeThrowable(error);
  return {
    level: "error",
    message,
    name,
    ...(stack ? { stack } : {}),
    tags: options.tags ?? {},
    ...(options.service ? { service: options.service } : {}),
    ...(options.environment ? { environment: options.environment } : {}),
    ...(options.release ? { release: options.release } : {}),
    timestamp: new Date().toISOString(),
  };
}

export function createLogErrorReporter(
  options: LogErrorReporterOptions = {},
): ErrorReporter {
  const write = options.write ?? ((line: string) => console.error(line));

  return {
    captureException(error, context) {
      try {
        write(
          JSON.stringify(
            buildErrorLogRecord(error, { ...options, tags: context?.tags }),
          ),
        );
      } catch {}
    },

    async flush() {},
  };
}
