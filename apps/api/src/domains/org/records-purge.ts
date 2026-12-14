import { errorMessage } from "@calibra-facil/shared/telemetry";
import { readRetentionConfig } from "@calibra-facil/config";
import { sql } from "drizzle-orm";
import { systemDb } from "@calibra-facil/db";
import { platformEventLog } from "@calibra-facil/db/schema";
import {
  PLATFORM_EVIDENCE_TABLES,
  listEvidenceTables,
  organizationErasureOrder,
  organizationScopeSql,
  recordDateColumns,
} from "@calibra-facil/db/records-retention";
import { executeRows } from "../../lib/db";
import { z } from "zod";

type PurgeMode = "dry-run" | "execute";

export type PurgeConfig = { enabled: boolean; mode: PurgeMode };

export function readPurgeConfig(
  env?: Record<string, string | undefined>,
): PurgeConfig {
  const { purgeEnabled, purgeMode } = readRetentionConfig(env);
  return { enabled: purgeEnabled, mode: purgeMode };
}

export type PurgeDecision = {
  organizationId: string;
  slug: string;
  deletedAt: Date;
  retentionYears: number;
  legalHold: boolean;
  newestEvidenceAt: Date | null;
  retainUntil: Date | null;
  verdict: "eligible" | "legal_hold" | "in_retention";
};

type Executor = Pick<
  Parameters<Parameters<typeof systemDb.transaction>[0]>[0],
  "execute"
>;

const IDENTIFIER = /^[a-z][a-z0-9_]*$/;

function toDate(value: unknown): Date | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value;
  if (typeof value === "number") return new Date(value);
  if (typeof value !== "string") return null;
  const iso = value.trim().replace(" ", "T");
  const hasOffset = /T.*(Z|[+-]\d{2}(:?\d{2})?)$/.test(iso);
  const parsed = new Date(hasOffset ? iso : `${iso}Z`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

async function newestEvidenceAt(
  executor: Executor,
  organizationId: string,
): Promise<Date | null> {
  const probes = listEvidenceTables()
    .filter((table) => !PLATFORM_EVIDENCE_TABLES.includes(table))
    .flatMap((table) => {
      const scope = organizationScopeSql(table, organizationId);
      const columns = recordDateColumns(table);
      if (!scope || columns.length === 0 || !IDENTIFIER.test(table)) return [];
      const newest = sql.join(
        columns.map((column) => sql`${sql.identifier(column)}::timestamp`),
        sql`, `,
      );
      return [
        sql`SELECT max(greatest(${newest})) AS newest FROM ${sql.identifier(table)} WHERE ${scope}`,
      ];
    });
  if (probes.length === 0) return null;
  const rows = executeRows(
    await executor.execute(
      sql`SELECT max(newest) AS newest FROM (${sql.join(probes, sql` UNION ALL `)}) AS evidence`,
    ),
    z.object({ newest: z.unknown() }),
  );
  return toDate(rows[0]?.newest);
}

export async function evaluatePurgeCandidates(
  now: Date = new Date(),
  executor: Executor = systemDb,
  onlyOrganizationId: string | null = null,
): Promise<PurgeDecision[]> {
  const organizations = executeRows(
    await executor.execute(sql`
      SELECT id, slug, deleted_at, retention_years, legal_hold
        FROM organization
       WHERE deleted_at IS NOT NULL
         AND coalesce(type, 'LAB') = 'LAB'
         AND (${onlyOrganizationId}::text IS NULL OR id = ${onlyOrganizationId})
       ORDER BY deleted_at, id`),
    z.object({
      id: z.string(),
      slug: z.string(),
      deleted_at: z.unknown(),
      retention_years: z.coerce.number(),
      legal_hold: z.boolean(),
    }),
  );

  const decisions: PurgeDecision[] = [];
  for (const row of organizations) {
    const deletedAt = toDate(row.deleted_at);
    if (!deletedAt) continue;
    // oxlint-disable-next-line eslint/no-await-in-loop
    const evidenceAt = await newestEvidenceAt(executor, row.id);
    const newest =
      evidenceAt && evidenceAt.getTime() > deletedAt.getTime()
        ? evidenceAt
        : deletedAt;
    const [until] = executeRows(
      // oxlint-disable-next-line eslint/no-await-in-loop
      await executor.execute(
        sql`SELECT calibra_retain_until(${row.id}, ${newest.toISOString()}::timestamp) AS retain_until`,
      ),
      z.object({ retain_until: z.unknown() }),
    );
    const retainUntil = toDate(until?.retain_until);
    const inRetention =
      retainUntil === null || retainUntil.getTime() > now.getTime();
    decisions.push({
      organizationId: row.id,
      slug: row.slug,
      deletedAt,
      retentionYears: row.retention_years,
      legalHold: row.legal_hold,
      newestEvidenceAt: evidenceAt,
      retainUntil,
      verdict: row.legal_hold
        ? "legal_hold"
        : inRetention
          ? "in_retention"
          : "eligible",
    });
  }
  return decisions;
}

class PurgeSkipped extends Error {
  constructor(readonly reason: string) {
    super(`purge skipped: ${reason}`);
  }
}

type PurgeOutcome =
  | { organizationId: string; status: "would_purge" }
  | {
      organizationId: string;
      status: "purged";
      deletedRows: Record<string, number>;
    }
  | { organizationId: string; status: "skipped"; reason: string }
  | { organizationId: string; status: "failed"; message: string };

export type PurgeRunResult = {
  enabled: boolean;
  mode: PurgeMode;
  evaluated: number;
  eligible: string[];
  outcomes: PurgeOutcome[];
};

async function writePlatformEvent(
  action: string,
  organizationId: string,
  details: Record<string, unknown>,
) {
  await systemDb.insert(platformEventLog).values({
    actorUserId: null,
    targetUserId: null,
    action,
    entityType: "organization",
    entityId: organizationId,
    details,
  });
}

function describeDecision(decision: PurgeDecision) {
  return {
    slug: decision.slug,
    deletedAt: decision.deletedAt.toISOString(),
    retentionYears: decision.retentionYears,
    newestEvidenceAt: decision.newestEvidenceAt?.toISOString() ?? null,
    retainUntil: decision.retainUntil?.toISOString() ?? null,
  };
}

async function executePurge(
  decision: PurgeDecision,
  now: Date,
): Promise<PurgeOutcome> {
  const organizationId = decision.organizationId;
  await writePlatformEvent("records.purge.started", organizationId, {
    ...describeDecision(decision),
    mode: "execute",
  });

  try {
    const deletedRows = await systemDb.transaction(async (tx) => {
      await tx.execute(
        sql`select set_config('calibra.allow_org_purge', 'on', true)`,
      );
      await tx.execute(
        sql`select set_config('calibra.allow_audit_rewrite', 'on', true)`,
      );

      await tx.execute(
        sql`SELECT id FROM organization WHERE id = ${organizationId} FOR UPDATE`,
      );
      const [current] = await evaluatePurgeCandidates(now, tx, organizationId);
      if (current?.verdict !== "eligible") {
        throw new PurgeSkipped(current?.verdict ?? "restored");
      }

      const clientOrganizations = executeRows(
        await tx.execute(sql`
          SELECT DISTINCT auth_organization_id AS id
            FROM customer
           WHERE lab_organization_id = ${organizationId}
             AND auth_organization_id IS NOT NULL`),
        z.object({ id: z.string() }),
      ).map((row) => row.id);

      const counts: Record<string, number> = {};
      for (const table of organizationErasureOrder()) {
        const scope = organizationScopeSql(table, organizationId);
        if (!scope || !IDENTIFIER.test(table)) continue;
        const [deleted] = executeRows(
          // oxlint-disable-next-line eslint/no-await-in-loop
          await tx.execute(
            sql`WITH removed AS (DELETE FROM ${sql.identifier(table)} WHERE ${scope} RETURNING 1) SELECT count(*)::int AS n FROM removed`,
          ),
          z.object({ n: z.coerce.number() }),
        );
        if (deleted && deleted.n > 0) counts[table] = deleted.n;
      }

      await tx.execute(
        sql`DELETE FROM organization WHERE id = ${organizationId} AND deleted_at IS NOT NULL AND NOT legal_hold`,
      );
      for (const clientId of clientOrganizations) {
        // oxlint-disable-next-line eslint/no-await-in-loop
        await tx.execute(sql`
          DELETE FROM organization o
           WHERE o.id = ${clientId}
             AND o.type = 'CLIENT'
             AND NOT EXISTS (
               SELECT 1 FROM customer c WHERE c.auth_organization_id = o.id)`);
      }
      return counts;
    });

    await writePlatformEvent("records.purge.completed", organizationId, {
      ...describeDecision(decision),
      deletedRows,
    });
    return { organizationId, status: "purged", deletedRows };
  } catch (error) {
    if (error instanceof PurgeSkipped) {
      await writePlatformEvent("records.purge.skipped", organizationId, {
        reason: error.reason,
      });
      return { organizationId, status: "skipped", reason: error.reason };
    }
    const message = errorMessage(error);
    await writePlatformEvent("records.purge.failed", organizationId, {
      message,
    });
    return { organizationId, status: "failed", message };
  }
}

export async function runRecordsPurge(
  options: { config?: PurgeConfig; now?: Date } = {},
): Promise<PurgeRunResult> {
  const config = options.config ?? readPurgeConfig();
  const now = options.now ?? new Date();
  if (!config.enabled) {
    return {
      enabled: false,
      mode: config.mode,
      evaluated: 0,
      eligible: [],
      outcomes: [],
    };
  }

  const decisions = await evaluatePurgeCandidates(now);
  const eligible = decisions.filter((entry) => entry.verdict === "eligible");
  const outcomes: PurgeOutcome[] = [];

  for (const decision of eligible) {
    if (config.mode === "dry-run") {
      console.log(
        "[records-purge] dry run: would purge",
        JSON.stringify({
          organizationId: decision.organizationId,
          ...describeDecision(decision),
        }),
      );
      outcomes.push({
        organizationId: decision.organizationId,
        status: "would_purge",
      });
      continue;
    }
    // oxlint-disable-next-line eslint/no-await-in-loop
    outcomes.push(await executePurge(decision, now));
  }

  return {
    enabled: true,
    mode: config.mode,
    evaluated: decisions.length,
    eligible: eligible.map((entry) => entry.organizationId),
    outcomes,
  };
}
