import { isRegulatedSyncOperation } from "./sync-operations";

export type OutboxRejectionClass = "permanent" | "transient";

export const OUTBOX_REJECTION_CLASSES = {
  UNSUPPORTED_SYNC_OPERATION: "permanent",
  STATUS_PAYLOAD_MISMATCH: "permanent",
  INVALID_DESKTOP_EVENT_PAYLOAD: "permanent",
  INVALID_SYNC_COMMAND: "permanent",
  SYNC_PERMISSION_DENIED: "permanent",
  SYNC_ATTACHMENT_TYPE_NOT_ALLOWED: "permanent",
  SYNC_ATTACHMENT_TOO_LARGE: "permanent",
  SYNC_ATTACHMENT_INTEGRITY_FAILED: "permanent",
  SYNC_ATTACHMENT_UPLOAD_UNSUPPORTED: "permanent",
  SYNC_ATTACHMENT_NOT_UPLOADED: "transient",
  INVALID_STANDARD_SNAPSHOT: "permanent",
  COMPILED_METHOD_SNAPSHOT_INVALID: "permanent",
  CALIBRATION_RECORD_INCOMPLETE: "permanent",
  OFFICIAL_EXECUTION_FAILED: "permanent",
  DOMAIN_VALIDATION_FAILED: "permanent",
  TAG_ALREADY_EXISTS: "permanent",
  ASSET_NOT_FOUND: "permanent",
  ASSET_SPECIFICATION_MISSING: "permanent",
  REMOTE_ENTITY_NOT_FOUND: "permanent",
  INVALID_STATUS_TRANSITION: "permanent",
  STANDARD_NOT_ACTIVE: "permanent",
  STANDARD_EXPIRED: "permanent",
  STANDARD_SCOPE_MISMATCH: "permanent",
  STANDARD_CERTIFIED_VALUES_MISSING: "permanent",
  STANDARD_BACKDATE_REASON_REQUIRED: "permanent",
  TECHNICIAN_COMPETENCE_MISSING: "permanent",
  SYNC_EVENT_IN_PROGRESS: "transient",
  DESKTOP_SYNC_APPLY_FAILED: "transient",
  REMOTE_ENTITY_MAPPING_MISSING: "transient",
  ORGANIZATION_SCOPE_MISMATCH: "transient",
  UNIT_SCOPE_MISMATCH: "transient",
  ACTOR_SCOPE_MISMATCH: "transient",
  STALE_BASE_VERSION: "transient",
  STALE_EXPECTED_VERSION: "transient",
  SYNC_PRECEDING_EVENT_NOT_APPLIED: "transient",
} as const satisfies Record<string, OutboxRejectionClass>;

export type OutboxRejectionCode = keyof typeof OUTBOX_REJECTION_CLASSES;

export const LOCAL_OUTBOX_FAILURE_CLASSES = {
  ATTACHMENT_FILE_MISSING: "permanent",
  ATTACHMENT_FILE_CHANGED: "permanent",
  ATTACHMENT_UPLOAD_REJECTED: "permanent",
  PUSH_REQUEST_REJECTED: "permanent",
} as const satisfies Record<string, OutboxRejectionClass>;

export function classifyOutboxRejection(code: string): OutboxRejectionClass {
  const known = Object.entries({
    ...OUTBOX_REJECTION_CLASSES,
    ...LOCAL_OUTBOX_FAILURE_CLASSES,
  }).find(([knownCode]) => knownCode === code);
  return known?.[1] ?? "transient";
}

export type OutboxFailureCode =
  | keyof typeof OUTBOX_REJECTION_CLASSES
  | keyof typeof LOCAL_OUTBOX_FAILURE_CLASSES;

export function isKnownOutboxRejectionCode(
  code: string,
): code is OutboxFailureCode {
  return (
    Object.hasOwn(OUTBOX_REJECTION_CLASSES, code) ||
    Object.hasOwn(LOCAL_OUTBOX_FAILURE_CLASSES, code)
  );
}

export const PERMANENT_OUTBOX_REJECTION_CODES: readonly string[] =
  Object.entries({
    ...OUTBOX_REJECTION_CLASSES,
    ...LOCAL_OUTBOX_FAILURE_CLASSES,
  })
    .filter(([, rejectionClass]) => rejectionClass === "permanent")
    .map(([code]) => code);

export function parseOutboxErrorCode(lastError: string | null): string | null {
  if (lastError === null) return null;
  const match = /^([A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*): /.exec(lastError);
  return match?.[1] ?? null;
}

export function isRegulatedOutboxOperation(operation: string): boolean {
  return isRegulatedSyncOperation(operation);
}
