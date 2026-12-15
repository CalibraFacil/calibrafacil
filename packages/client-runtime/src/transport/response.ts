import { translateUiText } from "@calibra-facil/shared/ui-text";
import {
  validateResponsePayload,
  type ResponseValidationOptions,
} from "@calibra-facil/contracts";
import type { z } from "zod";

import { CalibraApiError } from "./errors";

export async function apiError(
  response: Response,
  fallback: string,
): Promise<CalibraApiError> {
  const payload: unknown = await response.json().catch(() => null);
  return new CalibraApiError(
    apiErrorMessage(payload) ?? translateUiText(fallback),
    response.status,
    payload,
  );
}

export async function readJsonResponse(
  response: Response,
  fallback: string,
): Promise<unknown> {
  if (response.ok) {
    const body: unknown = await response.json();
    return body;
  }
  throw await apiError(response, fallback);
}

async function readValidatedJsonResponse<TSchema extends z.ZodType>(
  response: Response,
  schema: TSchema,
  context: { endpoint: string; fallback: string } & ResponseValidationOptions,
): Promise<z.output<TSchema>> {
  const payload = await readJsonResponse(response, context.fallback);
  return validateResponsePayload(schema, payload, context.endpoint, context);
}

export function createValidatedReader(options: ResponseValidationOptions) {
  return <TSchema extends z.ZodType>(
    response: Response,
    schema: TSchema,
    endpoint: string,
    fallback: string,
  ): Promise<z.output<TSchema>> =>
    readValidatedJsonResponse(response, schema, {
      endpoint,
      fallback,
      responseValidation: options.responseValidation,
      onResponseContractViolation: options.onResponseContractViolation,
    });
}

function apiErrorMessage(value: unknown): string | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const error: unknown = Reflect.get(value, "error");
  return typeof error === "string" ? error : undefined;
}
