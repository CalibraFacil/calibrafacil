import {
  PROVIDER_MESSAGE_MAX_LENGTH,
  integrationFailureSchema,
  type IntegrationFailure,
  type IntegrationFailureCode,
} from "@calibra-facil/contracts/integration-events";
import { sanitizeErrorMessage } from "@calibra-facil/shared/telemetry";
import { OutboundRequestError } from "@calibra-facil/shared/safe-outbound-fetch";
import { toRecord } from "@calibra-facil/shared/record";

export function providerMessageOf(text: unknown): string | null {
  if (typeof text !== "string") return null;
  const trimmed = text.trim();
  if (!trimmed) return null;
  return sanitizeErrorMessage(trimmed).slice(0, PROVIDER_MESSAGE_MAX_LENGTH);
}

export function integrationFailure(
  code: IntegrationFailureCode,
  detail: {
    httpStatus?: number | null;
    providerCode?: string | null;
    providerMessage?: string | null;
  } = {},
): IntegrationFailure {
  return {
    code,
    httpStatus: detail.httpStatus ?? null,
    providerCode: detail.providerCode?.trim() || null,
    providerMessage: providerMessageOf(detail.providerMessage),
  };
}

export class IntegrationFailureError extends Error {
  readonly failure: IntegrationFailure;

  constructor(failure: IntegrationFailure, message?: string) {
    super(message ?? `integration failure: ${failure.code}`);
    this.name = "IntegrationFailureError";
    this.failure = failure;
  }
}

function remoteBodyMessage(data: unknown): string | null {
  if (typeof data === "string") return data;
  const record = toRecord(data);
  for (const key of ["message", "error_description", "error", "detail"]) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) return value;
  }
  return null;
}

function remoteBodyCode(data: unknown): string | null {
  const record = toRecord(data);
  const code = record.code ?? record.error_code;
  if (typeof code === "string" && code.trim()) return code;
  if (typeof code === "number") return String(code);
  return null;
}

export function httpStatusFailureCode(status: number): IntegrationFailureCode {
  if (status === 401 || status === 403) return "credentials_refused";
  if (status === 404) return "not_found";
  if (status === 409) return "duplicate";
  if (status === 429) return "rate_limited";
  if (status >= 500 || status === 0) return "unavailable";
  if (status >= 400) return "rejected";
  return "invalid_response";
}

export function remoteResponseFailure(params: {
  status: number;
  data: unknown;
}): IntegrationFailureError {
  return new IntegrationFailureError(
    integrationFailure(httpStatusFailureCode(params.status), {
      httpStatus: params.status,
      providerCode: remoteBodyCode(params.data),
      providerMessage: remoteBodyMessage(params.data),
    }),
    `remote responded ${params.status}`,
  );
}

function carriedFailure(error: unknown): IntegrationFailure | null {
  if (typeof error !== "object" || error === null || !("failure" in error)) {
    return null;
  }
  const parsed = integrationFailureSchema.safeParse(error.failure);
  return parsed.success ? parsed.data : null;
}

export function integrationFailureOf(error: unknown): IntegrationFailure {
  const carried = carriedFailure(error);
  if (carried) return carried;
  if (error instanceof OutboundRequestError) {
    return integrationFailure("unavailable", { providerCode: error.code });
  }
  return integrationFailure("unexpected");
}
