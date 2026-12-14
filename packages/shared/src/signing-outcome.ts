export type SigningOutcome =
  | "signed"
  | "blocked_lapsed"
  | "blocked_required"
  | "unsigned";

export interface SigningOutcomeInput {
  requireSignature: boolean;
  unsignedOn: boolean;
  hadCertificate: boolean;
  hasUsableCertificate: boolean;
}

export function signingOutcome(input: SigningOutcomeInput): SigningOutcome {
  if (input.hasUsableCertificate) return "signed";
  if (input.hadCertificate && !input.unsignedOn) return "blocked_lapsed";
  if (input.requireSignature) return "blocked_required";
  return "unsigned";
}
