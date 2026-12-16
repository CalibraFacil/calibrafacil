import type {
  IntegrationFailure,
  IntegrationFailureCode,
} from "@calibra-facil/contracts/integration-events";
import {
  integrationFailure,
  integrationFailureOf,
} from "@calibra-facil/jobs-core/integration-failure";
import { DomainError } from "../../../lib/domain-errors";
import { reportServerError } from "../../../lib/observability";

export function failureOfIntegrationError(error: unknown): IntegrationFailure {
  if (
    error instanceof DomainError &&
    error.code === "erp_currency_unsupported"
  ) {
    return integrationFailure("currency_unsupported");
  }
  return integrationFailureOf(error);
}

export function recordIntegrationFailure(
  error: unknown,
  context: {
    integrationId: string;
    surface: string;
    fallback?: IntegrationFailureCode;
  },
): IntegrationFailure {
  const classified = failureOfIntegrationError(error);
  const failure =
    classified.code === "unexpected" && context.fallback
      ? integrationFailure(context.fallback)
      : classified;
  reportServerError(error, {
    surface: context.surface,
    tags: { integrationId: context.integrationId, failure: failure.code },
  });
  return failure;
}
