import type {
  CloudSyncEvent,
  SyncBootstrapResponse,
} from "@calibra-facil/contracts/sync";
import { syncBootstrapResponseSchema } from "@calibra-facil/contracts/sync";
import os from "node:os";
import path from "node:path";
import { mkdtempSync, rmSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import {
  applySyncBootstrap,
  applySyncPullResponse,
  getLocalCustomerDetail,
  listLocalCustomers,
  localDbMigrations,
  openLocalDatabase,
  runLocalMigrations,
  searchLocalAssetsForIntake,
  type LocalDatabase,
} from "./index";

const tempDirectories: string[] = [];

afterEach(() => {
  for (const directory of tempDirectories.splice(0)) {
    rmSync(directory, { force: true, recursive: true });
  }
});

function databasePath() {
  const directory = mkdtempSync(path.join(os.tmpdir(), "calibra-cust-intl-"));
  tempDirectories.push(directory);
  return path.join(directory, "calibra.sqlite");
}

const UPDATED_AT = "2026-12-14T10:00:00.000Z";

function buildBootstrap(
  overrides: Partial<SyncBootstrapResponse>,
): SyncBootstrapResponse {
  return {
    serverTime: UPDATED_AT,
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
    syncCursor: UPDATED_AT,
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
    ...overrides,
  };
}

const SIRET = {
  id: 41,
  scheme: "FR_SIRET",
  value: "73282932000074",
  display: "732 829 320 00074",
  issuingCountry: "FR",
  isPrimary: true,
  validationState: "valid",
  verification: null,
};

const VAT = {
  id: 42,
  scheme: "EU_VAT",
  value: "FR44732829320",
  display: "FR 44 732829320",
  issuingCountry: "FR",
  isPrimary: false,
  validationState: "unchecked",
  verification: null,
};

function legacyCustomer(id: number, name: string, taxId: string | null) {
  return {
    id,
    name,
    taxId,
    email: null,
    phone: null,
    address: null,
    compliance: null,
    updatedAt: UPDATED_AT,
  };
}

function frenchCustomer() {
  return {
    ...legacyCustomer(7, "Métrologie Lyon", SIRET.display),
    country: "FR",
    identifiers: [SIRET, VAT],
  };
}

function readMirror(database: LocalDatabase, id: string) {
  return database
    .prepare<
      [string],
      {
        tax_id: string | null;
        country: string | null;
        identifiers_json: string | null;
      }
    >("SELECT tax_id, country, identifiers_json FROM customers WHERE id = ?")
    .get(id);
}

function customerColumns(database: LocalDatabase) {
  return new Set(
    database
      .prepare<[], { name: string }>("PRAGMA table_info(customers)")
      .all()
      .map((column) => column.name),
  );
}

describe("migration 0029: customer country and identifiers", () => {
  it("is registered under id 29 and a fresh mirror has the columns", () => {
    expect(
      localDbMigrations.find((migration) => migration.id === 29)?.name,
    ).toBe("customer_country_identifiers");
    const database = openLocalDatabase({ filePath: databasePath() });
    const columns = customerColumns(database);
    expect(columns.has("country")).toBe(true);
    expect(columns.has("identifiers_json")).toBe(true);
    database.close();
  });

  it("upgrades a mirror written by the previous schema and keeps its customers", () => {
    const filePath = databasePath();
    const database = openLocalDatabase({ filePath, migrate: false });
    database.exec(`
CREATE TABLE local_schema_migrations (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  applied_at TEXT NOT NULL
);
`);
    const record = database.prepare(
      "INSERT INTO local_schema_migrations (id, name, applied_at) VALUES (?, ?, ?)",
    );
    for (const migration of localDbMigrations.filter(
      (candidate) => candidate.id < 29,
    )) {
      database.exec(migration.sql);
      record.run(migration.id, migration.name, UPDATED_AT);
    }
    expect(customerColumns(database).has("country")).toBe(false);
    database
      .prepare(
        `INSERT INTO customers (id, remote_id, organization_id, unit_id, name, tax_id, updated_at, sync_state)
         VALUES ('customer:5', 5, 'org-1', 1, 'Balanças Sul', '12.345.678/0001-95', @updatedAt, 'synced')`,
      )
      .run({ updatedAt: UPDATED_AT });

    runLocalMigrations(database);

    expect(customerColumns(database).has("identifiers_json")).toBe(true);
    const [customer] = listLocalCustomers(database, {
      page: 1,
      limit: 20,
    }).data;
    expect(customer).toMatchObject({
      id: 5,
      name: "Balanças Sul",
      taxId: "12.345.678/0001-95",
      country: null,
      identifiers: [],
    });
    expect(
      listLocalCustomers(database, { page: 1, limit: 20, query: "0001-95" })
        .pagination.total,
    ).toBe(1);
    database.close();
  });
});

describe("the customer mirror writer", () => {
  it("stores the country and identifiers the cloud sends", () => {
    const database = openLocalDatabase({ filePath: databasePath() });
    applySyncBootstrap(
      database,
      buildBootstrap({ customers: [frenchCustomer()] }),
    );

    const row = readMirror(database, "customer:7");
    expect(row?.tax_id).toBe("732 829 320 00074");
    expect(row?.country).toBe("FR");
    expect(JSON.parse(row?.identifiers_json ?? "null")).toEqual([SIRET, VAT]);
    expect(getLocalCustomerDetail(database, "7")).toMatchObject({
      taxId: "732 829 320 00074",
      country: "FR",
      identifiers: [SIRET, VAT],
    });
    database.close();
  });

  it("tolerates an older cloud that sends neither key", () => {
    const database = openLocalDatabase({ filePath: databasePath() });
    applySyncBootstrap(
      database,
      buildBootstrap({
        customers: [legacyCustomer(9, "Acme", "12345678000195")],
      }),
    );

    expect(readMirror(database, "customer:9")).toEqual({
      tax_id: "12345678000195",
      country: null,
      identifiers_json: null,
    });
    expect(getLocalCustomerDetail(database, "9")).toMatchObject({
      taxId: "12345678000195",
      country: null,
      identifiers: [],
    });
    database.close();
  });

  it("ignores keys it does not know, as an older desktop ignores country and identifiers", () => {
    const payload = {
      ...frenchCustomer(),
      tradingNames: ["ML"],
      legalForm: { code: "5710" },
    };
    const bootstrap = syncBootstrapResponseSchema.parse(
      buildBootstrap({ customers: [payload] }),
    );
    const database = openLocalDatabase({ filePath: databasePath() });

    expect(() => applySyncBootstrap(database, bootstrap)).not.toThrow();
    expect(getLocalCustomerDetail(database, "7")?.name).toBe("Métrologie Lyon");
    database.close();
  });

  it("keeps only well-formed identifiers and an ISO country", () => {
    const database = openLocalDatabase({ filePath: databasePath() });
    applySyncBootstrap(
      database,
      buildBootstrap({
        customers: [
          {
            ...legacyCustomer(11, "Partial", null),
            country: "France",
            identifiers: [SIRET, { scheme: "FR_SIREN" }, "garbage"],
          },
        ],
      }),
    );

    const customer = getLocalCustomerDetail(database, "11");
    expect(customer?.country).toBeNull();
    expect(customer?.identifiers).toEqual([SIRET]);
    expect(customer?.taxId).toBe(SIRET.display);
    database.close();
  });

  it("applies an identifier change pulled from the cloud", () => {
    const database = openLocalDatabase({ filePath: databasePath() });
    applySyncBootstrap(
      database,
      buildBootstrap({ customers: [frenchCustomer()] }),
    );
    const event: CloudSyncEvent = {
      cloudEventId: "cloud:customer:7:2",
      entityType: "customer",
      entityId: 7,
      operation: "upsert",
      occurredAt: "2026-12-14T11:00:00.000Z",
      payload: {
        ...frenchCustomer(),
        taxId: VAT.display,
        identifiers: [{ ...VAT, isPrimary: true }],
        updatedAt: "2026-12-14T11:00:00.000Z",
      },
    };

    applySyncPullResponse(database, {
      cursor: "cursor-2",
      hasMore: false,
      events: [event],
    });

    expect(getLocalCustomerDetail(database, "7")).toMatchObject({
      taxId: VAT.display,
      identifiers: [{ ...VAT, isPrimary: true }],
    });
    database.close();
  });
});

describe("local customer search by identifier", () => {
  function seeded() {
    const database = openLocalDatabase({ filePath: databasePath() });
    applySyncBootstrap(
      database,
      buildBootstrap({
        customers: [
          frenchCustomer(),
          legacyCustomer(9, "Acme", "12.345.678/0001-95"),
        ],
        assetTypes: [{ id: 3, name: "Balança", definition: [] }],
        assets: [
          {
            id: 70,
            customerId: 7,
            assetTypeId: 3,
            unitId: 1,
            name: "Balance 01",
            serialNumber: "SN-70",
            tag: "TAG-70",
            status: "ACTIVE",
            updatedAt: UPDATED_AT,
          },
        ],
      }),
    );
    return database;
  }

  function names(database: LocalDatabase, query: string) {
    return listLocalCustomers(database, { page: 1, limit: 20, query }).data.map(
      (customer) => customer.name,
    );
  }

  it("matches a secondary identifier's normalized value and its display", () => {
    const database = seeded();
    expect(names(database, "FR44732829320")).toEqual(["Métrologie Lyon"]);
    expect(names(database, "FR 44 7328")).toEqual(["Métrologie Lyon"]);
    expect(names(database, "73282932000074")).toEqual(["Métrologie Lyon"]);
    database.close();
  });

  it("still matches the legacy tax id and does not match identifier metadata", () => {
    const database = seeded();
    expect(names(database, "0001-95")).toEqual(["Acme"]);
    expect(names(database, "FR_SIRET")).toEqual([]);
    expect(names(database, "unchecked")).toEqual([]);
    database.close();
  });

  it("keeps the intake search's customer tax id on the primary identifier display", () => {
    const database = seeded();
    const [match] = searchLocalAssetsForIntake(database, {
      query: "TAG-70",
      limit: 10,
    }).data;
    expect(match?.customerName).toBe("Métrologie Lyon");
    expect(match?.customerTaxId).toBe("732 829 320 00074");
    database.close();
  });
});
