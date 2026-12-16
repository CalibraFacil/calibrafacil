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

const CNPJ = {
  id: 43,
  scheme: "BR_CNPJ",
  value: "12345678000195",
  display: "12.345.678/0001-95",
  issuingCountry: "BR",
  isPrimary: true,
  validationState: "valid",
  verification: null,
};

function mirroredCustomer(id: number, name: string) {
  return {
    id,
    name,
    email: null,
    phone: null,
    address: null,
    compliance: null,
    updatedAt: UPDATED_AT,
  };
}

function frenchCustomer() {
  return {
    ...mirroredCustomer(7, "Métrologie Lyon"),
    country: "FR",
    identifiers: [SIRET, VAT],
  };
}

function brazilianCustomer() {
  return {
    ...mirroredCustomer(9, "Acme"),
    country: "BR",
    identifiers: [CNPJ],
  };
}

function readMirror(database: LocalDatabase, id: string) {
  return database
    .prepare<
      [string],
      { country: string | null; identifiers_json: string | null }
    >("SELECT country, identifiers_json FROM customers WHERE id = ?")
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

describe("migration 0031: the customer mirror keeps identifiers only", () => {
  it("is registered under id 31 and a fresh mirror has no tax_id column", () => {
    expect(
      localDbMigrations.find((migration) => migration.id === 31)?.name,
    ).toBe("drop_customer_tax_id");
    const database = openLocalDatabase({ filePath: databasePath() });
    const columns = customerColumns(database);
    expect(columns.has("tax_id")).toBe(false);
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
      (candidate) => candidate.id < 31,
    )) {
      database.exec(migration.sql);
      record.run(migration.id, migration.name, UPDATED_AT);
    }
    expect(customerColumns(database).has("tax_id")).toBe(true);
    database
      .prepare(
        `INSERT INTO customers (id, remote_id, organization_id, unit_id, name, tax_id, country, identifiers_json, updated_at, sync_state)
         VALUES ('customer:5', 5, 'org-1', 1, 'Balanças Sul', '12.345.678/0001-95', 'BR', @identifiers, @updatedAt, 'synced')`,
      )
      .run({ identifiers: JSON.stringify([CNPJ]), updatedAt: UPDATED_AT });

    runLocalMigrations(database);

    expect(customerColumns(database).has("tax_id")).toBe(false);
    const [customer] = listLocalCustomers(database, {
      page: 1,
      limit: 20,
    }).data;
    expect(customer).toMatchObject({
      id: 5,
      name: "Balanças Sul",
      country: "BR",
      identifiers: [CNPJ],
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
    expect(row?.country).toBe("FR");
    expect(JSON.parse(row?.identifiers_json ?? "null")).toEqual([SIRET, VAT]);
    expect(getLocalCustomerDetail(database, "7")).toMatchObject({
      country: "FR",
      identifiers: [SIRET, VAT],
    });
    database.close();
  });

  it("resolves a customer by its CNPJ, masked or bare", () => {
    const database = openLocalDatabase({ filePath: databasePath() });
    applySyncBootstrap(
      database,
      buildBootstrap({ customers: [brazilianCustomer()] }),
    );
    expect(getLocalCustomerDetail(database, "12345678000195")?.name).toBe(
      "Acme",
    );
    expect(getLocalCustomerDetail(database, "12.345.678/0001-95")?.name).toBe(
      "Acme",
    );
    database.close();
  });

  it("ignores keys it does not know", () => {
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
            ...mirroredCustomer(11, "Partial"),
            country: "France",
            identifiers: [SIRET, { scheme: "FR_SIREN" }, "garbage"],
          },
        ],
      }),
    );

    const customer = getLocalCustomerDetail(database, "11");
    expect(customer?.country).toBeNull();
    expect(customer?.identifiers).toEqual([SIRET]);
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
          brazilianCustomer(),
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

  it("matches a CNPJ display and does not match identifier metadata", () => {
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
