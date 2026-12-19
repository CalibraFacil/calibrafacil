import os from "node:os";
import path from "node:path";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import {
  countPendingOutbox,
  LocalDatabaseOwnershipError,
  localDatabasePartitionPath,
} from "@calibra-facil/local-db";

import { createLocalServerFromConfig } from "./server";
import type { LocalServerConfig } from "./bootstrap";
import { createAssetStub, seedSyncedReferenceData } from "./test-support";
import { testMethodEngine } from "./test-engine";

const tempDirectories: string[] = [];

function createDataRoot() {
  const directory = mkdtempSync(path.join(os.tmpdir(), "calibra-switch-"));
  tempDirectories.push(directory);
  return directory;
}

afterEach(() => {
  for (const directory of tempDirectories.splice(0)) {
    rmSync(directory, { force: true, recursive: true });
  }
});

const ana = { userId: "user-ana", organizationId: "org-1" };
const bruno = { userId: "user-bruno", organizationId: "org-1" };

function configFor(
  dataRoot: string,
  partition: { userId: string; organizationId: string },
  overrides: Partial<LocalServerConfig> = {},
): LocalServerConfig {
  return {
    host: "127.0.0.1",
    port: 4317,
    appVersion: "test",
    localServerVersion: "test",
    dbPath: path.join(dataRoot, "unused", "calibra.sqlite"),
    dataRoot,
    requirePartition: true,
    storageRoot: path.join(dataRoot, "files"),
    deviceId: "device-test",
    tenantId: null,
    organizationId: partition.organizationId,
    unitId: 1,
    userId: partition.userId,
    syncEnabled: false,
    bootstrapToken: null,
    cloudApiUrl: null,
    cloudAuthToken: null,
    cloudProxyToken: null,
    desktopRunId: "desktop-test-run",
    localServerRunId: "local-server-test-run",
    ...overrides,
  };
}

type PartitionServer = ReturnType<typeof createLocalServerFromConfig>;

async function createAsset(
  server: PartitionServer,
  partition: { organizationId: string },
  name: string,
) {
  seedSyncedReferenceData(server.database, {
    organizationId: partition.organizationId,
    unitId: 1,
  });
  const response = await createAssetStub(server.app, name);

  expect(response.status, await response.clone().text()).toBe(201);
  return response;
}

async function listAssetNames(
  app: ReturnType<typeof createLocalServerFromConfig>["app"],
) {
  const response = await app.request("/api/assets");
  expect(response.status).toBe(200);

  const body: unknown = await response.json();
  const rows =
    body &&
    typeof body === "object" &&
    "data" in body &&
    Array.isArray(body.data)
      ? body.data
      : [];

  return rows.map((row: unknown) =>
    row && typeof row === "object" && "name" in row ? String(row.name) : "",
  );
}

describe("switching accounts on one machine", () => {
  it("gives each account its own database, and neither can read the other", async () => {
    const dataRoot = createDataRoot();

    const anaServer = createLocalServerFromConfig(
      configFor(dataRoot, ana),
      testMethodEngine,
    );
    await createAsset(anaServer, ana, "Balanca da Ana");
    expect(await listAssetNames(anaServer.app)).toEqual(["Balanca da Ana"]);

    const brunoServer = createLocalServerFromConfig(
      configFor(dataRoot, bruno),
      testMethodEngine,
    );

    expect(await listAssetNames(brunoServer.app)).toEqual([]);

    await createAsset(brunoServer, bruno, "Balanca do Bruno");
    expect(await listAssetNames(brunoServer.app)).toEqual(["Balanca do Bruno"]);
  });

  it("leaves the outgoing account's data and queued work intact", async () => {
    const dataRoot = createDataRoot();

    const anaServer = createLocalServerFromConfig(
      configFor(dataRoot, ana),
      testMethodEngine,
    );
    await createAsset(anaServer, ana, "Balanca da Ana");
    const anaPendingBefore = countPendingOutbox(anaServer.database);
    expect(anaPendingBefore).toBeGreaterThan(0);

    createLocalServerFromConfig(configFor(dataRoot, bruno), testMethodEngine);

    const anaAgain = createLocalServerFromConfig(
      configFor(dataRoot, ana),
      testMethodEngine,
    );
    expect(await listAssetNames(anaAgain.app)).toEqual(["Balanca da Ana"]);
    expect(countPendingOutbox(anaAgain.database)).toBe(anaPendingBefore);
  });

  it("writes each partition to a separate file that carries no account id", async () => {
    const dataRoot = createDataRoot();
    createLocalServerFromConfig(configFor(dataRoot, ana), testMethodEngine);
    createLocalServerFromConfig(configFor(dataRoot, bruno), testMethodEngine);

    const anaPath = localDatabasePartitionPath(dataRoot, ana);
    const brunoPath = localDatabasePartitionPath(dataRoot, bruno);

    expect(anaPath).not.toBe(brunoPath);
    expect(existsSync(anaPath)).toBe(true);
    expect(existsSync(brunoPath)).toBe(true);
    expect(anaPath).not.toContain("user-ana");
    expect(brunoPath).not.toContain("user-bruno");
  });

  it("refuses when a host points one account at another's file", async () => {
    const dataRoot = createDataRoot();
    createLocalServerFromConfig(configFor(dataRoot, ana), testMethodEngine);

    expect(() =>
      createLocalServerFromConfig(
        configFor(dataRoot, bruno, {
          dataRoot: null,
          dbPath: localDatabasePartitionPath(dataRoot, ana),
        }),
        testMethodEngine,
      ),
    ).toThrow(LocalDatabaseOwnershipError);
  });

  it("reopens the same database for the returning account", async () => {
    const dataRoot = createDataRoot();
    createLocalServerFromConfig(configFor(dataRoot, ana), testMethodEngine);

    expect(() =>
      createLocalServerFromConfig(configFor(dataRoot, ana), testMethodEngine),
    ).not.toThrow();
  });

  it("separates the same account across two organizations", async () => {
    const dataRoot = createDataRoot();
    const anaOrg2 = { userId: "user-ana", organizationId: "org-2" };

    const first = createLocalServerFromConfig(
      configFor(dataRoot, ana),
      testMethodEngine,
    );
    await createAsset(first, ana, "Balanca da Org 1");

    const second = createLocalServerFromConfig(
      configFor(dataRoot, anaOrg2),
      testMethodEngine,
    );

    expect(await listAssetNames(second.app)).toEqual([]);
  });
});
