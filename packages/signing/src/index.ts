export { signPdf, parsePkcs12 } from "./signer.js";

export {
  encryptPassword,
  decryptPassword,
  encryptBinary,
  generateMasterKey,
} from "./encryption.js";

export type { SignatureMetadata } from "./types.js";

export { SigningError } from "./types.js";

export {
  getIcpBrasilTrustAnchors,
  parsePemCertificates,
  validateCertificateChain,
} from "./chain-validation.js";

export { verifyPdf } from "./verify.js";
export type { VerifyPdfResult, VerifyPdfTimestamp } from "./verify.js";

export type { TimestampConfig } from "./timestamp.js";

export { signAndTimestampPdf } from "./sign-and-timestamp.js";

export { createCrlFetcher } from "./crl-fetcher.js";

export {
  CREDENTIAL_FORMAT_ENVELOPE,
  CREDENTIAL_FORMAT_LEGACY,
  createSigningKeyring,
  credentialNeedsRewrap,
  openSigningCredential,
  sealSigningCredential,
  signingKeyringFromEnv,
} from "./envelope.js";
export type { SigningKeyring, StoredSigningCredential } from "./envelope.js";

export {
  resolveSigningTrustAnchors,
  validateSigningCredential,
} from "./credential-validation.js";

export {
  extractSubjectIdentifier,
  formatSubjectIdentifier,
  parseOrganizationIdentifier,
} from "./subject-identifier.js";
export type {
  SubjectIdentifier,
  SubjectIdentifierScheme,
} from "./subject-identifier.js";

export { validateCredentialForProfile } from "./profile-validation.js";
export type {
  CredentialProfile,
  ProfileRejectionCode,
  ProfileValidationResult,
  QualifiedServiceMatch,
} from "./profile-validation.js";

export { trustAnchorsFor, trustListAnchorsFor } from "./trust-profiles.js";
export type { TrustFramework, TrustScope } from "./trust-profiles.js";

export { signPades } from "./pades.js";
export type {
  PadesSigningLevel,
  PadesSigningOptions,
  PadesSigningResult,
} from "./pades.js";

export {
  checkTimestampAuthorityUrl,
  createHttpTimestampTransport,
} from "./outbound.js";
export type { TimestampTransport } from "./outbound.js";

export { createLiveRevocationSource } from "./validation-data.js";
export type { RevocationSource } from "./validation-data.js";

export { shippedTrustListInfo } from "./trust-lists.js";
export type { TrustListInfo, TrustListMatch } from "./trust-lists.js";
