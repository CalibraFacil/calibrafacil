import type { IntegrationFailure } from "@calibra-facil/contracts/integration-events";

export class ContaAzulReconnectRequiredError extends Error {
  readonly failure: IntegrationFailure;

  constructor(failure: IntegrationFailure, message: string) {
    super(message);
    this.name = "ContaAzulReconnectRequiredError";
    this.failure = failure;
  }
}

export function isContaAzulReconnectRequiredError(
  error: unknown,
): error is ContaAzulReconnectRequiredError {
  return error instanceof ContaAzulReconnectRequiredError;
}
