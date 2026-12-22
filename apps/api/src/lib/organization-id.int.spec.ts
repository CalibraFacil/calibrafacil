import { z } from "zod";
import { beforeEach, describe, expect, it } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@calibra-facil/db";
import {
  billingDocument,
  billingDocumentItem,
  jobAuditLog,
  jobStandard,
  paymentReceipt,
  receivableInstallment,
  serviceOrderAssetSnapshot,
  serviceOrderCertificateLink,
  serviceOrderExecutionItem,
  serviceOrderQuoteItem,
} from "@calibra-facil/db/schema";
import {
  COMPOSITE_KEYS_ADDED_AFTER_0118,
  CREATED_AFTER_0118,
  ORGANIZATION_BACKFILL,
  listTenancy,
} from "@calibra-facil/db/tenancy";
import { truncateAll } from "../../test/integration/db";
import { hardDeleteOrganizationAsPurge } from "../../test/integration/records-retention";
import { QUOTE_ITEM, seedTenant } from "../../test/integration/tenancy-fixture";
import { extractPgConstraintName, extractPgErrorCode } from "./db-errors";
import { executeRows } from "./db";

async function rejection(
  statement: PromiseLike<unknown>,
): Promise<{ code: string | undefined; constraint: string | undefined }> {
  try {
    await statement;
  } catch (error) {
    return {
      code: extractPgErrorCode(error),
      constraint: extractPgConstraintName(error),
    };
  }
  throw new Error("expected Postgres to refuse the statement");
}

describe("organization_id on every tenant table (migration 0118)", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  describe("REQ-ORG-2: NOT NULL, foreign key to organization ON DELETE RESTRICT", () => {
    it("REQ-ORG-2: every table of the migration has organization_id NOT NULL in Postgres, except the 16 audit logs (nullable, CHECK NOT VALID)", async () => {
      const rows = executeRows(
        await db.execute(sql`
          select table_name, is_nullable from information_schema.columns
           where table_schema = 'public' and column_name = 'organization_id'
             and table_name in (${sql.join(
               ORGANIZATION_BACKFILL.map((entry) => sql`${entry.table}`),
               sql`, `,
             )})`),
        z.object({ table_name: z.string(), is_nullable: z.string() }),
      );
      expect(rows.map((row) => row.table_name).toSorted()).toEqual(
        ORGANIZATION_BACKFILL.map((entry) => entry.table).toSorted(),
      );
      const auditLogs = new Set(
        ORGANIZATION_BACKFILL.filter((entry) => entry.soft).map(
          (entry) => entry.table,
        ),
      );
      for (const row of rows) {
        expect(row.is_nullable, row.table_name).toBe(
          auditLogs.has(row.table_name) ? "YES" : "NO",
        );
      }
      const checks = executeRows(
        await db.execute(sql`
          select conrelid::regclass::text as table_name, convalidated as validated
            from pg_constraint
           where contype = 'c' and conname like '%\_organization\_id\_required'`),
        z.object({ table_name: z.string(), validated: z.boolean() }),
      );
      expect(checks.map((row) => row.table_name).toSorted()).toEqual(
        [...auditLogs].toSorted(),
      );
    });

    it("REQ-ORG-2: ... and a foreign key to organization(id) with ON DELETE RESTRICT", async () => {
      const rows = executeRows(
        await db.execute(sql`
          select conrelid::regclass::text as table_name, confdeltype::text as action
            from pg_constraint
           where contype = 'f' and confrelid = 'public.organization'::regclass
             and pg_get_constraintdef(oid) like 'FOREIGN KEY (organization_id)%'
             and conrelid::regclass::text in (${sql.join(
               ORGANIZATION_BACKFILL.map((entry) => sql`${entry.table}`),
               sql`, `,
             )})`),
        z.object({ table_name: z.string(), action: z.string() }),
      );
      expect(rows.map((row) => row.table_name).toSorted()).toEqual(
        ORGANIZATION_BACKFILL.map((entry) => entry.table).toSorted(),
      );
      for (const row of rows) {
        expect(row.action, row.table_name).toBe("r");
      }
    });

    it("REQ-ORG-2: a child row without an organization, or with an unknown one, is refused", async () => {
      const t = await seedTenant("org-a");
      const missing = await rejection(
        db.execute(
          sql`insert into job_audit_log (job_id, action, performed_by) values (${t.jobId}, 'x', ${t.userId})`,
        ),
      );
      expect(missing.code).toBe("23514");
      expect(missing.constraint).toBe("job_audit_log_organization_id_required");
      const missingChild = await rejection(
        db.execute(
          sql`insert into job_standard (job_id, standard_id) values (${t.jobId}, ${t.standardId})`,
        ),
      );
      expect(missingChild.code).toBe("23502");
      const unknown = await rejection(
        db.insert(jobAuditLog).values({
          organizationId: "no-such-organization",
          jobId: t.jobId,
          action: "x",
          performedBy: t.userId,
        }),
      );
      expect(unknown.code).toBe("23503");
      expect(unknown.constraint).toBe(
        "job_audit_log_organization_id_organization_id_fk",
      );
    });

    it("REQ-ORG-2: deleting an organization that still has child rows is refused, not cascaded", async () => {
      const t = await seedTenant("org-a");
      await db.insert(jobAuditLog).values({
        organizationId: t.orgId,
        jobId: t.jobId,
        action: "create",
        performedBy: t.userId,
      });
      const refused = await rejection(hardDeleteOrganizationAsPurge(t.orgId));
      expect(["23001", "23503"]).toContain(refused.code);
      const [row] = executeRows(
        await db.execute(
          sql`select count(*)::text as remaining from job_audit_log where organization_id = ${t.orgId}`,
        ),
        z.object({ remaining: z.string() }),
      );
      expect(row?.remaining).toBe("1");
    });
  });

  describe("REQ-ORG-3: a child cannot point at another tenant's parent", () => {
    it("REQ-ORG-3: same-tenant children are accepted", async () => {
      const a = await seedTenant("org-a");
      await db.insert(billingDocumentItem).values({
        organizationId: a.orgId,
        documentId: a.documentId,
        description: "Item",
        quantity: 1,
        unitPriceCents: 1000,
        totalCents: 1000,
      });
      await db.insert(paymentReceipt).values({
        organizationId: a.orgId,
        installmentId: a.installmentId,
        recordedBy: a.userId,
        receivedAt: new Date("2026-02-02T00:00:00.000Z"),
        amountCents: 1000,
        paymentMethod: "PIX",
      });
      await db.insert(serviceOrderQuoteItem).values({
        organizationId: a.orgId,
        quoteId: a.quoteId,
        ...QUOTE_ITEM,
      });
      await db.insert(jobStandard).values({
        organizationId: a.orgId,
        jobId: a.jobId,
        standardId: a.standardId,
      });
      const [countRow] = executeRows(
        await db.execute(
          sql`select count(*)::text as count from job_standard where organization_id = ${a.orgId}`,
        ),
        z.object({ count: z.string() }),
      );
      expect(countRow?.count).toBe("1");
    });

    it("REQ-ORG-3: an installment, an invoice line and a receipt of org B cannot hang off org A's document / installment", async () => {
      const a = await seedTenant("org-a");
      const b = await seedTenant("org-b");

      const installment = await rejection(
        db.insert(receivableInstallment).values({
          organizationId: b.orgId,
          documentId: a.documentId,
          installmentNumber: 2,
          dueDate: new Date("2026-03-01T00:00:00.000Z"),
          amountCents: 1,
        }),
      );
      expect(installment).toEqual({
        code: "23503",
        constraint: "receivable_installment_document_id_tenant_fk",
      });

      const line = await rejection(
        db.insert(billingDocumentItem).values({
          organizationId: b.orgId,
          documentId: a.documentId,
          description: "x",
          quantity: 1,
          unitPriceCents: 1,
          totalCents: 1,
        }),
      );
      expect(line).toEqual({
        code: "23503",
        constraint: "billing_document_item_document_id_tenant_fk",
      });

      const receipt = await rejection(
        db.insert(paymentReceipt).values({
          organizationId: b.orgId,
          installmentId: a.installmentId,
          recordedBy: b.userId,
          receivedAt: new Date("2026-02-02T00:00:00.000Z"),
          amountCents: 1,
          paymentMethod: "PIX",
        }),
      );
      expect(receipt).toEqual({
        code: "23503",
        constraint: "payment_receipt_installment_id_tenant_fk",
      });
    });

    it("REQ-ORG-3: service-order children of org B cannot hang off org A's order, quote or execution", async () => {
      const a = await seedTenant("org-a");
      const b = await seedTenant("org-b");

      const snapshot = await rejection(
        db.insert(serviceOrderAssetSnapshot).values({
          organizationId: b.orgId,
          serviceOrderId: a.serviceOrderId,
          assetId: b.assetId,
          assetName: "x",
          assetType: "x",
        }),
      );
      expect(snapshot.constraint).toBe(
        "service_order_asset_snapshot_service_order_id_tenant_fk",
      );

      const quoteItem = await rejection(
        db.insert(serviceOrderQuoteItem).values({
          organizationId: b.orgId,
          quoteId: a.quoteId,
          ...QUOTE_ITEM,
        }),
      );
      expect(quoteItem).toEqual({
        code: "23503",
        constraint: "service_order_quote_item_quote_id_tenant_fk",
      });

      const executionItem = await rejection(
        db.insert(serviceOrderExecutionItem).values({
          organizationId: b.orgId,
          executionId: a.executionId,
          ...QUOTE_ITEM,
          unitCostCents: 0,
        }),
      );
      expect(executionItem).toEqual({
        code: "23503",
        constraint: "service_order_execution_item_execution_id_tenant_fk",
      });
    });

    it("REQ-ORG-3: a child of org A cannot point at org B's secondary parent (standard, certificate job)", async () => {
      const a = await seedTenant("org-a");
      const b = await seedTenant("org-b");

      const standard = await rejection(
        db.insert(jobStandard).values({
          organizationId: a.orgId,
          jobId: a.jobId,
          standardId: b.standardId,
        }),
      );
      expect(standard).toEqual({
        code: "23503",
        constraint: "job_standard_standard_id_tenant_fk",
      });

      const link = await rejection(
        db.insert(serviceOrderCertificateLink).values({
          organizationId: a.orgId,
          serviceOrderId: a.serviceOrderId,
          certificateJobId: b.jobId,
          linkedByUserId: a.userId,
        }),
      );
      expect(link).toEqual({
        code: "23503",
        constraint:
          "service_order_certificate_link_certificate_job_id_tenant_fk",
      });
    });

    it("REQ-ORG-3: the composite key cascades like its single-column twin (owned parts go with their owner)", async () => {
      const a = await seedTenant("org-a");
      await db.insert(billingDocumentItem).values({
        organizationId: a.orgId,
        documentId: a.documentId,
        description: "Item",
        quantity: 1,
        unitPriceCents: 1,
        totalCents: 1,
      });
      await db
        .delete(billingDocument)
        .where(
          and(
            eq(billingDocument.id, a.documentId),
            eq(billingDocument.organizationId, a.orgId),
          ),
        );
      const [countRow] = executeRows(
        await db.execute(
          sql`select (select count(*) from billing_document_item) + (select count(*) from receivable_installment) as count`,
        ),
        z.object({ count: z.string() }),
      ).map((row) => ({ count: String(row.count) }));
      expect(countRow?.count).toBe("0");
    });
  });
});

async function fillerRow(
  table: string,
  explicit: Record<string, string>,
): Promise<{ columns: string; values: string }> {
  const columns = executeRows(
    await db.execute(sql`
      select column_name, data_type, is_nullable, column_default, is_identity, is_generated
        from information_schema.columns
       where table_schema = 'public' and table_name = ${table}
       order by ordinal_position`),
    z.object({
      column_name: z.string(),
      data_type: z.string(),
      is_nullable: z.string(),
      column_default: z.string().nullable(),
      is_identity: z.string(),
      is_generated: z.string(),
    }),
  );
  const names: string[] = [];
  const values: string[] = [];
  for (const column of columns) {
    const explicitValue = explicit[column.column_name];
    if (explicitValue !== undefined) {
      names.push(`"${column.column_name}"`);
      values.push(explicitValue);
      continue;
    }
    if (
      column.is_nullable === "YES" ||
      column.column_default !== null ||
      column.is_identity === "YES" ||
      column.is_generated === "ALWAYS"
    ) {
      continue;
    }
    names.push(`"${column.column_name}"`);
    switch (column.data_type) {
      case "integer":
      case "bigint":
      case "smallint":
      case "numeric":
      case "real":
      case "double precision":
        values.push("1");
        break;
      case "boolean":
        values.push("false");
        break;
      case "jsonb":
      case "json":
        values.push("'{}'");
        break;
      case "ARRAY":
        values.push("'{}'");
        break;
      case "date":
      case "timestamp without time zone":
      case "timestamp with time zone":
        values.push("now()");
        break;
      default:
        values.push("'x'");
    }
  }
  return { columns: names.join(", "), values: values.join(", ") };
}

const COMPOSITE_KEYS = listTenancy().flatMap((table) => table.compositeKeys);

const CHECKED_FILLERS: Record<string, Record<string, string>> = {
  issued_certificate_status_event: { event: "'ISSUED'", source: "'api'" },
  legal_metrology_authorization: { kind: "'BR_PERMISSIONARIA'" },
  asset_model_approval: { kind: "'CA_NOA'" },
  party_identifier: { scheme: "'BR_CNPJ'", validation_state: "'valid'" },
  laboratory_accreditation: { body_code: "'other'", number: "'ACC-1'" },
  billing_document_tax_line: {
    tax_type: "'VAT'",
    category: "'standard'",
    rate_percent: "20",
  },
  billing_credit_note: {
    series: "'CN'",
    instrument: "'credit_note'",
    scope: "'full'",
    reason_code: "'other'",
    reason: "'Credited'",
  },
  billing_credit_note_tax_line: {
    tax_type: "'VAT'",
    category: "'standard'",
    rate_percent: "20",
  },
  customer_tax_exemption: {
    jurisdiction: "'US-TX'",
    certificate_number: "'EX-1'",
  },
  customer_contact: { name: "'Contact'" },
  customer_contact_consent: { status: "'granted'", source: "'form'" },
  mark_lot: {
    tracking: "'count'",
    quantity: "1",
    remaining: "1",
    supply_model: "'own'",
  },
  mark_entry: {
    action: "'removed'",
    origin: "'other'",
    source: "'cloud'",
    number_text: "'x'",
  },
  mark_notice: { kind: "'irregularity'" },
  einvoice_connection: {
    id: "'probe-einvoice-connection'",
    provider: "'billit'",
    channel: "'peppol'",
  },
  einvoice_transmission: {
    payload_sha256: `'${"0".repeat(64)}'`,
    channel: "'cfdi'",
  },
};

const ONE_PARENT_OF: Record<string, readonly string[]> = {
  mark_entry: ["service_order_id", "calibration_job_id"],
  einvoice_transmission: [
    "billing_document_id",
    "credit_note_id",
    "payment_receipt_id",
  ],
};

const PARTY_IDENTIFIER_OWNER_KINDS: Record<string, string> = {
  unit_id: "'unit'",
  customer_id: "'customer'",
  supplier_id: "'supplier'",
};

function checkedFillers(key: { table: string; column: string }) {
  const ownerKind =
    key.table === "party_identifier"
      ? PARTY_IDENTIFIER_OWNER_KINDS[key.column]
      : undefined;
  return {
    ...CHECKED_FILLERS[key.table],
    ...(ownerKind ? { owner_kind: ownerKind } : {}),
  };
}

type ProbeTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function insertProbeParent(
  tx: ProbeTransaction,
  key: { parent: string; parentOrgColumn: string },
  organization: string,
): Promise<string> {
  const parentRow = await fillerRow(
    key.parent,
    await withOneParent(tx, key.parent, {
      ...CHECKED_FILLERS[key.parent],
      [key.parentOrgColumn]: organization,
    }),
  );
  const [parent] = executeRows(
    await tx.execute(
      sql.raw(
        `insert into "${key.parent}" (${parentRow.columns}) values (${parentRow.values}) returning id`,
      ),
    ),
    z.object({ id: z.union([z.number(), z.string()]) }),
  );
  if (!parent) throw new Error(`probe ${key.parent} not stored`);
  return typeof parent.id === "number" ? String(parent.id) : `'${parent.id}'`;
}

async function withOneParent(
  tx: ProbeTransaction,
  table: string,
  row: Record<string, string>,
): Promise<Record<string, string>> {
  const group = ONE_PARENT_OF[table];
  if (!group || group.some((column) => row[column] !== undefined)) return row;
  const [column] = group;
  const sibling = COMPOSITE_KEYS.find(
    (key) => key.table === table && key.column === column,
  );
  const organization = row.organization_id;
  if (!column || !sibling || organization === undefined) {
    throw new Error(`no sibling parent for ${table}`);
  }
  return {
    ...row,
    [column]: await insertProbeParent(tx, sibling, organization),
  };
}

describe("REQ-ORG-3: every composite tenant key refuses a cross-tenant child (all of them, from the registry)", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-ORG-3: the registry lists the 29 composite keys of migration 0118", () => {
    const migration0118 = COMPOSITE_KEYS.filter(
      (key) =>
        !CREATED_AFTER_0118.includes(key.table) &&
        !(key.name in COMPOSITE_KEYS_ADDED_AFTER_0118),
    );
    expect(migration0118).toHaveLength(29);
    expect(new Set(migration0118.map((key) => key.name)).size).toBe(29);
    expect(new Set(COMPOSITE_KEYS.map((key) => key.name)).size).toBe(
      COMPOSITE_KEYS.length,
    );
  });

  async function recreateKeyOver(
    key: (typeof COMPOSITE_KEYS)[number],
    childOrganization: string,
  ): Promise<{
    code: string | undefined;
    constraint: string | undefined;
  } | null> {
    class Rollback extends Error {}
    let outcome: Awaited<ReturnType<typeof rejection>> | null = null;
    try {
      await db.transaction(async (tx) => {
        const definition = executeRows(
          await tx.execute(sql`
            select pg_get_constraintdef(oid) as definition from pg_constraint
             where conname = ${key.name} and conrelid = ${key.table}::regclass`),
          z.object({ definition: z.string() }),
        )[0]?.definition;
        if (!definition) throw new Error(`${key.name} does not exist`);

        await tx.execute(sql`set local session_replication_role = replica`);
        const parent = await insertProbeParent(tx, key, "'org-xt-a'");
        const childRow = await fillerRow(
          key.table,
          await withOneParent(tx, key.table, {
            ...checkedFillers(key),
            organization_id: `'${childOrganization}'`,
            [key.column]: parent,
          }),
        );
        await tx.execute(
          sql.raw(
            `insert into "${key.table}" (${childRow.columns}) values (${childRow.values})`,
          ),
        );
        await tx.execute(sql`set local session_replication_role = origin`);

        const recreate = async () => {
          await tx.execute(
            sql.raw(`alter table "${key.table}" drop constraint "${key.name}"`),
          );
          await tx.execute(
            sql.raw(
              `alter table "${key.table}" add constraint "${key.name}" ${definition}`,
            ),
          );
        };
        outcome = await rejection(recreate());
        throw new Rollback();
      });
    } catch (error) {
      if (!(error instanceof Rollback)) {
        if (outcome === null) throw error;
      }
    }
    return outcome;
  }

  it.each(COMPOSITE_KEYS.map((key) => [key.name, key] as const))(
    "REQ-ORG-3: %s refuses a child of another laboratory and accepts a child of the parent's own",
    async (_name, key) => {
      const crossTenant = await recreateKeyOver(key, "org-xt-b");
      expect(crossTenant?.code).toBe("23503");
      expect(crossTenant?.constraint).toBe(key.name);
      await expect(recreateKeyOver(key, "org-xt-a")).rejects.toThrow(
        "expected Postgres to refuse the statement",
      );
    },
  );
});
