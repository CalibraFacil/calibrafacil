import type { SigningOutcome, SigningOutcomeInput } from "./signing-outcome";

const base: SigningOutcomeInput = {
  requireSignature: false,
  unsignedOn: false,
  hadCertificate: false,
  hasUsableCertificate: false,
};

/**
 * Every case of the signing policy (platform key present), as the page's facts
 * and the outcome issuance must reach. The web summary and jobs-core's
 * `resolveSigningPolicy` both run over this table, so neither can drift.
 */
export const SIGNING_OUTCOME_CASES: ReadonlyArray<
  readonly [string, SigningOutcomeInput, SigningOutcome]
> = [
  [
    "a valid default certificate signs",
    { ...base, hasUsableCertificate: true, hadCertificate: true },
    "signed",
  ],
  [
    "a valid default certificate signs even when the signature is required",
    {
      ...base,
      hasUsableCertificate: true,
      hadCertificate: true,
      requireSignature: true,
    },
    "signed",
  ],
  ["never had one, optional: unsigned", base, "unsigned"],
  [
    "never had one, signature required: blocked",
    { ...base, requireSignature: true },
    "blocked_required",
  ],
  [
    "had one (expired or revoked), optional: blocked",
    { ...base, hadCertificate: true },
    "blocked_lapsed",
  ],
  [
    "had one, signature required: blocked",
    { ...base, hadCertificate: true, requireSignature: true },
    "blocked_lapsed",
  ],
  [
    "had one but chose to issue unsigned: unsigned",
    { ...base, hadCertificate: true, unsignedOn: true },
    "unsigned",
  ],
  [
    "chose to issue unsigned, but the signature is required: blocked",
    { ...base, hadCertificate: true, unsignedOn: true, requireSignature: true },
    "blocked_required",
  ],
];
