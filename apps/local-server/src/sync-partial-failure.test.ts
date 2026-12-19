import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  applySyncBootstrap,
  openLocalDatabase,
  type LocalDatabase,
} from "@calibra-facil/local-db";
import { createLocalCustomer } from "@calibra-facil/local-db/legacy-outbox-fixtures";
import type { LocalServerConfig } from "./bootstrap";
import { createLocalServer } from "./server";
import { testMethodEngine } from "./test-engine";

const tempDirectories: string[] = [];

function createTempDatabasePath() {
  const directory = mkdtempSync(
    path.join(os.tmpdir(), "calibra-sync-partial-test-"),
  );
  tempDirectories.push(directory);
  return path.join(directory, "calibra.sqlite");
}

afterEach(() => {
  for (const directory of tempDirectories.splice(0)) {
    rmSync(directory, { force: true, recursive: true });
  }
});

function createConfig(dbPath: string): LocalServerConfig {
  return {
    host: "127.0.0.1",
    port: 4318,
    appVersion: "test",
    localServerVersion: "test",
    dbPath,
    storageRoot: path.join(path.dirname(dbPath), "files"),
    deviceId: "device-test",
    tenantId: null,
    organizationId: "org-1",
    unitId: 1,
    userId: "user-1",
    syncEnabled: true,
    bootstrapToken: null,
    cloudApiUrl: "https://api.example.test",
    cloudAuthToken: null,
    cloudProxyToken: null,
    desktopRunId: "desktop-test-run",
    localServerRunId: "local-server-test-run",
  };
}

function seedTenant(database: LocalDatabase) {
  applySyncBootstrap(database, {
    serverTime: "2026-01-15T10:00:00.000Z",
    user: { id: "user-1", name: "User One", email: "user@example.com" },
    organization: { id: "org-1" },
    activeUnits: [{ id: 1, name: "Matriz", role: "technician" }],
    permissions: {
      role: "technician",
      unitRole: "technician",
      activeUnitId: 1,
      accessibleUnitIds: [1],
      canAccessAllUnits: false,
    },
    featureFlags: {
      offlineApprovals: false,
      offlineCertificatePublication: false,
    },
    syncCursor: "cursor-after-bootstrap",
    publishedMethods: [],
    assetTypes: [],
    customers: [],
    assets: [],
    services: [],
    standards: [],
    environmentalLimits: [],
    jobs: [],
    serviceOrders: [],
  });
}

type PushEvent = {
  eventId: string;
  entityType: string;
  entityId: string;
  operation: string;
  localVersion: number;
};

function parsePushEvents(body: BodyInit | null | undefined): PushEvent[] {
  const parsed: unknown = JSON.parse(String(body));
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return [];
  const events = Object.fromEntries(Object.entries(parsed)).events;
  if (!Array.isArray(events)) return [];

  return events.flatMap((event): PushEvent[] => {
    if (!event || typeof event !== "object" || Array.isArray(event)) return [];
    const record = Object.fromEntries(Object.entries(event));
    const eventId = record.eventId;
    const entityType = record.entityType;
    const entityId = record.entityId;
    const operation = record.operation;
    const localVersion = record.localVersion;
    if (
      typeof eventId !== "string" ||
      typeof entityType !== "string" ||
      typeof entityId !== "string" ||
      typeof operation !== "string" ||
      typeof localVersion !== "number"
    ) {
      return [];
    }
    return [{ eventId, entityType, entityId, operation, localVersion }];
  });
}

function emptyPullResponse() {
  return Response.json({
    cursor: "cursor-after-pull",
    hasMore: false,
    events: [],
  });
}

function bootstrapResponse() {
  return Response.json({
    page: { nextToken: null, rowCount: 0 },
    serverTime: "2026-01-15T10:00:00.000Z",
    user: { id: "user-1", name: "User One", email: "user@example.com" },
    organization: { id: "org-1" },
    activeUnits: [{ id: 1, name: "Matriz", role: "technician" }],
    permissions: {
      role: "technician",
      unitRole: "technician",
      activeUnitId: 1,
      accessibleUnitIds: [1],
      canAccessAllUnits: false,
    },
    featureFlags: {
      offlineApprovals: false,
      offlineCertificatePublication: false,
    },
    syncCursor: "cursor-after-bootstrap",
    publishedMethods: [],
    assetTypes: [],
    customers: [],
    assets: [],
    services: [],
    standards: [],
    environmentalLimits: [],
    jobs: [],
    serviceOrders: [],
  });
}

function readOutboxStatus(database: LocalDatabase, eventId: string) {
  return database
    .prepare<
      { eventId: string },
      { status: string }
    >("SELECT status FROM outbox WHERE event_id = @eventId")
    .get({ eventId })?.status;
}

function readEventSyncState(database: LocalDatabase, eventId: string) {
  return database
    .prepare<
      { eventId: string },
      { sync_state: string }
    >("SELECT sync_state FROM domain_events WHERE event_id = @eventId")
    .get({ eventId })?.sync_state;
}

function readCustomerRemoteId(database: LocalDatabase, entityId: string) {
  return database
    .prepare<
      { entityId: string },
      { remote_id: number | null }
    >("SELECT remote_id FROM customers WHERE id = @entityId")
    .get({ entityId })?.remote_id;
}

function listConflictRows(database: LocalDatabase) {
  return database
    .prepare<
      [],
      {
        id: string;
        event_id: string | null;
        entity_id: string;
        local_payload_json: string;
        remote_payload_json: string;
        status: string;
      }
    >(
      `
SELECT id, event_id, entity_id, local_payload_json, remote_payload_json, status
FROM sync_conflicts
`,
    )
    .all();
}

function seedCustomer(database: LocalDatabase, name: string) {
  const before = new Set(
    database
      .prepare<[], { event_id: string }>("SELECT event_id FROM domain_events")
      .all()
      .map((row) => row.event_id),
  );

  createLocalCustomer(database, {
    organizationId: "org-1",
    unitId: 1,
    name,
    email: `${name.toLowerCase().replace(/\s+/g, "-")}@example.com`,
    actorUserId: "user-1",
    deviceId: "device-test",
  });

  const created = database
    .prepare<[], { event_id: string; aggregate_id: string }>(
      "SELECT event_id, aggregate_id FROM domain_events WHERE aggregate_kind = 'customer'",
    )
    .all()
    .find((row) => !before.has(row.event_id));

  if (!created) throw new Error(`No new domain event for customer ${name}`);
  return { entityId: created.aggregate_id, eventId: created.event_id };
}

describe("local sync partial-failure / conflict reconciliation", () => {
  it("splits one mixed push batch into synced / failed / conflict without dropping anything", async () => {
    const dbPath = createTempDatabasePath();
    const database = openLocalDatabase({ filePath: dbPath });
    seedTenant(database);

    const accepted = seedCustomer(database, "Cliente Aceito");
    const rejected = seedCustomer(database, "Cliente Rejeitado");
    const conflicted = seedCustomer(database, "Cliente Conflito");

    let pushCount = 0;
    const app = createLocalServer(createConfig(dbPath), database, {
      fetch: async (input, init) => {
        const url = String(input);
        if (url === "https://api.example.test/api/sync/push") {
          pushCount += 1;
          const events = parsePushEvents(init?.body);
          expect(events).toHaveLength(3);
          const accept = events.find((e) => e.eventId === accepted.eventId);
          const reject = events.find((e) => e.eventId === rejected.eventId);
          const conflict = events.find((e) => e.eventId === conflicted.eventId);
          if (!accept || !reject || !conflict) {
            throw new Error("Expected all three local events in the batch");
          }
          return Response.json({
            accepted: [
              {
                eventId: accept.eventId,
                remoteEntityId: 9001,
                remoteVersion: accept.localVersion + 1,
                cloudEventId: `cloud:${accept.eventId}`,
              },
            ],
            rejected: [
              {
                eventId: reject.eventId,
                code: "VALIDATION_FAILED",
                reason: "tax id already in use",
              },
            ],
            conflicts: [
              {
                id: "conflict-row-1",
                eventId: conflict.eventId,
                entityType: conflict.entityType,
                entityId: conflict.entityId,
                conflictType: "update_conflict",
                status: "open",
                localPayload: { name: "Cliente Conflito" },
                remotePayload: { name: "Cliente Conflito (nuvem)" },
              },
            ],
            newCursor: "cursor-after-push",
          });
        }
        if (url === "https://api.example.test/api/sync/bootstrap") {
          return bootstrapResponse();
        }
        if (url.startsWith("https://api.example.test/api/sync/pull")) {
          return emptyPullResponse();
        }
        throw new Error(`Unexpected URL ${url}`);
      },
      engine: testMethodEngine,
    });

    const response = await app.request("/api/local/sync/retry", {
      method: "POST",
    });
    expect(response.status).toBe(200);
    expect(pushCount).toBe(1);

    expect(readOutboxStatus(database, accepted.eventId)).toBe("synced");
    expect(readEventSyncState(database, accepted.eventId)).toBe("synced");

    expect(readOutboxStatus(database, rejected.eventId)).toBe("failed");
    expect(readEventSyncState(database, rejected.eventId)).toBe("failed");

    expect(readOutboxStatus(database, conflicted.eventId)).toBe("conflict");
    expect(readEventSyncState(database, conflicted.eventId)).toBe("conflict");

    const conflicts = listConflictRows(database);
    expect(conflicts).toHaveLength(1);
    const conflictRow = conflicts[0];
    if (!conflictRow) throw new Error("Expected one conflict row");
    expect(conflictRow.event_id).toBe(conflicted.eventId);
    expect(conflictRow.entity_id).toBe(conflicted.entityId);
    expect(conflictRow.status).toBe("open");
    expect(JSON.parse(conflictRow.local_payload_json)).toEqual({
      name: "Cliente Conflito",
    });
    expect(JSON.parse(conflictRow.remote_payload_json)).toEqual({
      name: "Cliente Conflito (nuvem)",
    });

    const statusResponse = await app.request("/api/local/sync/status");
    const statusBody: unknown = await statusResponse.json();
    expect(statusBody).toMatchObject({
      pendingOutboxCount: 1,
      conflictCount: 1,
      state: "conflict",
    });

    database.close();
  });

  it("REQ-E2-2 (roadmap 2 E2): a 401 from the cloud stops the sync in auth_required and leaves the queued change pending", async () => {
    const dbPath = createTempDatabasePath();
    const database = openLocalDatabase({ filePath: dbPath });
    seedTenant(database);
    const queued = seedCustomer(database, "Cliente Pendente");

    const app = createLocalServer(createConfig(dbPath), database, {
      fetch: async (input) => {
        const url = String(input);
        if (url === "https://api.example.test/api/sync/push") {
          return new Response("Unauthorized", { status: 401 });
        }
        if (url === "https://api.example.test/api/sync/bootstrap") {
          return bootstrapResponse();
        }
        if (url.startsWith("https://api.example.test/api/sync/pull")) {
          return emptyPullResponse();
        }
        throw new Error(`Unexpected URL ${url}`);
      },
      engine: testMethodEngine,
    });

    await app.request("/api/local/sync/retry", { method: "POST" });

    const statusBody: unknown = await (
      await app.request("/api/local/sync/status")
    ).json();
    expect(statusBody).toMatchObject({ state: "auth_required" });
    expect(readOutboxStatus(database, queued.eventId)).toBe("pending");

    database.close();
  });

  it("re-pushes a resolved conflict so the retried event converges to synced", async () => {
    const dbPath = createTempDatabasePath();
    const database = openLocalDatabase({ filePath: dbPath });
    seedTenant(database);

    const conflicted = seedCustomer(database, "Cliente Conflito");

    const pushedEventIds: string[] = [];
    let conflictOnNextPush = true;
    const app = createLocalServer(createConfig(dbPath), database, {
      fetch: async (input, init) => {
        const url = String(input);
        if (url === "https://api.example.test/api/sync/push") {
          const events = parsePushEvents(init?.body);
          for (const event of events) pushedEventIds.push(event.eventId);
          if (conflictOnNextPush) {
            const [event] = events;
            if (!event) throw new Error("Expected an event in first push");
            return Response.json({
              accepted: [],
              rejected: [],
              conflicts: [
                {
                  id: "conflict-row-1",
                  eventId: event.eventId,
                  entityType: event.entityType,
                  entityId: event.entityId,
                  conflictType: "update_conflict",
                  status: "open",
                  localPayload: { name: "Cliente Conflito" },
                  remotePayload: { name: "Cliente Conflito (nuvem)" },
                },
              ],
              newCursor: "cursor-after-conflict",
            });
          }
          return Response.json({
            accepted: events.map((event) => ({
              eventId: event.eventId,
              remoteEntityId: 9100,
              remoteVersion: event.localVersion + 1,
              cloudEventId: `cloud:${event.eventId}`,
            })),
            rejected: [],
            conflicts: [],
            newCursor: "cursor-after-resync",
          });
        }
        if (url.startsWith("https://api.example.test/api/sync/conflicts/")) {
          return Response.json({
            data: {
              id: "conflict-row-1",
              resolvedAt: "2026-01-15T11:00:00Z",
            },
          });
        }
        if (url === "https://api.example.test/api/sync/bootstrap") {
          return bootstrapResponse();
        }
        if (url.startsWith("https://api.example.test/api/sync/pull")) {
          return emptyPullResponse();
        }
        throw new Error(`Unexpected URL ${url}`);
      },
      engine: testMethodEngine,
    });

    await app.request("/api/local/sync/retry", { method: "POST" });
    expect(readEventSyncState(database, conflicted.eventId)).toBe("conflict");
    expect(pushedEventIds).toEqual([conflicted.eventId]);

    conflictOnNextPush = false;
    const resolveResponse = await app.request(
      "/api/local/sync/conflicts/conflict-row-1/resolve",
      {
        method: "POST",
        body: JSON.stringify({ status: "resolved" }),
        headers: { "Content-Type": "application/json" },
      },
    );
    expect(resolveResponse.status).toBe(200);
    expect(readOutboxStatus(database, conflicted.eventId)).toBe("pending");
    expect(readEventSyncState(database, conflicted.eventId)).toBe("pending");

    await app.request("/api/local/sync/retry", { method: "POST" });
    expect(pushedEventIds).toEqual([conflicted.eventId, conflicted.eventId]);
    expect(readOutboxStatus(database, conflicted.eventId)).toBe("synced");
    expect(readEventSyncState(database, conflicted.eventId)).toBe("synced");

    database.close();
  });

  it("discards an ignored conflict without re-sending the event", async () => {
    const dbPath = createTempDatabasePath();
    const database = openLocalDatabase({ filePath: dbPath });
    seedTenant(database);

    const conflicted = seedCustomer(database, "Cliente Ignorado");

    const pushedEventIds: string[] = [];
    let conflictOnNextPush = true;
    const app = createLocalServer(createConfig(dbPath), database, {
      fetch: async (input, init) => {
        const url = String(input);
        if (url === "https://api.example.test/api/sync/push") {
          const events = parsePushEvents(init?.body);
          for (const event of events) pushedEventIds.push(event.eventId);
          if (conflictOnNextPush) {
            const [event] = events;
            if (!event) throw new Error("Expected an event in first push");
            return Response.json({
              accepted: [],
              rejected: [],
              conflicts: [
                {
                  id: "conflict-row-2",
                  eventId: event.eventId,
                  entityType: event.entityType,
                  entityId: event.entityId,
                  conflictType: "update_conflict",
                  status: "open",
                  localPayload: { name: "Cliente Ignorado" },
                  remotePayload: { name: "Cliente Ignorado (nuvem)" },
                },
              ],
              newCursor: "cursor-after-conflict",
            });
          }
          return Response.json({
            accepted: events.map((event) => ({
              eventId: event.eventId,
              remoteEntityId: 9200,
              remoteVersion: event.localVersion + 1,
              cloudEventId: `cloud:${event.eventId}`,
            })),
            rejected: [],
            conflicts: [],
            newCursor: "cursor-after-resync",
          });
        }
        if (url.startsWith("https://api.example.test/api/sync/conflicts/")) {
          return Response.json({
            data: {
              id: "conflict-row-2",
              resolvedAt: "2026-01-15T11:00:00Z",
            },
          });
        }
        if (url === "https://api.example.test/api/sync/bootstrap") {
          return bootstrapResponse();
        }
        if (url.startsWith("https://api.example.test/api/sync/pull")) {
          return emptyPullResponse();
        }
        throw new Error(`Unexpected URL ${url}`);
      },
      engine: testMethodEngine,
    });

    await app.request("/api/local/sync/retry", { method: "POST" });
    expect(pushedEventIds).toEqual([conflicted.eventId]);
    expect(readEventSyncState(database, conflicted.eventId)).toBe("conflict");

    conflictOnNextPush = false;
    const resolveResponse = await app.request(
      "/api/local/sync/conflicts/conflict-row-2/resolve",
      {
        method: "POST",
        body: JSON.stringify({ status: "ignored" }),
        headers: { "Content-Type": "application/json" },
      },
    );
    expect(resolveResponse.status).toBe(200);
    expect(readOutboxStatus(database, conflicted.eventId)).toBe("discarded");
    expect(readEventSyncState(database, conflicted.eventId)).toBe("discarded");

    await app.request("/api/local/sync/retry", { method: "POST" });
    expect(pushedEventIds).toEqual([conflicted.eventId]);
    expect(readCustomerRemoteId(database, conflicted.entityId)).toBeNull();

    database.close();
  });

  it("records and resolves an entity-level (eventId IS NULL) conflict via aggregate_id", async () => {
    const dbPath = createTempDatabasePath();
    const database = openLocalDatabase({ filePath: dbPath });
    seedTenant(database);

    const conflicted = seedCustomer(database, "Cliente Entidade");

    let pushCount = 0;
    const app = createLocalServer(createConfig(dbPath), database, {
      fetch: async (input, init) => {
        const url = String(input);
        if (url === "https://api.example.test/api/sync/push") {
          pushCount += 1;
          const events = parsePushEvents(init?.body);
          const [event] = events;
          if (!event) throw new Error("Expected an event in push");
          return Response.json({
            accepted: [],
            rejected: [],
            conflicts: [
              {
                id: "entity-conflict-1",
                entityType: event.entityType,
                entityId: event.entityId,
                conflictType: "entity_conflict",
                status: "open",
                remotePayload: { name: "Cliente Entidade (nuvem)" },
              },
            ],
            newCursor: "cursor-after-conflict",
          });
        }
        if (url.startsWith("https://api.example.test/api/sync/conflicts/")) {
          return Response.json({
            data: {
              id: "entity-conflict-1",
              resolvedAt: "2026-01-15T11:00:00Z",
            },
          });
        }
        if (url === "https://api.example.test/api/sync/bootstrap") {
          return bootstrapResponse();
        }
        if (url.startsWith("https://api.example.test/api/sync/pull")) {
          return emptyPullResponse();
        }
        throw new Error(`Unexpected URL ${url}`);
      },
      engine: testMethodEngine,
    });

    await app.request("/api/local/sync/retry", { method: "POST" });
    expect(pushCount).toBe(1);

    const conflicts = listConflictRows(database);
    expect(conflicts).toHaveLength(1);
    const conflictRow = conflicts[0];
    if (!conflictRow) throw new Error("Expected one conflict row");
    expect(conflictRow.event_id).toBeNull();
    expect(conflictRow.entity_id).toBe(conflicted.entityId);

    expect(readOutboxStatus(database, conflicted.eventId)).toBe("pending");
    expect(readEventSyncState(database, conflicted.eventId)).toBe("pending");

    database
      .prepare(
        "UPDATE domain_events SET sync_state = 'conflict' WHERE event_id = @eventId",
      )
      .run({ eventId: conflicted.eventId });
    database
      .prepare(
        "UPDATE outbox SET status = 'conflict' WHERE event_id = @eventId",
      )
      .run({ eventId: conflicted.eventId });

    const resolveResponse = await app.request(
      "/api/local/sync/conflicts/entity-conflict-1/resolve",
      {
        method: "POST",
        body: JSON.stringify({ status: "resolved" }),
        headers: { "Content-Type": "application/json" },
      },
    );
    expect(resolveResponse.status).toBe(200);

    expect(readOutboxStatus(database, conflicted.eventId)).toBe("pending");
    expect(readEventSyncState(database, conflicted.eventId)).toBe("pending");

    database.close();
  });

  it("REQ-P01-3: a queued legacy generate_local_certificate_pdf event is pushed as an event, never uploaded", async () => {
    const dbPath = createTempDatabasePath();
    const database = openLocalDatabase({ filePath: dbPath });
    seedTenant(database);

    const now = "2026-01-15T10:00:00.000Z";
    const payload = JSON.stringify({
      jobId: "local-job-1",
      draftId: "draft-1",
      localPath: "certificates/local-job-1/draft-1.pdf",
      contentHash: "a".repeat(64),
      sizeBytes: 4,
    });
    database
      .prepare(
        `
INSERT INTO domain_events (
  event_id, aggregate_kind, aggregate_id, aggregate_version, event_type,
  payload_json, metadata_json, actor_user_id, device_id, occurred_at, sync_state
) VALUES (
  'event-legacy-cert', 'certificate_draft', 'draft-1', 1,
  'generate_local_certificate_pdf', @payload, '{}', 'user-1', 'device-test',
  @now, 'pending'
)
`,
      )
      .run({ payload, now });
    database
      .prepare(
        `
INSERT INTO outbox (
  id, event_id, operation, payload_json, idempotency_key, status, created_at
) VALUES (
  'outbox:event-legacy-cert', 'event-legacy-cert',
  'generate_local_certificate_pdf', @payload, 'local:event-legacy-cert',
  'pending', @now
)
`,
      )
      .run({ payload, now });

    const requestedUrls: string[] = [];
    const app = createLocalServer(createConfig(dbPath), database, {
      fetch: async (input, init) => {
        const url = String(input);
        requestedUrls.push(url);
        if (url === "https://api.example.test/api/sync/push") {
          const events = parsePushEvents(init?.body);
          expect(events.map((event) => event.operation)).toEqual([
            "generate_local_certificate_pdf",
          ]);
          return Response.json({
            accepted: [],
            rejected: [
              {
                eventId: "event-legacy-cert",
                code: "UNSUPPORTED_SYNC_OPERATION",
                reason:
                  "Sync operation generate_local_certificate_pdf on certificate_draft is not supported by this server.",
              },
            ],
            conflicts: [],
          });
        }
        if (url === "https://api.example.test/api/sync/bootstrap") {
          return bootstrapResponse();
        }
        if (url.startsWith("https://api.example.test/api/sync/pull")) {
          return emptyPullResponse();
        }
        throw new Error(`Unexpected URL ${url}`);
      },
      engine: testMethodEngine,
    });

    const response = await app.request("/api/local/sync/retry", {
      method: "POST",
    });

    expect(response.status).toBe(200);
    expect(
      requestedUrls.filter((url) => url.includes("certificate-pdfs")),
    ).toEqual([]);
    expect(requestedUrls).toContain("https://api.example.test/api/sync/push");
    expect(readOutboxStatus(database, "event-legacy-cert")).toBe("dead");

    database.close();
  });
});
