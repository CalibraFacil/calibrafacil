import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { asc, eq, sql } from "drizzle-orm";
import { db } from "@calibra-facil/db";
import { runDataMigrationsAt } from "@calibra-facil/db/data-migrations";
import {
  customer,
  legalMetrologyAuthorization,
  organization,
  organizationUnit,
  partyIdentifier,
  supplier,
} from "@calibra-facil/db/schema";
import { truncateAll } from "../../../test/integration/db";
import { seedOrg } from "../../../test/integration/seed";
import { withStatusRepair } from "../../../test/integration/state-fixtures";

const VALID_CNPJ = "11.222.333/0001-81";
const UNIT_CNPJ = "11.444.777/0001-61";
const VALID_CPF = "529.982.247-25";
const LEDGER = "drizzle.__calibra_data_migrations";

function ownerUrl(): string {
  const url = process.env.DATABASE_OWNER_URL ?? process.env.DATABASE_URL;
  if (!url) throw new Error("the harness sets no database URL");
  return url;
}

function permissionariaBackfillSql(): string {
  const migration = readFileSync(
    new URL(
      "../../../../../packages/db/drizzle/0157_country_and_identifiers.sql",
      import.meta.url,
    ),
    "utf8",
  );
  const statement = migration
    .split("--> statement-breakpoint")
    .map((part) => part.trim())
    .find((part) =>
      part.startsWith('INSERT INTO "legal_metrology_authorization"'),
    );
  if (!statement) throw new Error("0157 has no permissionária backfill");
  return statement;
}

async function clientOrg(id: string, cnpj: string | null) {
  await withStatusRepair((tx) =>
    tx.insert(organization).values({
      id,
      name: id,
      slug: id,
      type: "CLIENT",
      status: "ACTIVE",
      cnpj,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
    }),
  );
}

async function legacyCustomer(params: {
  labId: string;
  name: string;
  taxId: string | null;
  address?: (typeof customer.$inferInsert)["address"];
}) {
  const authId = `client-${params.name.toLowerCase().replace(/\W+/g, "-")}`;
  await clientOrg(authId, null);
  const [row] = await db
    .insert(customer)
    .values({
      name: params.name,
      taxId: params.taxId,
      address: params.address ?? null,
      authOrganizationId: authId,
      labOrganizationId: params.labId,
    })
    .returning({ id: customer.id });
  if (!row) throw new Error("customer insert failed");
  return row.id;
}

async function seedLegacyWorld() {
  const br = await seedOrg({ orgId: "lab-br", userId: "user-br" });
  const ca = await seedOrg({ orgId: "lab-ca", userId: "user-ca" });
  await withStatusRepair(async (tx) => {
    await tx
      .update(organization)
      .set({
        cnpj: VALID_CNPJ,
        currency: "BRL",
        timeZone: "America/Sao_Paulo",
        state: "sp",
        cep: "80530-000",
        permissionariaAuthorizationNumber: " RBMLQ-77 ",
        permissionariaAuthorizationState: "sp",
      })
      .where(eq(organization.id, br.orgId));
    await tx
      .update(organization)
      .set({ currency: "CAD", timeZone: "America/Toronto", state: "ON" })
      .where(eq(organization.id, ca.orgId));
    await tx
      .update(organizationUnit)
      .set({ cnpj: UNIT_CNPJ, state: "SP" })
      .where(eq(organizationUnit.id, br.unitId));
  });
  await clientOrg("client-with-cnpj", VALID_CNPJ);

  const customers = {
    cnpj: await legacyCustomer({
      labId: br.orgId,
      name: "Com CNPJ",
      taxId: VALID_CNPJ,
    }),
    cpf: await legacyCustomer({
      labId: br.orgId,
      name: "Com CPF",
      taxId: VALID_CPF,
    }),
    garbage: await legacyCustomer({
      labId: br.orgId,
      name: "Lixo",
      taxId: "123",
    }),
    cepOnly: await legacyCustomer({
      labId: br.orgId,
      name: "So CEP",
      taxId: null,
      address: {
        cep: "01310-100",
        street: "Avenida Paulista",
        neighbourhood: "Bela Vista",
        city: "São Paulo",
        state: "SP",
      },
    }),
    foreign: await legacyCustomer({
      labId: br.orgId,
      name: "Estrangeiro",
      taxId: "DE136695976",
      address: { street: "Industriestraße 5", city: "Braunschweig" },
    }),
  };

  const [supplierRow] = await db
    .insert(supplier)
    .values({ organizationId: br.orgId, name: "Fornecedor", taxId: VALID_CPF })
    .returning({ id: supplier.id });
  if (!supplierRow) throw new Error("supplier insert failed");

  return { br, ca, customers, supplierId: supplierRow.id };
}

async function snapshot() {
  return {
    labs: await db
      .select({
        id: organization.id,
        country: organization.country,
        countryConfirmed: organization.countryConfirmed,
        subdivision: organization.subdivision,
      })
      .from(organization)
      .orderBy(asc(organization.id)),
    units: await db
      .select({
        id: organizationUnit.id,
        subdivision: organizationUnit.subdivision,
      })
      .from(organizationUnit)
      .orderBy(asc(organizationUnit.id)),
    customers: await db
      .select({
        id: customer.id,
        country: customer.country,
        taxId: customer.taxId,
        address: customer.address,
      })
      .from(customer)
      .orderBy(asc(customer.id)),
    suppliers: await db
      .select({ id: supplier.id, country: supplier.country })
      .from(supplier),
    identifiers: await db
      .select({
        organizationId: partyIdentifier.organizationId,
        ownerKind: partyIdentifier.ownerKind,
        unitId: partyIdentifier.unitId,
        customerId: partyIdentifier.customerId,
        supplierId: partyIdentifier.supplierId,
        scheme: partyIdentifier.scheme,
        value: partyIdentifier.value,
        display: partyIdentifier.display,
        isPrimary: partyIdentifier.isPrimary,
        validationState: partyIdentifier.validationState,
      })
      .from(partyIdentifier)
      .orderBy(asc(partyIdentifier.id)),
    authorizations: await db
      .select({
        organizationId: legalMetrologyAuthorization.organizationId,
        kind: legalMetrologyAuthorization.kind,
        authority: legalMetrologyAuthorization.authority,
        number: legalMetrologyAuthorization.number,
        region: legalMetrologyAuthorization.region,
      })
      .from(legalMetrologyAuthorization),
  };
}

describe("country_and_identifiers data migration on legacy rows", () => {
  beforeEach(async () => {
    await truncateAll();
    await db.execute(sql.raw(`drop table if exists ${LEDGER}`));
  });

  it("backfills every rule once and a second run changes nothing", async () => {
    const world = await seedLegacyWorld();

    const applied = await runDataMigrationsAt(ownerUrl());
    expect(applied).toEqual(["country_and_identifiers"]);
    await db.execute(sql.raw(permissionariaBackfillSql()));

    const after = await snapshot();

    expect(
      after.labs
        .filter((row) => row.id.startsWith("client-"))
        .every((row) => row.country === null),
    ).toBe(true);
    const lab = (id: string) => after.labs.find((row) => row.id === id);
    expect(lab("lab-br")).toEqual({
      id: "lab-br",
      country: "BR",
      countryConfirmed: true,
      subdivision: "BR-SP",
    });
    expect(lab("lab-ca")).toEqual({
      id: "lab-ca",
      country: "CA",
      countryConfirmed: false,
      subdivision: null,
    });
    expect(lab("client-with-cnpj")).toMatchObject({ country: null });

    expect(
      after.units.find((unit) => unit.id === world.br.unitId)?.subdivision,
    ).toBe("BR-SP");
    expect(
      after.units.find((unit) => unit.id === world.ca.unitId)?.subdivision,
    ).toBeNull();

    const customerRow = (id: number) =>
      after.customers.find((row) => row.id === id);
    expect(customerRow(world.customers.cnpj)).toMatchObject({
      country: "BR",
      taxId: VALID_CNPJ,
    });
    expect(customerRow(world.customers.cpf)).toMatchObject({
      country: "BR",
      taxId: VALID_CPF,
    });
    expect(customerRow(world.customers.garbage)).toMatchObject({
      country: null,
      taxId: "123",
    });
    expect(customerRow(world.customers.cepOnly)).toEqual({
      id: world.customers.cepOnly,
      country: "BR",
      taxId: null,
      address: {
        cep: "01310-100",
        street: "Avenida Paulista",
        neighbourhood: "Bela Vista",
        city: "São Paulo",
        state: "SP",
        postalCode: "01310-100",
        locality: "Bela Vista",
        subdivision: "BR-SP",
        country: "BR",
      },
    });
    expect(customerRow(world.customers.foreign)).toEqual({
      id: world.customers.foreign,
      country: null,
      taxId: "DE136695976",
      address: { street: "Industriestraße 5", city: "Braunschweig" },
    });
    expect(after.suppliers).toEqual([{ id: world.supplierId, country: "BR" }]);

    const identifier = (
      predicate: (row: (typeof after.identifiers)[number]) => boolean,
    ) => after.identifiers.filter(predicate);
    expect(identifier((row) => row.ownerKind === "organization")).toEqual([
      {
        organizationId: "lab-br",
        ownerKind: "organization",
        unitId: null,
        customerId: null,
        supplierId: null,
        scheme: "BR_CNPJ",
        value: "11222333000181",
        display: VALID_CNPJ,
        isPrimary: true,
        validationState: "valid",
      },
    ]);
    expect(identifier((row) => row.ownerKind === "unit")).toEqual([
      expect.objectContaining({
        organizationId: "lab-br",
        unitId: world.br.unitId,
        scheme: "BR_CNPJ",
        value: "11444777000161",
        validationState: "valid",
      }),
    ]);
    const forCustomer = (id: number) =>
      identifier((row) => row.customerId === id);
    expect(forCustomer(world.customers.cnpj)).toEqual([
      expect.objectContaining({
        organizationId: "lab-br",
        scheme: "BR_CNPJ",
        value: "11222333000181",
        isPrimary: true,
        validationState: "valid",
      }),
    ]);
    expect(forCustomer(world.customers.cpf)).toEqual([
      expect.objectContaining({ scheme: "BR_CPF", value: "52998224725" }),
    ]);
    expect(forCustomer(world.customers.garbage)).toEqual([
      expect.objectContaining({
        scheme: "UNSPECIFIED",
        value: "123",
        validationState: "unchecked",
      }),
    ]);
    expect(forCustomer(world.customers.cepOnly)).toEqual([]);
    expect(forCustomer(world.customers.foreign)).toEqual([
      expect.objectContaining({
        scheme: "UNSPECIFIED",
        validationState: "unchecked",
      }),
    ]);
    expect(identifier((row) => row.supplierId === world.supplierId)).toEqual([
      expect.objectContaining({ ownerKind: "supplier", scheme: "BR_CPF" }),
    ]);

    expect(after.authorizations).toEqual([
      {
        organizationId: "lab-br",
        kind: "BR_PERMISSIONARIA",
        authority: "Inmetro",
        number: "RBMLQ-77",
        region: "BR-SP",
      },
    ]);

    expect(await runDataMigrationsAt(ownerUrl())).toEqual([]);
    expect(await snapshot()).toEqual(after);

    await db.execute(sql.raw(`drop table if exists ${LEDGER}`));
    expect(await runDataMigrationsAt(ownerUrl())).toEqual([
      "country_and_identifiers",
    ]);
    await db.execute(sql.raw(permissionariaBackfillSql()));
    expect(await snapshot()).toEqual(after);
  });
});
