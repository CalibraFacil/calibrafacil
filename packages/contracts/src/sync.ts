import { RECORDED_SYNC_CONFLICT_STATUSES } from "@calibra-facil/schemas/sync-status";
import { z } from "zod";
import { syncStatusSnapshotSchema } from "./desktop";
import { SYNC_ENTITY_ORDER, type SyncBootstrapKey } from "./sync-entities";

export const syncEventSchema = z.object({
  eventId: z.string(),
  entityType: z.string(),
  entityId: z.string(),
  operation: z.string(),
  payload: z.unknown(),
  occurredAt: z.string(),
  actorUserId: z.string(),
  organizationId: z.string(),
  unitId: z.number().int().nullable(),
  idempotencyKey: z.string(),
  localVersion: z.number().int().nonnegative(),
  baseUpdatedAt: z.string().nullable().optional(),
  expectedVersion: z.number().int().nonnegative().nullable().optional(),
});

export const syncPushResponseSchema = z.object({
  accepted: z.array(
    z.object({
      eventId: z.string(),
      remoteEntityId: z.union([z.number(), z.string()]).optional(),
      remoteEntity: z.unknown().optional(),
      remoteVersion: z.number().int().nonnegative(),
      aggregateVersion: z.number().int().nonnegative().optional(),
      cloudEventId: z.string(),
    }),
  ),
  rejected: z.array(
    z.object({
      eventId: z.string(),
      reason: z.string(),
      code: z.string(),
    }),
  ),
  conflicts: z.array(
    z.object({
      id: z.string(),
      eventId: z.string().optional(),
      entityType: z.string(),
      entityId: z.string(),
      conflictType: z.string(),
      status: z.string(),
      localPayload: z.unknown().optional(),
      remotePayload: z.unknown().optional(),
    }),
  ),
  newCursor: z.string().optional(),
  serverTime: z.string().datetime().optional(),
  clockSkewMs: z.number().int().optional(),
});

const bootstrapEntityArrays = {
  publishedMethods: z.array(z.unknown()),
  assetTypes: z.array(z.unknown()),
  customers: z.array(z.unknown()),
  assets: z.array(z.unknown()),
  services: z.array(z.unknown()),
  standards: z.array(z.unknown()),
  massCompositionProfiles: z.array(z.unknown()).optional(),
  environmentalLimits: z.array(z.unknown()),
  jobs: z.array(z.unknown()),
  serviceOrders: z.array(z.unknown()).default([]),
} satisfies Record<SyncBootstrapKey, z.ZodType>;

export const syncBootstrapResponseSchema = z.object({
  serverTime: z.string(),
  user: z.object({
    id: z.string(),
    name: z.string().nullable(),
    email: z.string().nullable(),
  }),
  organization: z.object({
    id: z.string(),
    type: z.string(),
    timeZone: z.string().optional(),
  }),
  activeUnits: z.array(
    z.object({
      id: z.number().int(),
      name: z.string(),
      role: z.string().nullable(),
    }),
  ),
  permissions: z.object({
    role: z.string(),
    unitRole: z.string().nullable(),
    activeUnitId: z.number().int().nullable(),
    accessibleUnitIds: z.array(z.number().int()),
    canAccessAllUnits: z.boolean(),
  }),
  featureFlags: z.object({
    offlineApprovals: z.boolean(),
    offlineCertificatePublication: z.boolean(),
  }),
  syncCursor: z.string().nullable(),
  ...bootstrapEntityArrays,
});

export const localSessionSnapshotResponseSchema = z.object({
  data: syncBootstrapResponseSchema.nullable(),
});

const cloudSyncEntityTypeSchema = z.enum(SYNC_ENTITY_ORDER);

export const cloudSyncEventSchema = z.object({
  cloudEventId: z.string(),
  entityType: cloudSyncEntityTypeSchema,
  entityId: z.union([z.number(), z.string()]),
  operation: z.enum(["upsert", "delete"]).default("upsert"),
  occurredAt: z.string(),
  payload: z.unknown(),
  resumeCursor: z.string().optional(),
});

export const syncPullResponseSchema = z.object({
  cursor: z.string().nullable(),
  hasMore: z.boolean(),
  events: z.array(cloudSyncEventSchema),
});

export const syncAckRequestSchema = z.object({
  deviceId: z.string().min(1),
  cursor: z.string().min(1),
  appliedCloudEventIds: z.array(z.string().min(1)).default([]),
});

export const syncAckResponseSchema = z.object({
  ok: z.boolean(),
  cursor: z.string(),
  acknowledgedAt: z.string().datetime(),
});

export const syncAttachmentInitUploadRequestSchema = z.object({
  deviceId: z.string().min(1),
  eventId: z.string().min(1),
  entityType: z.string().min(1),
  entityId: z.string().min(1),
  fileName: z.string().min(1),
  contentHash: z.string().regex(/^[a-f0-9]{64}$/),
  mimeType: z.string().min(1),
  sizeBytes: z.number().int().positive(),
});

export const syncAttachmentInitUploadResponseSchema = z.object({
  attachmentId: z.string(),
  objectKey: z.string(),
  uploadUrl: z.string().url(),
  expiresInSeconds: z.number().int().positive(),
  headers: z.record(z.string(), z.string()),
});

export const syncAttachmentCompleteUploadRequestSchema = z.object({
  deviceId: z.string().min(1),
  eventId: z.string().min(1),
  attachmentId: z.string().min(1),
  objectKey: z.string().min(1),
  entityType: z.string().min(1),
  entityId: z.string().min(1),
  contentHash: z.string().regex(/^[a-f0-9]{64}$/),
  mimeType: z.string().min(1),
  sizeBytes: z.number().int().positive(),
});

export const syncAttachmentCompleteUploadResponseSchema = z.object({
  ok: z.boolean(),
  attachmentId: z.string(),
  objectKey: z.string(),
  completedAt: z.string().datetime(),
});

export const syncAttachmentDownloadResponseSchema = z.object({
  attachmentId: z.string(),
  objectKey: z.string(),
  downloadUrl: z.string().url(),
  expiresInSeconds: z.number().int().positive(),
});

const localSyncConflictStatusSchema = z.enum(RECORDED_SYNC_CONFLICT_STATUSES);

export const localSyncConflictSchema = z.object({
  id: z.string(),
  eventId: z.string().nullable().default(null),
  entityType: z.string(),
  entityId: z.string(),
  conflictType: z.string(),
  status: localSyncConflictStatusSchema,
  localPayload: z.unknown(),
  remotePayload: z.unknown(),
  createdAt: z.string().datetime(),
  resolvedAt: z.string().datetime().nullable(),
  resolvedBy: z.string().nullable().default(null),
  resolutionReason: z.string().nullable().default(null),
  regulated: z.boolean().default(false),
});

export const localSyncConflictsResponseSchema = z.object({
  data: z.array(localSyncConflictSchema),
  total: z.number().int().nonnegative(),
});

export const localSyncConflictResolutionSchema = z.object({
  status: z
    .enum(["resolved", "discarded_by_user", "ignored"])
    .default("resolved"),
  reason: z.string().trim().max(2000).optional(),
});

export const localDeadOutboxEventSchema = z.object({
  eventId: z.string(),
  entityType: z.string(),
  entityId: z.string(),
  operation: z.string(),
  errorCode: z.string().nullable(),
  errorMessage: z.string().nullable(),
  attemptCount: z.number().int().nonnegative(),
  occurredAt: z.string(),
  deadAt: z.string().nullable(),
  regulated: z.boolean(),
});

const localBlockedOutboxEventSchema = z.object({
  eventId: z.string(),
  entityType: z.string(),
  entityId: z.string(),
  operation: z.string(),
  occurredAt: z.string(),
  blockedByEventId: z.string(),
  blockedByOperation: z.string().nullable(),
  blockedByEntityType: z.string().nullable(),
  blockedByErrorCode: z.string().nullable(),
  blockedByStatus: z.string().nullable(),
  regulated: z.boolean(),
});

export const localBlockedOutboxEventsResponseSchema = z.object({
  data: z.array(localBlockedOutboxEventSchema),
  total: z.number().int().nonnegative(),
});

export const localDeadOutboxEventsResponseSchema = z.object({
  data: z.array(localDeadOutboxEventSchema),
  total: z.number().int().nonnegative(),
});

export const localSyncConflictResolveResponseSchema = z.object({
  data: localSyncConflictSchema,
});

export const localDeadOutboxEventDiscardResponseSchema = z.object({
  data: localDeadOutboxEventSchema,
  syncStatus: syncStatusSnapshotSchema,
});

export const localDeadOutboxEventRequeueResponseSchema = z.object({
  data: z.object({ eventId: z.string() }),
  syncStatus: syncStatusSnapshotSchema,
});

export const syncConflictResolutionRequestSchema =
  localSyncConflictResolutionSchema;

export const syncConflictResolutionResponseSchema = z.object({
  data: z.object({
    id: z.string(),
    status: z.enum(["resolved", "discarded_by_user", "ignored"]),
    resolvedAt: z.string().datetime(),
  }),
});

export type SyncEvent = z.infer<typeof syncEventSchema>;
export type SyncPushResponse = z.infer<typeof syncPushResponseSchema>;
export type SyncBootstrapResponse = z.infer<typeof syncBootstrapResponseSchema>;
export type LocalSessionSnapshotResponse = z.infer<
  typeof localSessionSnapshotResponseSchema
>;
export type CloudSyncEvent = z.infer<typeof cloudSyncEventSchema>;
export type SyncPullResponse = z.infer<typeof syncPullResponseSchema>;
export type LocalBlockedOutboxEvent = z.infer<
  typeof localBlockedOutboxEventSchema
>;
export type LocalBlockedOutboxEventsResponse = z.infer<
  typeof localBlockedOutboxEventsResponseSchema
>;
export type LocalSyncConflict = z.infer<typeof localSyncConflictSchema>;
export type LocalSyncConflictsResponse = z.infer<
  typeof localSyncConflictsResponseSchema
>;
export type LocalDeadOutboxEvent = z.infer<typeof localDeadOutboxEventSchema>;
export type LocalDeadOutboxEventsResponse = z.infer<
  typeof localDeadOutboxEventsResponseSchema
>;

export type DesktopSyncConflictIdentity = {
  eventId: string;
  entityType: string;
  entityId: string;
};

export function buildDesktopSyncConflictId(input: DesktopSyncConflictIdentity) {
  return [
    "desktop-conflict",
    safeSyncIdSegment(input.entityType),
    safeSyncIdSegment(input.entityId),
    safeSyncIdSegment(input.eventId),
  ].join(":");
}

export function buildSyncPushCursor(
  clientBatchId: string,
  acceptedCount: number,
  conflictCount: number,
) {
  if (conflictCount === 0) {
    return `cursor:${clientBatchId}:${acceptedCount}`;
  }

  return `cursor:${clientBatchId}:${acceptedCount}:${conflictCount}`;
}

export function stringifySyncConflictPayload(value: unknown) {
  return JSON.stringify(value ?? {});
}

function trimDashes(value: string): string {
  let start = 0;
  let end = value.length;
  while (start < end && value.charCodeAt(start) === 45) start += 1;
  while (end > start && value.charCodeAt(end - 1) === 45) end -= 1;
  return value.slice(start, end);
}

function safeSyncIdSegment(value: string) {
  return trimDashes(value.replace(/[^a-zA-Z0-9._-]+/g, "-")) || "local";
}
