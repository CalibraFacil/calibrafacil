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
