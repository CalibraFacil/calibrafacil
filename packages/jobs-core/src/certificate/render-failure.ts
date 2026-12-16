import type {
  CertificateRenderFailure,
  SigningFailureCause,
} from "@calibra-facil/contracts/certificate-render-failure";
import { SigningError } from "@calibra-facil/signing";

export class CertificateRenderError extends Error {
  readonly failure: CertificateRenderFailure;
  readonly permanent: boolean;

  constructor(
    failure: CertificateRenderFailure,
    detail: string,
    options: { permanent?: boolean; cause?: unknown } = {},
  ) {
    super(
      detail,
      options.cause === undefined ? undefined : { cause: options.cause },
    );
    this.name = "CertificateRenderError";
    this.failure = failure;
    this.permanent = options.permanent ?? true;
  }
}

const SIGNING_ERROR_CAUSES: Record<SigningError["code"], SigningFailureCause> =
  {
    TIMESTAMP_FAILED: "timestamp",
    CERTIFICATE_EXPIRED: "certificate_expired",
    CERTIFICATE_NOT_YET_VALID: "certificate_not_yet_valid",
    CERTIFICATE_REVOKED: "certificate_revoked",
    INVALID_CHAIN: "invalid_chain",
    INVALID_P12: "credential_unreadable",
    WRONG_PASSWORD: "credential_unreadable",
    SIGNING_FAILED: "other",
    PDF_ERROR: "other",
  };

export function signingFailureCause(error: unknown): SigningFailureCause {
  return error instanceof SigningError
    ? SIGNING_ERROR_CAUSES[error.code]
    : "other";
}

export function renderFailureOf(error: unknown): CertificateRenderFailure {
  return error instanceof CertificateRenderError
    ? error.failure
    : { code: "unexpected" };
}

export async function failingAs<T>(
  failure: CertificateRenderFailure,
  operation: () => Promise<T>,
): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof CertificateRenderError) throw error;
    throw new CertificateRenderError(
      failure,
      error instanceof Error ? error.message : String(error),
      { permanent: false, cause: error },
    );
  }
}
