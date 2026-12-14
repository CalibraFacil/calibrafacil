import { readObservabilityConfig } from "@calibra-facil/config";
import {
  createLogErrorReporter,
  type ErrorReporter,
} from "@calibra-facil/shared/telemetry";

let reporter: ErrorReporter | null = null;

function getWorkerErrorReporter(): ErrorReporter {
  const observability = readObservabilityConfig();
  reporter ??= createLogErrorReporter({
    service: "worker",
    environment: observability.environment,
    release: observability.release,
  });
  return reporter;
}

export function reportWorkerError(
  error: unknown,
  tags: Record<string, string>,
): void {
  getWorkerErrorReporter().captureException(error, {
    tags: { surface: "worker", ...tags },
  });
}

export function flushWorkerErrorReporter(timeoutMs?: number): Promise<void> {
  return getWorkerErrorReporter().flush(timeoutMs);
}
