import { createLogErrorReporter } from "@calibra-facil/shared/telemetry";

const reporter = createLogErrorReporter({ service: "email-sender" });

export function reportEmailError(
  message: string,
  cause?: unknown,
  tags: Record<string, string> = {},
): void {
  const detail =
    cause === undefined
      ? ""
      : `: ${cause instanceof Error ? cause.message : String(cause)}`;
  reporter.captureException(new Error(`${message}${detail}`), {
    tags: { surface: "email-sender", ...tags },
  });
}
