import { toRecord } from "@calibra-facil/shared/record";
import {
  SYNC_ATTACHMENT_MAX_BYTES,
  type SyncAttachmentMimeType,
  normalizeSyncAttachmentMimeType,
} from "@calibra-facil/contracts";
import { organizationEventLog } from "@calibra-facil/db/schema";
import type { OrgExecutor } from "@calibra-facil/db/for-org";
import { and, desc, eq } from "drizzle-orm";
import { writeOrganizationAuditEvent } from "../../lib/audit";
import { orgDb } from "../../lib/org-db";
import {
  type R2Env,
  createR2Client,
  deleteFromR2,
  hashObjectSha256,
  headObject,
} from "../../lib/storage";
import { type MemberData } from "../../middleware/permission";
import { reportServerError } from "../../lib/observability";

const SYNC_ATTACHMENT_UPLOAD_COMPLETED_ACTION =
  "sync_attachment.upload_completed";

export type SyncAttachmentDeclaration = {
  mimeType: string;
  sizeBytes: number;
};

export type SyncAttachmentRefusal = {
  code:
    | "SYNC_ATTACHMENT_TYPE_NOT_ALLOWED"
    | "SYNC_ATTACHMENT_TOO_LARGE"
    | "SYNC_ATTACHMENT_NOT_UPLOADED"
    | "SYNC_ATTACHMENT_INTEGRITY_FAILED";
  apiCode:
    | "sync_attachment_type_not_allowed"
    | "sync_attachment_too_large"
    | "sync_attachment_not_uploaded"
    | "sync_attachment_integrity_failed";
  status: 409 | 422;
  reason: string;
};

export type SyncAttachmentDeclarationCheck =
  | { ok: true; mimeType: SyncAttachmentMimeType }
  | { ok: false; refusal: SyncAttachmentRefusal };

export function checkSyncAttachmentDeclaration(
  declaration: SyncAttachmentDeclaration,
): SyncAttachmentDeclarationCheck {
  const mimeType = normalizeSyncAttachmentMimeType(declaration.mimeType);
  if (mimeType === null) {
    return {
      ok: false,
      refusal: {
        code: "SYNC_ATTACHMENT_TYPE_NOT_ALLOWED",
        apiCode: "sync_attachment_type_not_allowed",
        status: 422,
        reason: "This file type is not accepted as an offline attachment.",
      },
    };
  }
  if (declaration.sizeBytes > SYNC_ATTACHMENT_MAX_BYTES) {
    return {
      ok: false,
      refusal: {
        code: "SYNC_ATTACHMENT_TOO_LARGE",
        apiCode: "sync_attachment_too_large",
        status: 422,
        reason: `An offline attachment is at most ${SYNC_ATTACHMENT_MAX_BYTES} bytes.`,
      },
    };
  }
  return { ok: true, mimeType };
}

export type StoredAttachmentCheck =
  | { ok: true; etag: string | null }
  | { ok: false; refusal: SyncAttachmentRefusal; discard: boolean };

export async function checkStoredSyncAttachment(
  env: R2Env,
  objectKey: string,
  declared: SyncAttachmentDeclaration & { contentHash: string },
): Promise<StoredAttachmentCheck> {
  const client = createR2Client(env);
  const head = await headObject(client, env.R2_BUCKET_NAME, objectKey);
  if (!head) return notUploaded();

  const expectedType = normalizeSyncAttachmentMimeType(declared.mimeType);
  const storedType = head.contentType?.split(";")[0]?.trim().toLowerCase();
  if (head.sizeBytes !== declared.sizeBytes || storedType !== expectedType) {
    return integrityFailure(
      "The stored attachment does not match its declared size or type.",
    );
  }

  const hashed = await hashObjectSha256(client, env.R2_BUCKET_NAME, objectKey, {
    etag: head.etag,
    maxBytes: SYNC_ATTACHMENT_MAX_BYTES,
  });
  if (!hashed.ok) {
    if (hashed.reason === "missing") {
      return notUploaded();
    }
    return integrityFailure(
      "The stored attachment changed while it was being verified.",
    );
  }
  if (hashed.sizeBytes !== declared.sizeBytes) {
    return integrityFailure(
      "The stored attachment does not match its declared size or type.",
    );
  }
  if (hashed.sha256 !== declared.contentHash) {
    return integrityFailure(
      "The stored attachment does not match its declared SHA-256.",
    );
  }

  return { ok: true, etag: head.etag };
}

function notUploaded(): StoredAttachmentCheck {
  return {
    ok: false,
    discard: false,
    refusal: {
      code: "SYNC_ATTACHMENT_NOT_UPLOADED",
      apiCode: "sync_attachment_not_uploaded",
      status: 409,
      reason: "The attachment bytes were not uploaded.",
    },
  };
}

function integrityFailure(reason: string): StoredAttachmentCheck {
  return {
    ok: false,
    discard: true,
    refusal: {
      code: "SYNC_ATTACHMENT_INTEGRITY_FAILED",
      apiCode: "sync_attachment_integrity_failed",
      status: 422,
      reason,
    },
  };
}

export async function discardStoredSyncAttachment(
  env: R2Env,
  objectKey: string,
) {
  await deleteFromR2(createR2Client(env), env.R2_BUCKET_NAME, objectKey).catch(
    (error: unknown) => {
      reportServerError(error, {
        surface: "sync",
        tags: { step: "discard-rejected-attachment" },
      });
    },
  );
}

export function syncAttachmentObjectKeyMatches(
  objectKey: string,
  expectedKeyWithoutExtension: string,
): boolean {
  if (!objectKey.startsWith(expectedKeyWithoutExtension)) return false;
  const extension = objectKey.slice(expectedKeyWithoutExtension.length);
  return extension === "" || /^\.[a-zA-Z0-9]{1,15}$/.test(extension);
}

export async function recordSyncAttachmentUploadCompleted(input: {
  member: MemberData;
  actorUserId: string;
  deviceId: string;
  eventId: string;
  objectKey: string;
  entityType: string;
  entityId: string;
  contentHash: string;
  mimeType: string;
  sizeBytes: number;
  etag: string | null;
}) {
  await orgDb(input.member.organizationId).transaction((o) =>
    writeOrganizationAuditEvent(
      {
        organizationId: input.member.organizationId,
        unitId: input.member.activeUnitId,
        actorUserId: input.actorUserId,
        actorMemberId: input.member.id,
        action: SYNC_ATTACHMENT_UPLOAD_COMPLETED_ACTION,
        entityType: "sync_attachment",
        entityId: input.objectKey,
        details: {
          objectKey: input.objectKey,
          eventId: input.eventId,
          deviceId: input.deviceId,
          targetEntityType: input.entityType,
          targetEntityId: input.entityId,
          contentHash: input.contentHash,
          mimeType: input.mimeType,
          sizeBytes: input.sizeBytes,
          etag: input.etag,
        },
      },
      o,
    ),
  );
}

export type CompletedSyncAttachment = {
  etag: string | null;
  contentHash: string | null;
  sizeBytes: number | null;
};

export async function findCompletedSyncAttachment(
  organizationId: string,
  objectKey: string,
  executor: Pick<OrgExecutor, "select">,
): Promise<CompletedSyncAttachment | null> {
  const [row] = await executor
    .select({ details: organizationEventLog.details })
    .from(organizationEventLog)
    .where(
      and(
        eq(organizationEventLog.organizationId, organizationId),
        eq(
          organizationEventLog.action,
          SYNC_ATTACHMENT_UPLOAD_COMPLETED_ACTION,
        ),
        eq(organizationEventLog.entityId, objectKey),
      ),
    )
    .orderBy(desc(organizationEventLog.id))
    .limit(1);
  if (!row) return null;

  const details = toRecord(row.details);
  return {
    etag: typeof details.etag === "string" ? details.etag : null,
    contentHash:
      typeof details.contentHash === "string" ? details.contentHash : null,
    sizeBytes: typeof details.sizeBytes === "number" ? details.sizeBytes : null,
  };
}
