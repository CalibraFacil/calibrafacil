/**
 * What issuing a calibration certificate does in a unit, decided from the
 * unit's signing facts. The ONE decision shared by the job that issues
 * (`resolveSigningPolicy` in jobs-core) and by the settings page that
 * describes it (apps/web), so what the page promises is what issuance does.
 *
 * - a valid default certificate signs;
 * - otherwise, a unit that has EVER had a certificate (any row: expired and
 *   revoked ones included) is blocked, unless it chose to issue unsigned;
 * - otherwise `requireSignature` blocks;
 * - otherwise the certificate goes out unsigned.
 *
 * The platform signing key is a deployment fact: callers fold it into
 * `hasUsableCertificate` (a certificate cannot sign without it).
 */
export type SigningOutcome =
  | "signed"
  | "blocked_lapsed"
  | "blocked_required"
  | "unsigned";

export interface SigningOutcomeInput {
  requireSignature: boolean;
  /** The unit chose, with a reason, to issue unsigned. */
  unsignedOn: boolean;
  /** The unit has ever had a signing certificate (every row counts). */
  hadCertificate: boolean;
  /** A default certificate that is valid today (and can sign). */
  hasUsableCertificate: boolean;
}

export function signingOutcome(input: SigningOutcomeInput): SigningOutcome {
  if (input.hasUsableCertificate) return "signed";
  if (input.hadCertificate && !input.unsignedOn) return "blocked_lapsed";
  if (input.requireSignature) return "blocked_required";
  return "unsigned";
}
