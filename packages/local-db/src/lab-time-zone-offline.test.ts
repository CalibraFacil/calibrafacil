import type { SyncBootstrapResponse } from "@calibra-facil/contracts/sync";
import os from "node:os";
import path from "node:path";
import { mkdtempSync, rmSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  applySyncBootstrap,
  listLocalJobs,
  openLocalDatabase,
  upsertLocalJobProjection,
} from "./index";
import { readLocalLabTimeZone } from "./tenant-snapshot";

// REQ-TZ-OFFLINE: the desktop reads "today" and overdue in the laboratory's
// own zone, which the cloud's bootstrap carries (`organization.timeZone`) and
// the local snapshot keeps, so an offline Auckland laboratory flips "overdue"
// at Auckland's midnight, not São Paulo's.

const tempDirectories: string[] = [];

afterEach(() => {
  vi.useRealTimers();
  for (const directory of tempDirectories.splice(0)) {
    rmSync(directory, { force: true, recursive: true });
  }
});

function bootstrap(timeZone: string | undefined): SyncBootstrapResponse {
  return {
    serverTime: "2026-10-01T10:00:00.000Z",
    user: { id: "user-1", name: "User One", email: "user@example.com" },
    organization: {
      id: "org-1",
      type: "LAB",
      ...(timeZone ? { timeZone } : {}),
    },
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
    syncCursor: "2026-10-01T10:00:00.000Z",
    publishedMethods: [],
    assetTypes: [],
    customers: [],
    assets: [],
    services: [],
    standards: [],
    massCompositionProfiles: [],
    environmentalLimits: [],
    jobs: [],
    serviceOrders: [],
  };
}

function databaseFor(timeZone: string | undefined) {
  const directory = mkdtempSync(path.join(os.tmpdir(), "calibra-tz-"));
  tempDirectories.push(directory);
  const database = openLocalDatabase({
    filePath: path.join(directory, "calibra.sqlite"),
  });
  applySyncBootstrap(database, bootstrap(timeZone), "2026-10-01T11:00:00.000Z");
  upsertLocalJobProjection(database, {
    id: "J-15",
    jobId: "J-15",
    organizationId: "org-1",
    unitId: 1,
    customerId: "customer-local",
    assetId: "asset-local",
    serviceId: "service-local",
    status: "DRAFT",
    dueDate: "2026-10-15T00:00:00.000Z",
    createdAt: "2026-10-01T10:00:00.000Z",
    updatedAt: "2026-10-01T10:00:00.000Z",
  });
  return database;
}

function overdueAt(database: ReturnType<typeof databaseFor>, at: string) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(at));
  const [job] = listLocalJobs(database, { page: 1, limit: 10 }).data;
  return job?.isOverdue;
}

describe("the laboratory's zone offline (REQ-TZ-OFFLINE)", () => {
  it("keeps the zone the cloud's bootstrap carried, and the default without one", () => {
    expect(readLocalLabTimeZone(databaseFor("Pacific/Auckland"))).toBe(
      "Pacific/Auckland",
    );
    expect(readLocalLabTimeZone(databaseFor(undefined))).toBe(
      "America/Sao_Paulo",
    );
  });

  it("flips a job overdue at the laboratory's midnight (Auckland, UTC+13 in October)", () => {
    const auckland = databaseFor("Pacific/Auckland");
    // 23:30 on the 15th in Auckland.
    expect(overdueAt(auckland, "2026-10-15T10:30:00.000Z")).toBe(false);
    // 00:10 on the 16th in Auckland (still the 15th in São Paulo).
    expect(overdueAt(auckland, "2026-10-15T11:10:00.000Z")).toBe(true);

    const saoPaulo = databaseFor(undefined);
    expect(overdueAt(saoPaulo, "2026-10-15T11:10:00.000Z")).toBe(false);
    auckland.close();
    saoPaulo.close();
  });

  it("flips it at Montreal's midnight for a Montreal laboratory", () => {
    const montreal = databaseFor("America/Toronto");
    // 23:30 on the 15th in Montreal (EDT) is already the 16th in São Paulo.
    expect(overdueAt(montreal, "2026-10-16T03:30:00.000Z")).toBe(false);
    expect(overdueAt(montreal, "2026-10-16T04:10:00.000Z")).toBe(true);
    montreal.close();
  });
});
