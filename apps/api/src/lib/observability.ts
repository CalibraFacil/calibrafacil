import { readObservabilityConfig } from "@calibra-facil/config";
import {
  createLogErrorReporter,
  type ErrorReporter,
} from "@calibra-facil/shared/telemetry";

let reporter: ErrorReporter | null = null;

function getErrorReporter(): ErrorReporter {
  const observability = readObservabilityConfig();
  reporter ??= createLogErrorReporter({
    service: "api",
    environment: observability.environment,
    release: observability.release,
  });
  return reporter;
}

export function reportServerError(
  error: unknown,
  context: { surface: string; tags?: Record<string, string> },
): void {
  const { surface, tags } = context;
  getErrorReporter().captureException(error, {
    tags: { surface, ...tags },
  });
}

export function flushErrorReporter(timeoutMs?: number): Promise<void> {
  return getErrorReporter().flush(timeoutMs);
}
