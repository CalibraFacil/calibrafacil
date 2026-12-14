export {
  ICP_OID_COMPANY_CNPJ,
  ICP_OID_PERSON_DATA,
  inspectNfseCertificate,
  keyUsageAllowsNfse,
} from "./certificate";
export type {
  NfseCertificateHolder,
  NfseCertificateInspection,
  NfseCertificateKeyUsage,
} from "./certificate";

export {
  NFSE_ACCESS_KEY_PATTERN,
  isNfseAccessKey,
  normalizeNfseAccessKey,
  parseNfseAccessKey,
} from "./access-key";
export type { NfseAccessKeyParts } from "./access-key";
export { bpsToPercent, centsToDecimal, decimalToCents } from "./money";
export { NFSE_NAMESPACE, NFSE_XML_MAX_BYTES, parseNfseXml } from "./nfse-xml";
export type { NfseXmlRefusal, NfseXmlResult, ParsedNfse } from "./nfse-xml";

export { openNfseCredential } from "./credential";
export type { NfseCredential } from "./credential";
export { NfseProviderError } from "./provider";
export type {
  NfseDpsLookupOutcome,
  NfseEventOutcome,
  NfseEventsOutcome,
  NfseFetchOutcome,
  NfseIssueOutcome,
  NfseProvider,
  NfseProviderFailure,
  NfseProviderMessage,
  NfseRemoteState,
} from "./provider";
export {
  createHttpsTransport,
  createNationalNfseProvider,
} from "./national/client";
export type {
  NationalProviderOptions,
  NationalRequest,
  NationalResponse,
  NationalTransport,
  TlsIdentity,
} from "./national/client";
export { NATIONAL_BASE_URLS } from "./national/wire";

export {
  DPS_APPLICATION_VERSION,
  DPS_LAYOUT_VERSION,
  DPS_PROBLEMS,
  DPS_PROBLEM_MESSAGES,
  buildSignedDps,
  customerRegistration,
  dpsIdOf,
  findDpsProblems,
  verifyDpsSignature,
} from "./dps";
export type {
  DpsCustomerAddress,
  DpsInput,
  DpsProblem,
  SignedDps,
} from "./dps";
export {
  DPS_READING_SWITCHES,
  DPS_READINGS_BEFORE_RELEASE,
  DPS_SIMPLES_RELEASE_FROM,
  parseDpsReadingSwitch,
  resolveDpsReadings,
} from "./dps-readings";
export type { DpsReadingSwitch, DpsReadings } from "./dps-readings";
export {
  NFSE_CANCEL_EVENT,
  buildSignedCancelEvent,
  cancelEventIdOf,
  findCancelEventProblems,
} from "./event";
export type {
  CancelEventInput,
  CancelEventProblem,
  SignedEvent,
} from "./event";
export {
  findMunicipalityByCode,
  findMunicipalityByName,
} from "./municipalities";
export type { Municipality } from "./municipalities";
export {
  NFSE_PLAN_BLOCKERS,
  NFSE_PLAN_BLOCKER_MESSAGES,
  planNfse,
} from "./plan";
export type {
  NfseBillingLine,
  NfsePlan,
  NfsePlanBlocker,
  NfsePlanBlockerCode,
  NfseServiceCodes,
  PlannedNfse,
} from "./plan";
export { DPS_SIGNATURE_PROFILE } from "./signature";

export { DANFSE_CONSULT_URL, DANFSE_EMPTY, readDanfseFields } from "./danfse";
export type { DanfseFields, DanfseParty } from "./danfse";
export { nfseLogoDataUrl } from "./danfse-logo";

export { DPS_MISMATCHES, compareNoteWithDps } from "./dps-match";
export type { DpsMismatch } from "./dps-match";
export { NFSE_SIGNATURE_FAILURES, verifyNfseSignature } from "./nfse-signature";
export type {
  NfseSignatureCheck,
  NfseSignatureFailure,
} from "./nfse-signature";
export { isRuleCode } from "./national/wire";
