import { and, eq, isNull, or, sql } from "drizzle-orm";
import { systemDb } from "@calibra-facil/db";
import {
  organization,
  organizationApiKey,
  organizationApiKeyAuditLog,
  organizationEventLog,
} from "@calibra-facil/db/schema";
import {
  PLATFORM_EVIDENCE_TABLES,
  listEvidenceTables,
  organizationScopeSql,
} from "@calibra-facil/db/records-retention";
import { executeRows } from "../../lib/db";
import { orgDb } from "../../lib/org-db";
import { z } from "zod";

const SOFT_DELETE_SUSPENSION_REASON =
  "Organização excluída: registros regulados retidos";

type Executor = Pick<typeof systemDb, "execute">;

const IDENTIFIER = /^[a-z][a-z0-9_]*$/;

export async function evidenceTablesHoldingRecords(
  organizationId: string,
  executor: Executor = systemDb,
): Promise<string[]> {
  const probes = listEvidenceTables()
    .filter((table) => !PLATFORM_EVIDENCE_TABLES.includes(table))
    .flatMap((table) => {
      const scope = organizationScopeSql(table, organizationId);
      if (!scope || !IDENTIFIER.test(table)) return [];
      return [
        sql`SELECT ${sql.raw(`'${table}'`)}::text AS table_name WHERE EXISTS (SELECT 1 FROM ${sql.identifier(table)} WHERE ${scope})`,
      ];
    });
  if (probes.length === 0) return [];
  const rows = executeRows(
    await executor.execute(sql.join(probes, sql` UNION ALL `)),
    z.object({ table_name: z.string() }),
  );
  // oxlint-disable-next-line unicorn/no-array-sort
  return rows.map((row) => row.table_name).sort();
}

export type SoftDeleteOutcome =
  | { status: "soft_deleted"; deletedAt: Date }
  | { status: "already_deleted" }
  | { status: "not_found" }
  | { status: "not_lab" };

export async function softDeleteLabOrganization(input: {
  organizationId: string;
  deletedBy: string | null;
  reason: string;
  actorMemberId?: string | null;
}): Promise<SoftDeleteOutcome> {
  return orgDb(input.organizationId).transaction(async (tx) => {
    const now = new Date();
    const [updated] = await tx
      .update(organization)
      .set({
        deletedAt: now,
        deletedBy: input.deletedBy,
        deletionReason: input.reason,
        status: "SUSPENDED",
        suspendedAt: sql`coalesce(${organization.suspendedAt}, ${now.toISOString()}::timestamp)`,
        suspensionReason: SOFT_DELETE_SUSPENSION_REASON,
      })
      .where(
        and(
          eq(organization.id, input.organizationId),
          or(eq(organization.type, "LAB"), isNull(organization.type)),
          isNull(organization.deletedAt),
        ),
      )
      .returning();

    if (updated) {
      const revokedKeys = await tx
        .update(organizationApiKey)
        .set({ revokedAt: now, revokedBy: input.deletedBy })
        .where(
          and(
            eq(organizationApiKey.organizationId, input.organizationId),
            isNull(organizationApiKey.revokedAt),
          ),
        )
        .returning();
      if (revokedKeys.length > 0) {
        await tx.insert(organizationApiKeyAuditLog).values(
          revokedKeys.map((key) => ({
            apiKeyId: key.id,
            organizationId: input.organizationId,
            action: "revoke",
            performedBy: input.deletedBy,
            details: { reason: "organization_soft_deleted" },
          })),
        );
      }

      await tx.insert(organizationEventLog).values({
        organizationId: input.organizationId,
        actorUserId: input.deletedBy,
        actorMemberId: input.actorMemberId ?? null,
        action: "organization.soft_deleted",
        entityType: "organization",
        entityId: input.organizationId,
        details: {
          reason: input.reason,
          revokedApiKeys: revokedKeys.length,
        },
      });
      return { status: "soft_deleted", deletedAt: now };
    }

    const [existing] = await tx
      .select({ type: organization.type })
      .from(organization)
      .where(eq(organization.id, input.organizationId))
      .limit(1);
    if (!existing) return { status: "not_found" };
    if (existing.type !== null && existing.type !== "LAB") {
      return { status: "not_lab" };
    }
    return { status: "already_deleted" };
  });
}

export type RemoveLabOrganizationOutcome =
  | { status: "hard_deleted" }
  | { status: "soft_deleted"; recordTables: string[] }
  | { status: "already_deleted" }
  | { status: "not_found" }
  | { status: "not_lab" };

export async function removeLabOrganization(input: {
  organizationId: string;
  deletedBy: string | null;
  reason: string;
}): Promise<RemoveLabOrganizationOutcome> {
  const hardDeleted = await systemDb.transaction(async (tx) => {
    const [locked] = await tx
      .select({ type: organization.type })
      .from(organization)
      .where(eq(organization.id, input.organizationId))
      .for("update");
    if (!locked) return { status: "not_found" } as const;
    if (locked.type !== null && locked.type !== "LAB") {
      return { status: "not_lab" } as const;
    }

    const recordTables = await evidenceTablesHoldingRecords(
      input.organizationId,
      tx,
    );
    if (recordTables.length > 0) {
      return { status: "has_records", recordTables } as const;
    }

    await tx.execute(
      sql`select set_config('calibra.allow_org_purge', 'on', true)`,
    );
    await tx
      .delete(organization)
      .where(eq(organization.id, input.organizationId));
    return { status: "hard_deleted" } as const;
  });

  if (hardDeleted.status !== "has_records") return hardDeleted;

  const outcome = await softDeleteLabOrganization(input);
  return outcome.status === "soft_deleted"
    ? { status: "soft_deleted", recordTables: hardDeleted.recordTables }
    : outcome;
}
