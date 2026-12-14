import postgres, { type Sql, type TransactionSql } from "postgres";
import { inferPartyCountry } from "@calibra-facil/shared/country";
import type { CustomerAddress } from "../schema/customers";
import {
  planCustomerCountryAndAddress,
  planLabCountry,
  planLabIdentifier,
  planPartyIdentifier,
  planUnitIdentifier,
  planUnitSubdivision,
  type IdentifierInsert,
} from "./country-and-identifiers";

export type DataMigration = {
  name: string;
  after: string;
  run: (tx: TransactionSql) => Promise<string>;
};

const LEDGER = "drizzle.__calibra_data_migrations";

async function insertIdentifier(tx: TransactionSql, row: IdentifierInsert) {
  await tx`
    insert into party_identifier (
      organization_id, owner_kind, unit_id, customer_id, supplier_id,
      scheme, value, display, issuing_country, is_primary, validation_state
    )
    select ${row.organizationId}, ${row.ownerKind}, ${row.unitId}, ${row.customerId}, ${row.supplierId},
      ${row.scheme}, ${row.value}, ${row.display}, ${row.issuingCountry}, true, ${row.validationState}
    where not exists (
      select 1 from party_identifier p
      where p.organization_id = ${row.organizationId}
        and p.owner_kind = ${row.ownerKind}
        and coalesce(p.unit_id, p.customer_id, p.supplier_id, 0)
          = coalesce(${row.unitId}::int, ${row.customerId}::int, ${row.supplierId}::int, 0)
    )
  `;
}

function stringOrNull(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function addressOrNull(value: unknown): CustomerAddress | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  const address: CustomerAddress = {};
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === "string") Reflect.set(address, key, entry);
  }
  return address;
}

async function countryAndIdentifiers(tx: TransactionSql): Promise<string> {
  let labs = 0;
  let unconfirmed = 0;
  let identifiers = 0;
  let customers = 0;

  const labRows = await tx`
    select id, type, country, cnpj, currency, time_zone, state, subdivision
    from organization
  `;
  for (const row of labRows) {
    const plan = planLabCountry({
      id: String(row.id),
      type: stringOrNull(row.type),
      country: stringOrNull(row.country),
      cnpj: stringOrNull(row.cnpj),
      currency: stringOrNull(row.currency),
      timeZone: stringOrNull(row.time_zone),
      state: stringOrNull(row.state),
      subdivision: stringOrNull(row.subdivision),
    });
    if (plan) {
      labs += 1;
      if (!plan.countryConfirmed) unconfirmed += 1;
      // oxlint-disable-next-line eslint/no-await-in-loop
      await tx`
        update organization
        set country = ${plan.country},
            country_confirmed = ${plan.countryConfirmed},
            subdivision = ${plan.subdivision}
        where id = ${plan.id} and country is null
      `;
    }
    const identifier = planLabIdentifier({
      id: String(row.id),
      type: stringOrNull(row.type),
      cnpj: stringOrNull(row.cnpj),
    });
    if (identifier) {
      identifiers += 1;
      // oxlint-disable-next-line eslint/no-await-in-loop
      await insertIdentifier(tx, identifier);
    }
  }

  const unitRows = await tx`
    select u.id, u.organization_id, o.country as lab_country, u.cnpj, u.state, u.subdivision
    from organization_unit u
    join organization o on o.id = u.organization_id
  `;
  for (const row of unitRows) {
    const unit = {
      id: Number(row.id),
      organizationId: String(row.organization_id),
      labCountry: stringOrNull(row.lab_country),
      cnpj: stringOrNull(row.cnpj),
      state: stringOrNull(row.state),
      subdivision: stringOrNull(row.subdivision),
    };
    const subdivision = planUnitSubdivision(unit);
    if (subdivision) {
      // oxlint-disable-next-line eslint/no-await-in-loop
      await tx`
        update organization_unit set subdivision = ${subdivision}
        where id = ${unit.id} and organization_id = ${unit.organizationId} and subdivision is null
      `;
    }
    const identifier = planUnitIdentifier(unit);
    if (identifier) {
      identifiers += 1;
      // oxlint-disable-next-line eslint/no-await-in-loop
      await insertIdentifier(tx, identifier);
    }
  }

  const customerRows = await tx`
    select id, lab_organization_id, tax_id, country, address from customer
  `;
  for (const row of customerRows) {
    const party = {
      id: Number(row.id),
      organizationId: String(row.lab_organization_id),
      taxId: stringOrNull(row.tax_id),
      country: stringOrNull(row.country),
    };
    const plan = planCustomerCountryAndAddress({
      ...party,
      address: addressOrNull(row.address),
    });
    if (plan) {
      customers += 1;
      // oxlint-disable-next-line eslint/no-await-in-loop
      await tx`
        update customer
        set country = ${plan.country},
            address = ${plan.address === null ? null : tx.json(plan.address)}
        where id = ${party.id} and lab_organization_id = ${party.organizationId}
      `;
    }
    const identifier = planPartyIdentifier(party, "customer");
    if (identifier) {
      identifiers += 1;
      // oxlint-disable-next-line eslint/no-await-in-loop
      await insertIdentifier(tx, identifier);
    }
  }

  const supplierRows = await tx`
    select id, organization_id, tax_id, country from supplier
  `;
  for (const row of supplierRows) {
    const party = {
      id: Number(row.id),
      organizationId: String(row.organization_id),
      taxId: stringOrNull(row.tax_id),
      country: stringOrNull(row.country),
    };
    const identifier = planPartyIdentifier(party, "supplier");
    if (identifier) {
      identifiers += 1;
      // oxlint-disable-next-line eslint/no-await-in-loop
      await insertIdentifier(tx, identifier);
    }
    const country = party.country
      ? null
      : inferPartyCountry({ taxId: party.taxId, cep: null });
    if (country) {
      // oxlint-disable-next-line eslint/no-await-in-loop
      await tx`
        update supplier set country = ${country}
        where id = ${party.id} and organization_id = ${party.organizationId}
          and country is null
      `;
    }
  }

  return `${labs} laboratories given a country (${unconfirmed} to confirm), ${customers} customers updated, ${identifiers} identifiers backfilled`;
}

export const DATA_MIGRATIONS: readonly DataMigration[] = [
  {
    name: "country_and_identifiers",
    after: "0159_country_and_identifiers",
    run: countryAndIdentifiers,
  },
];

export async function runDataMigrations(
  sql: Sql,
  log: (line: string) => void = () => {},
): Promise<string[]> {
  await sql.unsafe(`create schema if not exists drizzle`);
  await sql.unsafe(`
    create table if not exists ${LEDGER} (
      name text primary key,
      applied_at timestamptz not null default now(),
      summary text
    )
  `);
  const applied: string[] = [];
  for (const migration of DATA_MIGRATIONS) {
    // oxlint-disable-next-line eslint/no-await-in-loop
    const summary = await sql.begin(async (tx) => {
      const done = await tx.unsafe(
        `select 1 from ${LEDGER} where name = $1 for update`,
        [migration.name],
      );
      if (done.length > 0) return null;
      await tx.unsafe(`lock table ${LEDGER} in exclusive mode`);
      const again = await tx.unsafe(`select 1 from ${LEDGER} where name = $1`, [
        migration.name,
      ]);
      if (again.length > 0) return null;
      const result = await migration.run(tx);
      await tx.unsafe(`insert into ${LEDGER} (name, summary) values ($1, $2)`, [
        migration.name,
        result,
      ]);
      return result;
    });
    if (summary !== null) {
      applied.push(migration.name);
      log(`  ${migration.name}: ${summary}`);
    }
  }
  return applied;
}

export async function runDataMigrationsAt(
  url: string,
  log: (line: string) => void = () => {},
): Promise<string[]> {
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    return await runDataMigrations(sql, log);
  } finally {
    await sql.end({ timeout: 5 });
  }
}
