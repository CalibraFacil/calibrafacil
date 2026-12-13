import { NfseProviderError } from "@calibra-facil/nfse";
import { DomainError } from "../../../lib/domain-errors";

/**
 * What a person reads when a call to the issuing service produced no business
 * answer. The service's own messages, when it sent any, go along as they came.
 */
export function providerFailureMessage(error: NfseProviderError): string {
  const said = error.messages
    .map((entry) => `${entry.code}: ${entry.message}`)
    .join("; ");
  const detail = said ? ` (${said})` : "";
  switch (error.failure) {
    case "credential":
      return `O sistema nacional da NFS-e recusou o certificado digital do laboratório${detail}. Confira o certificado em Configurações → NFS-e.`;
    case "transport":
      return "Não foi possível falar com o sistema nacional da NFS-e (conexão ou tempo esgotado). Tente de novo em instantes.";
    case "unavailable":
      return `O sistema nacional da NFS-e está indisponível no momento${detail}. Tente de novo em instantes.`;
    case "unexpected_response":
      return `O sistema nacional da NFS-e respondeu de um jeito que este sistema não reconhece${detail}. Nada foi alterado.`;
  }
}

/** The HTTP error of a provider failure met inside a request. */
export function providerFailureToDomainError(error: unknown): unknown {
  if (!(error instanceof NfseProviderError)) return error;
  if (error.failure === "credential") {
    return new DomainError({
      code: "nfse_credential_refused",
      status: 422,
      message: providerFailureMessage(error),
    });
  }
  return new DomainError({
    code: "nfse_provider_unavailable",
    status: error.failure === "unexpected_response" ? 502 : 503,
    message: providerFailureMessage(error),
  });
}
