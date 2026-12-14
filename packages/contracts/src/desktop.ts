import { z } from "zod";

export const syncStateSchema = z.enum([
  "offline",
  "idle",
  "syncing",
  "error",
  "conflict",
  "auth_required",
]);

export const localEnvironmentBootstrapSchema = z.object({
  appVersion: z.string(),
  localServerVersion: z.string(),
  deviceId: z.string(),
  tenantId: z.string().nullable(),
  organizationId: z.string().nullable(),
  unitId: z.number().int().nullable(),
  userId: z.string().nullable(),
  dbSchemaVersion: z.number().int().nonnegative(),
  syncEnabled: z.boolean(),
  syncState: syncStateSchema,
  httpBaseUrl: z.string().url(),
  localApiToken: z.string().nullable(),
});

export const localServerBootstrapConfigSchema = z.object({
  host: z.string().min(1),
  port: z.number().int().positive().max(65_535),
  appVersion: z.string().min(1),
  localServerVersion: z.string().min(1),
  dbPath: z.string().min(1),
  dataRoot: z.string().min(1).nullable().optional(),
  requirePartition: z.boolean().optional(),
  legacyDbPath: z.string().min(1).nullable().optional(),
  storageRoot: z.string().min(1),
  deviceId: z.string().min(1),
  tenantId: z.string().nullable(),
  organizationId: z.string().nullable(),
  unitId: z.number().int().nullable(),
  userId: z.string().nullable(),
  syncEnabled: z.boolean(),
  autoStartSync: z.boolean().optional(),
  bootstrapToken: z.string().nullable(),
  cloudApiUrl: z.string().url().nullable(),
  cloudAuthToken: z.string().nullable(),
  cloudProxyToken: z.string().nullable(),
  desktopRunId: z.string().min(1),
  localServerRunId: z.string().min(1),
});

export const appInfoSchema = z.object({
  name: z.string(),
  version: z.string(),
  platform: z.string(),
  arch: z.string(),
  isPackaged: z.boolean(),
});

export const desktopSettingsSchema = z.object({
  autoStartSync: z.boolean(),
  updateChannel: z.enum(["stable", "beta"]).default("stable"),
});

export const desktopSettingsPatchSchema = desktopSettingsSchema.partial();

export const desktopSecretNameSchema = z.enum([
  "cloudAuthToken",
  "deviceSecret",
  "localEncryptionKey",
  "signingP12Password",
]);

export const desktopSecretStatusSchema = z.object({
  name: desktopSecretNameSchema,
  stored: z.boolean(),
  encryptionAvailable: z.boolean(),
  updatedAt: z.string().datetime().nullable(),
});

export const desktopSecretWriteSchema = z.object({
  name: desktopSecretNameSchema,
  value: z.string().min(1),
});

export const syncActionResultSchema = z.object({
  ok: z.boolean(),
  message: z.string().optional(),
});

export const syncTriggerSchema = z.enum([
  "startup",
  "local-mutation",
  "reconnect",
  "manual",
  "poll",
]);

const syncSchedulerStateSchema = z.object({
  running: z.boolean(),
  paused: z.boolean(),
  syncing: z.boolean(),
  consecutiveFailures: z.number().int().nonnegative(),
  lastTrigger: syncTriggerSchema.nullable(),
  nextRunAt: z.string().datetime().nullable(),
});

export const syncStatusSnapshotSchema = z.object({
  state: syncStateSchema,
  pendingOutboxCount: z.number().int().nonnegative(),
  pendingForOtherUserCount: z.number().int().nonnegative().optional(),
  deferredOutboxCount: z.number().int().nonnegative().optional(),
  deadOutboxCount: z.number().int().nonnegative().optional(),
  blockedOutboxCount: z.number().int().nonnegative().optional(),
  conflictCount: z.number().int().nonnegative(),
  lastSyncedAt: z.string().datetime().nullable(),
  activeRunId: z.string().nullable().optional(),
  lastRunId: z.string().nullable().optional(),
  lastError: z.string().nullable().optional(),
  updateRequiredVersion: z.string().nullable().optional(),
  scheduler: syncSchedulerStateSchema.nullable().optional(),
});

export const desktopNotificationsPublishSchema = z.object({
  organizationKey: z.string().min(1),
  unreadCount: z.number().int().nonnegative(),
  highWaterMarkId: z.number().int().nullable(),
  entries: z
    .array(
      z.object({
        id: z.number().int(),
        title: z.string(),
        message: z.string(),
        status: z.string(),
        actionUrl: z.string().nullable().optional(),
      }),
    )
    .max(100),
});

export const localDatabasePartitionSchema = z.object({
  userId: z.string().min(1),
  organizationId: z.string().min(1),
});

export const localPartitionActivationRequestSchema = z.object({
  partition: localDatabasePartitionSchema.nullable(),
  identityVerified: z.boolean(),
});

export const localPartitionActivationResultSchema = z.discriminatedUnion(
  "status",
  [
    z.object({ status: z.literal("idle") }),
    z.object({
      status: z.literal("active"),
      partition: localDatabasePartitionSchema,
      switched: z.boolean(),
    }),
    z.object({
      status: z.literal("refused"),
      reason: z.string(),
      message: z.string(),
    }),
    z.object({ status: z.literal("failed"), message: z.string() }),
  ],
);

export const desktopUpdateStateSchema = z.object({
  status: z.enum([
    "idle",
    "checking",
    "available",
    "not-available",
    "downloading",
    "downloaded",
    "error",
  ]),
  version: z.string().optional(),
  message: z.string().optional(),
});

export const desktopAuthFetchRequestSchema = z.object({
  url: z.string().url(),
  method: z.string().min(1),
  headers: z.array(z.tuple([z.string(), z.string()])),
  body: z
    .union([
      z.string(),
      z.object({
        encoding: z.literal("base64"),
        data: z.string(),
      }),
    ])
    .nullable(),
});

export const desktopAuthFetchResponseSchema = z.object({
  status: z.number().int().min(100).max(599),
  statusText: z.string(),
  headers: z.array(z.tuple([z.string(), z.string()])),
  body: z.string(),
});

export type SyncState = z.infer<typeof syncStateSchema>;
export type LocalEnvironmentBootstrap = z.infer<
  typeof localEnvironmentBootstrapSchema
>;
export type LocalServerBootstrapConfig = z.infer<
  typeof localServerBootstrapConfigSchema
>;
export type AppInfo = z.infer<typeof appInfoSchema>;
export type DesktopSettings = z.infer<typeof desktopSettingsSchema>;
export type DesktopSettingsPatch = z.infer<typeof desktopSettingsPatchSchema>;
export type DesktopSecretName = z.infer<typeof desktopSecretNameSchema>;
export type DesktopSecretStatus = z.infer<typeof desktopSecretStatusSchema>;
export type SyncActionResult = z.infer<typeof syncActionResultSchema>;
export type SyncStatusSnapshot = z.infer<typeof syncStatusSnapshotSchema>;
export type SyncTrigger = z.infer<typeof syncTriggerSchema>;
export type LocalDatabasePartition = z.infer<
  typeof localDatabasePartitionSchema
>;
export type LocalPartitionActivationRequest = z.infer<
  typeof localPartitionActivationRequestSchema
>;
export type LocalPartitionActivationResult = z.infer<
  typeof localPartitionActivationResultSchema
>;
export type DesktopNotificationsPublish = z.infer<
  typeof desktopNotificationsPublishSchema
>;
export type SyncSchedulerState = z.infer<typeof syncSchedulerStateSchema>;
export type DesktopUpdateState = z.infer<typeof desktopUpdateStateSchema>;
export type DesktopAuthFetchRequest = z.infer<
  typeof desktopAuthFetchRequestSchema
>;
export type DesktopAuthFetchResponse = z.infer<
  typeof desktopAuthFetchResponseSchema
>;
