import {
  SYNC_CHANGE_SEQ_PROTOCOL_VERSION,
  SYNC_PULL_PROTOCOL_PARAM,
  desktopUpdateRequiredMessage,
  syncBootstrapPageResponseSchema,
  syncConflictResolutionResponseSchema,
  syncResyncRequiredResponseSchema,
  syncProtocolUnsupportedResponseSchema,
  syncUpdateRequiredResponseSchema,
  syncPullResponseSchema,
  syncPushResponseSchema,
  type SyncPushRequest,
  type SyncResyncRequiredResponse,
  type SyncStatusSnapshot,
} from "@calibra-facil/contracts";
import {
  applySyncPullResponse,
  applySyncBootstrapPage,
  applySyncPushResult,
  countBlockedOutbox,
  countDeadOutbox,
  countDeferredOutbox,
  countOpenSyncConflicts,
  countPendingOutbox,
  countPendingOutboxForOtherUsers,
  discardBootstrapProgress,
  getBootstrapPageToken,
  getSyncCursor,
  getSyncCursorUpdatedAt,
  hasIncompleteBootstrap,
  hasTenantSnapshot,
  listPendingOutboxEvents,
  releaseSettledSkippedRows,
  markOutboxEventsFailedForRetry,
  recomputeBlockedOutbox,
  type LocalDatabase,
} from "@calibra-facil/local-db";
import { randomUUID } from "node:crypto";
import { uploadAttachmentsBeforePush } from "./attachment-upload";
import { PushProtocolMemo, eventsCarriedBy } from "./push-protocol";
import type { LocalServerConfig } from "./bootstrap";
import { getLocalRequestContext } from "./request-context";
import { log } from "./log";
import { errorMessage } from "@calibra-facil/shared/telemetry";

class CloudAuthRequiredError extends Error {
  constructor() {
    super("Sessão expirada: entre novamente para sincronizar.");
    this.name = "CloudAuthRequiredError";
  }
}

function throwIfAuthRequired(response: Response) {
  if (response.status === 401) throw new CloudAuthRequiredError();
}
export type LocalSyncRuntime = {
  getStatus(): SyncStatusSnapshot;
  runInitialSync(): Promise<SyncStatusSnapshot>;
  runPushSync(options?: PushSyncOptions): Promise<SyncStatusSnapshot>;
};

type PushSyncOptions = { includeDeferred?: boolean };

class DesktopUpdateRequiredError extends Error {
  readonly minimumVersion: string;

  constructor(minimumVersion: string) {
    super(desktopUpdateRequiredMessage(minimumVersion));
    this.name = "DesktopUpdateRequiredError";
    this.minimumVersion = minimumVersion;
  }
}

function updateRequiredVersionOf(error: unknown): string | null {
  return error instanceof DesktopUpdateRequiredError
    ? error.minimumVersion
    : null;
}

export type CloudConflictResolutionStatus =
  | { state: "skipped"; reason: string }
  | { state: "recorded"; resolvedAt: string }
  | { state: "failed"; reason: string };

export type LocalSyncRuntimeOptions = {
  fetch?: typeof fetch;
};

export function createLocalSyncRuntime(
  config: LocalServerConfig,
  database: LocalDatabase,
  options: LocalSyncRuntimeOptions = {},
): LocalSyncRuntime {
  const fetchImpl = options.fetch ?? fetch;
  let status: SyncStatusSnapshot = {
    state: config.syncEnabled ? "idle" : "offline",
    pendingOutboxCount: countPendingOutbox(database),
    pendingForOtherUserCount: countPendingOutboxForOtherUsers(
      database,
      getLocalRequestContext(config, database).userId,
    ),
    deferredOutboxCount: countDeferredOutbox(database),
    deadOutboxCount: countDeadOutbox(database),
    blockedOutboxCount: countBlockedOutbox(database),
    conflictCount: countOpenSyncConflicts(database),
    lastSyncedAt: getSyncCursorUpdatedAt(database),
    activeRunId: null,
    lastRunId: null,
    lastError: null,
  };
  let syncQueue: Promise<unknown> = Promise.resolve();
  const pushProtocols = new PushProtocolMemo();

  return {
    getStatus() {
      status = withLocalCounts(config, database, status);
      return status;
    },
    runInitialSync() {
      return enqueueSync(runInitialSyncOnce);
    },
    runPushSync(pushOptions = {}) {
      return enqueueSync(() => runPushSyncOnce(pushOptions));
    },
  };

  function enqueueSync(
    run: () => Promise<SyncStatusSnapshot>,
  ): Promise<SyncStatusSnapshot> {
    const queuedRun = syncQueue.catch(() => undefined).then(run);
    syncQueue = queuedRun.catch(() => undefined);
    return queuedRun;
  }

  async function runInitialSyncOnce() {
    const runId = createSyncRunId("initial");
    if (!config.syncEnabled) {
      status = {
        ...withLocalCounts(config, database, status),
        state: "offline",
        activeRunId: null,
        lastRunId: runId,
      };
      return status;
    }

    if (!config.cloudApiUrl) {
      status = {
        ...withLocalCounts(config, database, status),
        state: "error",
        activeRunId: null,
        lastRunId: runId,
        lastError: "Cloud API URL is not configured for local sync",
      };
      throw new Error("Cloud API URL is not configured for local sync");
    }

    status = {
      ...withLocalCounts(config, database, status),
      state: "syncing",
      activeRunId: runId,
      lastError: null,
    };
    console.log(
      `[sync:${runId}] starting initial sync for local-server ${config.localServerRunId}`,
    );

    try {
      await pushPendingOutbox(config, database, fetchImpl, pushProtocols, {
        includeDeferred: true,
      });

      const syncedAt = new Date().toISOString();
      await bootstrapFromCloud(config, database, fetchImpl, syncedAt);
      await pullCloudChangesOrBootstrap(config, database, fetchImpl);

      status = {
        ...withLocalCounts(config, database, status),
        state:
          countOpenSyncConflicts(database) > 0
            ? "conflict"
            : hasUnsentOwnChanges(config, database)
              ? "error"
              : "idle",
        lastSyncedAt: syncedAt,
        activeRunId: null,
        lastRunId: runId,
        lastError: null,
        updateRequiredVersion: null,
      };
      console.log(`[sync:${runId}] initial sync finished with ${status.state}`);
      return status;
    } catch (error) {
      status = {
        ...withLocalCounts(config, database, status),
        state:
          error instanceof CloudAuthRequiredError ? "auth_required" : "error",
        activeRunId: null,
        lastRunId: runId,
        lastError: error instanceof Error ? error.message : "Sync failed",
        updateRequiredVersion: updateRequiredVersionOf(error),
      };
      log.error(
        `[sync:${runId}] initial sync failed: ${errorMessage(status.lastError)}`,
      );
      throw error;
    }
  }

  async function runPushSyncOnce(pushOptions: PushSyncOptions) {
    if (
      config.syncEnabled &&
      config.cloudApiUrl &&
      (!hasTenantSnapshot(database) || hasIncompleteBootstrap(database))
    ) {
      return runInitialSyncOnce();
    }

    const runId = createSyncRunId("push");
    if (!config.syncEnabled) {
      status = {
        ...withLocalCounts(config, database, status),
        state: "offline",
        activeRunId: null,
        lastRunId: runId,
      };
      return status;
    }

    if (!config.cloudApiUrl) {
      status = {
        ...withLocalCounts(config, database, status),
        state: "error",
        activeRunId: null,
        lastRunId: runId,
        lastError: "Cloud API URL is not configured for local sync",
      };
      throw new Error("Cloud API URL is not configured for local sync");
    }

    status = {
      ...withLocalCounts(config, database, status),
      state: "syncing",
      activeRunId: runId,
      lastError: null,
    };
    console.log(
      `[sync:${runId}] starting push sync for local-server ${config.localServerRunId}`,
    );

    try {
      await pushPendingOutbox(config, database, fetchImpl, pushProtocols, {
        includeDeferred: pushOptions.includeDeferred === true,
      });
      await pullCloudChangesOrBootstrap(config, database, fetchImpl);
      status = {
        ...withLocalCounts(config, database, status),
        state:
          countOpenSyncConflicts(database) > 0
            ? "conflict"
            : hasUnsentOwnChanges(config, database)
              ? "error"
              : "idle",
        lastSyncedAt: new Date().toISOString(),
        activeRunId: null,
        lastRunId: runId,
        lastError: null,
        updateRequiredVersion: null,
      };
      console.log(`[sync:${runId}] push sync finished with ${status.state}`);
      return status;
    } catch (error) {
      status = {
        ...withLocalCounts(config, database, status),
        state:
          error instanceof CloudAuthRequiredError ? "auth_required" : "error",
        activeRunId: null,
        lastRunId: runId,
        lastError: error instanceof Error ? error.message : "Sync failed",
        updateRequiredVersion: updateRequiredVersionOf(error),
      };
      log.error(
        `[sync:${runId}] push sync failed: ${errorMessage(status.lastError)}`,
      );
      throw error;
    }
  }
}

const MAX_PULL_PAGES = 200;

const MAX_BOOTSTRAP_PAGES = 100_000;

class ResyncRequiredError extends Error {
  readonly reason: SyncResyncRequiredResponse["reason"];

  constructor(reason: SyncResyncRequiredResponse["reason"]) {
    super(`Cloud asked for a new bootstrap (${reason})`);
    this.name = "ResyncRequiredError";
    this.reason = reason;
  }
}

function createSyncRunId(kind: "initial" | "push") {
  return `${kind}-${randomUUID()}`;
}

export async function notifyCloudConflictResolution(
  config: LocalServerConfig,
  conflictId: string,
  status: "resolved" | "discarded_by_user",
  fetchImpl: typeof fetch = fetch,
  reason: string | null = null,
): Promise<CloudConflictResolutionStatus> {
  if (!config.syncEnabled) {
    return { state: "skipped", reason: "sync disabled" };
  }

  if (!config.cloudApiUrl) {
    return { state: "skipped", reason: "cloud API URL not configured" };
  }

  const url = new URL(
    `/api/sync/conflicts/${encodeURIComponent(conflictId)}/resolve`,
    config.cloudApiUrl,
  );
  const headers = new Headers({
    "Content-Type": "application/json",
  });

  applyCloudAuthHeaders(config, headers);

  try {
    const response = await fetchImpl(url, {
      method: "POST",
      headers,
      body: JSON.stringify({ status, ...(reason ? { reason } : {}) }),
    });

    throwIfAuthRequired(response);
    if (!response.ok) {
      return {
        state: "failed",
        reason: `cloud conflict resolution failed with HTTP ${response.status}`,
      };
    }

    const body = syncConflictResolutionResponseSchema.parse(
      await response.json(),
    );
    return { state: "recorded", resolvedAt: body.data.resolvedAt };
  } catch (error) {
    return {
      state: "failed",
      reason:
        error instanceof Error
          ? error.message
          : "cloud conflict resolution failed",
    };
  }
}

async function bootstrapFromCloud(
  config: LocalServerConfig,
  database: LocalDatabase,
  fetchImpl: typeof fetch,
  syncedAt: string,
) {
  if (!config.cloudApiUrl) {
    throw new Error("Cloud API URL is not configured for local sync");
  }
  const bootstrapUrl = new URL("/api/sync/bootstrap", config.cloudApiUrl);

  let token = getBootstrapPageToken(database);
  let discardedStaleToken = false;
  for (let page = 0; page < MAX_BOOTSTRAP_PAGES; page += 1) {
    const headers = new Headers({ "Content-Type": "application/json" });
    applyCloudAuthHeaders(config, headers);

    const response = await fetchImpl(bootstrapUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({
        protocolVersion: SYNC_CHANGE_SEQ_PROTOCOL_VERSION,
        pageToken: token,
      }),
    });

    if (response.status === 400 && token !== null && !discardedStaleToken) {
      discardBootstrapProgress(database);
      token = null;
      discardedStaleToken = true;
      continue;
    }
    throwIfAuthRequired(response);
    if (!response.ok) {
      throw new Error(`Cloud bootstrap failed with HTTP ${response.status}`);
    }

    const paged = syncBootstrapPageResponseSchema.parse(await response.json());

    applySyncBootstrapPage(
      database,
      paged,
      { first: token === null },
      syncedAt,
    );
    token = paged.page.nextToken;
    if (token === null) return;
  }

  throw new Error(
    `Cloud bootstrap did not finish after ${MAX_BOOTSTRAP_PAGES} pages`,
  );
}

async function pullCloudChangesOrBootstrap(
  config: LocalServerConfig,
  database: LocalDatabase,
  fetchImpl: typeof fetch,
) {
  try {
    await pullCloudChanges(config, database, fetchImpl);
  } catch (error) {
    if (!(error instanceof ResyncRequiredError)) throw error;
    console.log(`[sync] ${error.message}`);
    discardBootstrapProgress(database);
    await bootstrapFromCloud(
      config,
      database,
      fetchImpl,
      new Date().toISOString(),
    );
    await pullCloudChanges(config, database, fetchImpl);
  }
}

async function pullCloudChanges(
  config: LocalServerConfig,
  database: LocalDatabase,
  fetchImpl: typeof fetch,
) {
  if (!config.cloudApiUrl) {
    throw new Error("Cloud API URL is not configured for local sync");
  }

  releaseSettledSkippedRows(database);

  for (let page = 0; page < MAX_PULL_PAGES; page += 1) {
    const pullUrl = new URL("/api/sync/pull", config.cloudApiUrl);
    pullUrl.searchParams.set(
      SYNC_PULL_PROTOCOL_PARAM,
      String(SYNC_CHANGE_SEQ_PROTOCOL_VERSION),
    );
    const cursor = getSyncCursor(database);
    if (cursor) {
      pullUrl.searchParams.set("cursor", cursor);
    }

    const headers = new Headers();
    applyCloudAuthHeaders(config, headers);

    const response = await fetchImpl(pullUrl, {
      method: "GET",
      headers,
    });

    if (response.status === 409) {
      const answer = syncResyncRequiredResponseSchema.safeParse(
        await response.json().catch(() => null),
      );
      if (answer.success) throw new ResyncRequiredError(answer.data.reason);
    }

    throwIfAuthRequired(response);
    if (!response.ok) {
      throw new Error(`Cloud pull failed with HTTP ${response.status}`);
    }

    const body = syncPullResponseSchema.parse(await response.json());
    applySyncPullResponse(database, body);

    if (!body.hasMore) {
      return;
    }

    if (getSyncCursor(database) === cursor) {
      throw new Error("Cloud pull made no progress: cursor did not advance");
    }
  }

  throw new Error(`Cloud pull did not converge after ${MAX_PULL_PAGES} pages`);
}

type PushDeps = {
  config: LocalServerConfig;
  database: LocalDatabase;
  fetchImpl: typeof fetch;
  cloudApiUrl: string;
  protocols: PushProtocolMemo;
};

type PendingEvents = ReturnType<typeof listPendingOutboxEvents>;

async function pushPendingOutbox(
  config: LocalServerConfig,
  database: LocalDatabase,
  fetchImpl: typeof fetch,
  protocols: PushProtocolMemo,
  options: { includeDeferred?: boolean } = {},
) {
  if (!config.cloudApiUrl) {
    throw new Error("Cloud API URL is not configured for local sync");
  }
  const deps: PushDeps = {
    config,
    database,
    fetchImpl,
    cloudApiUrl: config.cloudApiUrl,
    protocols,
  };

  recomputeBlockedOutbox(database);
  const pending = listPendingOutboxEvents(database, 50, {
    includeDeferred: options.includeDeferred,
    actorUserId: getLocalRequestContext(config, database).userId,
  });
  if (pending.length === 0) return;

  const ready = await uploadAttachmentsBeforePush(
    {
      config,
      database,
      fetchImpl,
      cloudApiUrl: deps.cloudApiUrl,
      applyCloudAuthHeaders: (headers) =>
        applyCloudAuthHeaders(config, headers),
    },
    eventsCarriedBy(pending, protocols.protocolFor(deps.cloudApiUrl)),
  );
  await pushOutboxEvents(deps, ready);
}

const MAX_PUSH_BODY_BYTES = 1_000_000;

const POISON_PUSH_STATUSES: ReadonlySet<number> = new Set([
  400, 413, 414, 415, 422,
]);

type PushWireContext = ReturnType<typeof getLocalRequestContext>;

function toWireEvent(
  config: LocalServerConfig,
  context: PushWireContext,
  event: ReturnType<typeof listPendingOutboxEvents>[number],
) {
  return {
    eventId: event.eventId,
    entityType: event.entityType,
    entityId: event.entityId,
    operation: event.operation,
    payload: event.payload,
    occurredAt: event.occurredAt,
    actorUserId: event.actorUserId ?? context.userId ?? "local",
    organizationId: context.organizationId ?? "",
    unitId: context.unitId,
    idempotencyKey: event.idempotencyKey,
    localVersion: event.localVersion,
    baseUpdatedAt: event.baseUpdatedAt ?? null,
    expectedVersion: event.expectedVersion,
  } satisfies SyncPushRequest["events"][number];
}

function withinByteCap(
  config: LocalServerConfig,
  database: LocalDatabase,
  events: ReturnType<typeof listPendingOutboxEvents>,
) {
  const context = getLocalRequestContext(config, database);
  const taken: typeof events = [];
  let bytes = 0;
  for (const event of events) {
    const size = Buffer.byteLength(
      JSON.stringify(toWireEvent(config, context, event)),
    );
    if (taken.length > 0 && bytes + size > MAX_PUSH_BODY_BYTES) break;
    taken.push(event);
    bytes += size;
  }
  return taken;
}

async function pushOutboxEvents(deps: PushDeps, pending: PendingEvents) {
  if (pending.length === 0) return;

  const batch = withinByteCap(deps.config, deps.database, pending);
  await pushEventBatch(deps, batch);
}

async function pushEventBatch(deps: PushDeps, events: PendingEvents) {
  const { config, database, fetchImpl, cloudApiUrl, protocols } = deps;
  const sent = eventsCarriedBy(events, protocols.protocolFor(cloudApiUrl));
  if (sent.length === 0) return;

  const context = getLocalRequestContext(config, database);
  const pushUrl = new URL("/api/sync/push", cloudApiUrl);
  const headers = new Headers({
    "Content-Type": "application/json",
  });

  applyCloudAuthHeaders(config, headers);

  const buildRequest = (protocolVersion: number) =>
    ({
      deviceId: config.deviceId,
      clientBatchId: `batch:${crypto.randomUUID()}`,
      baseCursor: getSyncCursor(database),
      protocolVersion,
      desktopVersion: config.appVersion,
      sentAt: new Date().toISOString(),
      events: eventsCarriedBy(sent, protocolVersion).map((event) =>
        toWireEvent(config, context, event),
      ),
    }) satisfies SyncPushRequest;

  let pushProtocol = protocols.protocolFor(cloudApiUrl);
  let response: Response;
  try {
    response = await fetchImpl(pushUrl, {
      method: "POST",
      headers,
      body: JSON.stringify(buildRequest(pushProtocol)),
    });
    if (response.status === 400) {
      const unsupported = syncProtocolUnsupportedResponseSchema.safeParse(
        await response
          .clone()
          .json()
          .catch(() => null),
      );
      if (
        unsupported.success &&
        unsupported.data.supportedProtocolVersion < pushProtocol
      ) {
        pushProtocol = unsupported.data.supportedProtocolVersion;
        protocols.remember(cloudApiUrl, pushProtocol);
        response = await fetchImpl(pushUrl, {
          method: "POST",
          headers,
          body: JSON.stringify(buildRequest(pushProtocol)),
        });
      }
    }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Cloud push request failed";
    markOutboxEventsFailedForRetry(
      database,
      sent.map((event) => event.eventId),
      message,
    );
    throw error;
  }

  if (response.status === 426) {
    const answer = syncUpdateRequiredResponseSchema.safeParse(
      await response.json().catch(() => null),
    );
    if (answer.success) {
      throw new DesktopUpdateRequiredError(answer.data.minimumVersion);
    }
  }

  throwIfAuthRequired(response);
  if (!response.ok) {
    if (POISON_PUSH_STATUSES.has(response.status)) {
      await isolatePoisonEvents(deps, sent, response.status);
      return;
    }

    markOutboxEventsFailedForRetry(
      database,
      sent.map((event) => event.eventId),
      `Cloud push failed with HTTP ${response.status}`,
    );
    throw new Error(`Cloud push failed with HTTP ${response.status}`);
  }

  const result = syncPushResponseSchema.parse(await response.json());
  warnOnClockSkew(result.clockSkewMs);
  applySyncPushResult(database, result);
}

const CLOCK_SKEW_WARNING_MS = 120_000;

function warnOnClockSkew(clockSkewMs: number | undefined): void {
  if (clockSkewMs === undefined) return;
  if (Math.abs(clockSkewMs) <= CLOCK_SKEW_WARNING_MS) return;
  log.warn(
    `[Sync] The device clock is ${Math.round(clockSkewMs / 1000)} s ${clockSkewMs > 0 ? "ahead of" : "behind"} the cloud's. Fix the system clock: the times recorded offline come from it.`,
  );
}

async function isolatePoisonEvents(
  deps: PushDeps,
  events: PendingEvents,
  status: number,
) {
  const { config, database } = deps;
  const [only] = events;
  if (events.length === 1 && only) {
    applySyncPushResult(database, {
      accepted: [],
      conflicts: [],
      rejected: [
        {
          eventId: only.eventId,
          code: "PUSH_REQUEST_REJECTED",
          reason: `A nuvem recusou o envio desta alteração (HTTP ${status}).`,
        },
      ],
    });
    return;
  }

  const middle = Math.ceil(events.length / 2);
  await pushEventBatch(deps, events.slice(0, middle));

  const restIds = new Set(events.slice(middle).map((event) => event.eventId));
  const rest = listPendingOutboxEvents(database, restIds.size + 500, {
    includeDeferred: true,
    actorUserId: getLocalRequestContext(config, database).userId,
  }).filter((event) => restIds.has(event.eventId));
  if (rest.length === 0) return;

  await pushEventBatch(deps, rest);
}

export function applyCloudAuthHeaders(
  config: LocalServerConfig,
  headers: Headers,
) {
  if (config.cloudAuthToken) {
    headers.set("Authorization", `Bearer ${config.cloudAuthToken}`);
  }

  if (config.cloudProxyToken) {
    headers.set("x-calibra-desktop-cloud-proxy-token", config.cloudProxyToken);
  }
}

function hasUnsentOwnChanges(
  config: LocalServerConfig,
  database: LocalDatabase,
) {
  return (
    countPendingOutbox(database) -
      countPendingOutboxForOtherUsers(
        database,
        getLocalRequestContext(config, database).userId,
      ) >
    0
  );
}

function withLocalCounts(
  config: LocalServerConfig,
  database: LocalDatabase,
  snapshot: SyncStatusSnapshot,
): SyncStatusSnapshot {
  return {
    ...snapshot,
    pendingOutboxCount: countPendingOutbox(database),
    pendingForOtherUserCount: countPendingOutboxForOtherUsers(
      database,
      getLocalRequestContext(config, database).userId,
    ),
    deferredOutboxCount: countDeferredOutbox(database),
    deadOutboxCount: countDeadOutbox(database),
    blockedOutboxCount: countBlockedOutbox(database),
    conflictCount: countOpenSyncConflicts(database),
    lastSyncedAt: snapshot.lastSyncedAt ?? getSyncCursorUpdatedAt(database),
  };
}
