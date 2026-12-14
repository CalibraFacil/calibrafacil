import os from "node:os";
import path from "node:path";
import { mkdtempSync, rmSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import {
  applySyncBootstrap,
  applySyncPullResponse,
  getLocalCustomerDetail,
  listLocalCustomers,
  openLocalDatabase,
} from "./index";

const tempDirectories: string[] = [];
const NOW = "2026-01-15T10:00:00.000Z";
const CUSTOMER_PUBLIC_ID = "0f8fad5b-d9cb-469f-a165-70867728950e";

function openTempDatabase() {
  const directory = mkdtempSync(path.join(os.tmpdir(), "calibra-local-db-"));
  tempDirectories.push(directory);
  return openLocalDatabase({
    filePath: path.join(directory, "calibra.sqlite"),
  });
}

afterEach(() => {
  for (const directory of tempDirectories.splice(0)) {
    rmSync(directory, { force: true, recursive: true });
  }
});

function bootstrapWithCustomer(
  database: ReturnType<typeof openLocalDatabase>,
  customer: Record<string, unknown>,
) {
  applySyncBootstrap(database, {
    serverTime: NOW,
    user: { id: "user-1", name: "User One", email: "user@example.com" },
    organization: { id: "org-1", type: "LAB" },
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
    syncCursor: NOW,
    publishedMethods: [],
    assetTypes: [],
    customers: [customer],
    assets: [],
    services: [],
    standards: [],
    massCompositionProfiles: [],
    environmentalLimits: [],
    jobs: [],
    serviceOrders: [],
  });
}

describe("record public ids offline", () => {
  it("keeps the cloud's public id of a synced record and finds the record by it", () => {
    const database = openTempDatabase();
    bootstrapWithCustomer(database, {
      id: 123,
      publicId: CUSTOMER_PUBLIC_ID,
      name: "Acme Lab",
      taxId: null,
      email: null,
      phone: null,
      address: null,
      compliance: null,
      updatedAt: NOW,
    });

    const listed = listLocalCustomers(database, { page: 1, limit: 10 });
    const found = getLocalCustomerDetail(database, CUSTOMER_PUBLIC_ID);

    expect(listed.data.map((customer) => customer.publicId)).toEqual([
      CUSTOMER_PUBLIC_ID,
    ]);
    expect(found?.id).toBe(123);
    database.close();
  });

  it("keeps the public id when a later pull event omits it", () => {
    const database = openTempDatabase();
    bootstrapWithCustomer(database, {
      id: 123,
      publicId: CUSTOMER_PUBLIC_ID,
      name: "Acme Lab",
      updatedAt: NOW,
    });

    applySyncPullResponse(database, {
      cursor: "2026-01-15T10:05:00.000Z",
      hasMore: false,
      events: [
        {
          cloudEventId: "cloud:customer:123:2026-01-15T10:05:00.000Z",
          entityType: "customer",
          entityId: 123,
          operation: "upsert",
          occurredAt: "2026-01-15T10:05:00.000Z",
          payload: {
            id: 123,
            name: "Acme Lab Renamed",
            updatedAt: "2026-01-15T10:05:00.000Z",
          },
        },
      ],
    });

    expect(getLocalCustomerDetail(database, CUSTOMER_PUBLIC_ID)?.name).toBe(
      "Acme Lab Renamed",
    );
    database.close();
  });

  it("falls back to the cloud id for a row synced before public ids existed", () => {
    const database = openTempDatabase();
    bootstrapWithCustomer(database, {
      id: 123,
      name: "Acme Lab",
      updatedAt: NOW,
    });

    const listed = listLocalCustomers(database, { page: 1, limit: 10 });

    expect(listed.data.map((customer) => customer.publicId)).toEqual(["123"]);
    database.close();
  });
});
