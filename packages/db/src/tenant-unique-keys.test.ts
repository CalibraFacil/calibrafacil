import { readFileSync } from "node:fs";
import { is } from "drizzle-orm";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import * as schema from "./schema";
import { TENANT_COLUMNS, classifyTables } from "./tenancy";

type UniqueKey = {
  table: string;
  name: string;
  signature: string;
  columns: readonly string[];
};

const GLOBAL_UNIQUE_KEYS: Readonly<Record<string, string>> = {
  "calibration_job(supersedes_id)":
    "Pointer to the amended job (a global serial id, so one lab's job by construction): at most one amendment per job. Declared without a foreign key today (architecture review 3.2, amendment links).",
  "asset(public_id)":
    "Opaque gen_random_uuid() used in client URLs; unguessable and never derived from a per-lab sequence.",
  "billing_credit_note(public_id)":
    "Opaque gen_random_uuid() used in client URLs; never derived from a per-lab sequence.",
  "einvoice_connection(public_id)":
    "Opaque gen_random_uuid() in a provider's webhook URL; never derived from a per-lab sequence.",
  "einvoice_transmission(public_id)":
    "Opaque gen_random_uuid() used in client URLs; never derived from a per-lab sequence.",
  "billing_document(public_id)":
    "Opaque gen_random_uuid() used in client URLs; never derived from a per-lab sequence.",
  "mark_accountability(public_id)":
    "Opaque gen_random_uuid() used in client URLs; never derived from a per-lab sequence.",
  "mark_lot(public_id)":
    "Opaque gen_random_uuid() used in client URLs; never derived from a per-lab sequence.",
  "mark_notice(public_id)":
    "Opaque gen_random_uuid() used in client URLs; never derived from a per-lab sequence.",
  "nfse_document(public_id)":
    "Opaque gen_random_uuid() used in client and portal URLs; never derived from a per-lab sequence.",
  "service_order(public_id)":
    "Opaque gen_random_uuid() used in portal URLs; never derived from a per-lab sequence.",
  "calibration_job(public_id)":
    "Opaque gen_random_uuid() used in lab-app URLs; never derived from a per-lab sequence.",
  "calibration_method(public_id)":
    "Opaque gen_random_uuid() used in lab-app URLs; never derived from a per-lab sequence.",
  "calibration_request(public_id)":
    "Opaque gen_random_uuid() used in lab-app URLs; never derived from a per-lab sequence.",
  "calibration_visit(public_id)":
    "Opaque gen_random_uuid() used in lab-app URLs; never derived from a per-lab sequence.",
  "commercial_agreement(public_id)":
    "Opaque gen_random_uuid() used in lab-app URLs; never derived from a per-lab sequence.",
  "control_chart(public_id)":
    "Opaque gen_random_uuid() used in lab-app URLs; never derived from a per-lab sequence.",
  "corrective_action(public_id)":
    "Opaque gen_random_uuid() used in lab-app URLs; never derived from a per-lab sequence.",
  "customer(public_id)":
    "Opaque gen_random_uuid() used in lab-app URLs; never derived from a per-lab sequence.",
  "customer_contact(public_id)":
    "Opaque gen_random_uuid() used in lab-app URLs; never derived from a per-lab sequence.",
  "data_subject_request(public_id)":
    "Opaque gen_random_uuid() used in lab-app URLs; never derived from a per-lab sequence.",
  "customer_group(public_id)":
    "Opaque gen_random_uuid() used in lab-app URLs; never derived from a per-lab sequence.",
  "material(public_id)":
    "Opaque gen_random_uuid() used in lab-app URLs; never derived from a per-lab sequence.",
  "non_conformance(public_id)":
    "Opaque gen_random_uuid() used in lab-app URLs; never derived from a per-lab sequence.",
  "personnel_competence(public_id)":
    "Opaque gen_random_uuid() used in lab-app URLs; never derived from a per-lab sequence.",
  "proficiency_test(public_id)":
    "Opaque gen_random_uuid() used in lab-app URLs; never derived from a per-lab sequence.",
  "reference_standard(public_id)":
    "Opaque gen_random_uuid() used in lab-app URLs; never derived from a per-lab sequence.",
  "service(public_id)":
    "Opaque gen_random_uuid() used in lab-app URLs; never derived from a per-lab sequence.",
  "calibration_job(verification_token)":
    "Random public certificate verification token: a secret, resolved without knowing the lab.",
  "oot_notification(ack_token)":
    "Random acknowledgement token of an e-mail link: a secret, resolved without knowing the lab.",
  "organization_api_key(key_hash)":
    "Hash of a random API key: the key is presented without a lab and selects it.",
  "service_order_public_access_token(token_hash)":
    "Hash of a random public-access token: presented without a lab and selects it.",
  "service_order_public_access_token(code_hash)":
    "Hash of a random short public code: presented without a lab and selects it.",
  "organization_custom_domain(hostname)":
    "A DNS hostname is global by nature; the host selects the lab.",
  "organization_email_domain(hostname)":
    "A sending DNS domain is global by nature; one lab owns it.",
  "sso_provider(provider_id)":
    "Better Auth SSO provider id: the sign-in flow resolves the provider (and so the lab) from it.",
};

function columnNames(columns: readonly unknown[]): string[] {
  return columns.flatMap((column) =>
    typeof column === "object" &&
    column !== null &&
    "name" in column &&
    typeof column.name === "string"
      ? [column.name]
      : [],
  );
}

function signatureOf(table: string, columns: readonly string[]): string {
  return `${table}(${columns.join(",")})`;
}

const tenantTables = new Set(classifyTables().tenant.map((t) => t.name));

function parentScopedColumns(table: string): ReadonlySet<string> {
  for (const value of Object.values(schema)) {
    if (!is(value, PgTable)) continue;
    const config = getTableConfig(value);
    if (config.name !== table) continue;
    return new Set(
      config.foreignKeys.flatMap((foreignKey) => {
        const reference = foreignKey.reference();
        const [column] = reference.columns;
        return reference.columns.length === 1 &&
          column &&
          tenantTables.has(getTableConfig(reference.foreignTable).name)
          ? [column.name]
          : [];
      }),
    );
  }
  return new Set();
}

function schemaUniqueKeys(): UniqueKey[] {
  const keys: UniqueKey[] = [];
  const add = (table: string, name: string, columns: readonly string[]) =>
    keys.push({ table, name, signature: signatureOf(table, columns), columns });
  for (const value of Object.values(schema)) {
    if (!is(value, PgTable)) continue;
    const config = getTableConfig(value);
    if (!tenantTables.has(config.name)) continue;
    for (const index of config.indexes) {
      if (index.config.unique) {
        add(
          config.name,
          index.config.name ?? "?",
          columnNames(index.config.columns),
        );
      }
    }
    for (const unique of config.uniqueConstraints) {
      add(config.name, unique.name ?? "?", columnNames(unique.columns));
    }
    for (const column of config.columns) {
      if (column.isUnique) {
        add(config.name, column.uniqueName ?? "?", [column.name]);
      }
    }
    for (const primaryKey of config.primaryKeys) {
      add(config.name, "primary key", columnNames(primaryKey.columns));
    }
  }
  return keys;
}

function extrasUniqueKeys(): UniqueKey[] {
  const sqlText = readFileSync(
    new URL("../sql/schema-extras.sql", import.meta.url),
    "utf8",
  );
  return [
    ...sqlText.matchAll(
      /CREATE UNIQUE INDEX(?: IF NOT EXISTS)?\s+(\w+)\s+ON\s+(?:public\.)?(\w+)\s+USING btree\s*\(([^)]*)\)/g,
    ),
  ].flatMap(([, name, table, columnList]) =>
    name && table && columnList
      ? [
          {
            table,
            name,
            columns: columnList.split(",").map((column) => column.trim()),
            signature: signatureOf(
              table,
              columnList.split(",").map((column) => column.trim()),
            ),
          },
        ]
      : [],
  );
}

function isLabScoped(key: UniqueKey): boolean {
  if (key.columns.some((column) => TENANT_COLUMNS.includes(column))) {
    return true;
  }
  const parents = parentScopedColumns(key.table);
  return key.columns.some((column) => parents.has(column));
}

function violations(keys: readonly UniqueKey[]): string[] {
  return keys
    .filter(
      (key) =>
        !isLabScoped(key) && GLOBAL_UNIQUE_KEYS[key.signature] === undefined,
    )
    .map((key) => `${key.table}.${key.name} ${key.signature}`);
}

describe("every unique key on a tenant table is scoped to the laboratory", () => {
  it("finds the keys it is meant to police", () => {
    const signatures = new Set(schemaUniqueKeys().map((key) => key.signature));
    expect(signatures.has("service_order(organization_id,number)")).toBe(false);
    expect(
      [...signatures].some((signature) =>
        signature.startsWith("service_order_tag("),
      ),
    ).toBe(true);
    expect(extrasUniqueKeys().length).toBeGreaterThan(0);
  });

  it("schema.ts: no unique index or constraint is global to every lab", () => {
    expect(
      violations(schemaUniqueKeys()),
      "add the organization column to the key (migration + schema.ts + schema-extras.sql); allowlist only a genuinely platform-wide identifier",
    ).toEqual([]);
  });

  it("schema-extras.sql: no unique index is global to every lab", () => {
    expect(violations(extrasUniqueKeys())).toEqual([]);
  });

  it("the allowlist has no stale or pointless entry", () => {
    const keys = [...schemaUniqueKeys(), ...extrasUniqueKeys()];
    for (const signature of Object.keys(GLOBAL_UNIQUE_KEYS)) {
      const matching = keys.filter((key) => key.signature === signature);
      expect(
        matching.length,
        `${signature} is not a unique key`,
      ).toBeGreaterThan(0);
      for (const key of matching) {
        expect(
          isLabScoped(key),
          `${signature} is lab-scoped: drop it from the allowlist`,
        ).toBe(false);
      }
    }
  });
});
