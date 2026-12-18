import type {
  CalculationCause,
  MethodDiagnostic,
  MethodDiagnosticSeverity,
} from "./types";

function diagnostic(
  code: string,
  severity: MethodDiagnosticSeverity,
  message: string,
  path?: string,
  details?: MethodDiagnostic["details"],
): MethodDiagnostic {
  return {
    code,
    severity,
    message,
    ...(path ? { path } : {}),
    ...(details ? { details } : {}),
  };
}

export function hasErrors(diagnostics: readonly MethodDiagnostic[]): boolean {
  return diagnostics.some((item) => item.severity === "error");
}

export function errorDiagnostic(
  code: string,
  message: string,
  path?: string,
  details?: MethodDiagnostic["details"],
): MethodDiagnostic {
  return diagnostic(code, "error", message, path, details);
}

export function rootCauseOf(
  item: Pick<MethodDiagnostic, "engine" | "cause">,
): CalculationCause | undefined {
  if (item.cause) return item.cause;
  return item.engine ? { kind: "engine", error: item.engine } : undefined;
}

export function isAwaitingInput(
  item: Pick<MethodDiagnostic, "engine" | "cause">,
): boolean {
  const root = rootCauseOf(item);
  if (root === undefined) return false;
  if (root.kind === "missing") return true;
  return root.error.code === "ERR_UNKNOWN_IDENTIFIER";
}
