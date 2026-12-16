import { and, desc, eq, sql } from "drizzle-orm";
import {
  AUDIT_CHAIN_BREAK_KINDS,
  type AuditChainBreakKind,
} from "@calibra-facil/schemas/notification-payloads";
import { systemDb } from "@calibra-facil/db";
import { platformEventLog } from "@calibra-facil/db/schema";
import { notify } from "@calibra-facil/notifications";

import { writeOrganizationAuditEvent } from "../../lib/audit";
import { executeRows } from "../../lib/db";
import { orgDb } from "../../lib/org-db";
import { isRecord } from "@calibra-facil/shared/record";
import { z } from "zod";
import { reportServerError } from "../../lib/observability";

const CHAINED_AUDIT_TABLES = ["job_audit_log"] as const;
type ChainedAuditTable = (typeof CHAINED_AUDIT_TABLES)[number];

export const CHAIN_CHECKPOINT_ACTION = "audit.chain.verified";
export const CHAIN_BROKEN_PLATFORM_ACTION = "audit.chain.broken";
export const CHAIN_BROKEN_ORGANIZATION_ACTION = "audit.chain_broken";
const CHAIN_ENTITY_TYPE = "audit_chain";

type AuditChainBreak = {
  table: ChainedAuditTable;
  organizationId: string;
  kind: AuditChainBreakKind;
  chainSeq: number | null;
  rowId: number | null;
  expectedHash: string | null;
  actualHash: string | null;
};

export type AuditChainReport = {
  chains: number;
  links: number;
  intact: number;
  broken: AuditChainBreak[];
  announced: AuditChainBreak[];
  checkpoints: number;
  failures: Array<{ organizationId: string; error: unknown }>;
};

export class AuditChainBrokenError extends Error {
  constructor(readonly report: AuditChainReport) {
    super(
      `audit chain: ${report.broken.length} broken chain(s): ${report.broken
        .map(
          (found) =>
            `${found.table}/${found.organizationId} ${found.kind}${found.chainSeq === null ? "" : ` at ${found.chainSeq}`}`,
        )
        .join("; ")}`,
    );
    this.name = "AuditChainBrokenError";
  }
}

function isBreakKind(value: unknown): value is AuditChainBreakKind {
  return AUDIT_CHAIN_BREAK_KINDS.some((kind) => kind === value);
}

function numberOrNull(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function stringOrNull(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

type Executor = Pick<typeof systemDb, "execute">;

type Anchor = { headSeq: number; headHash: string };

async function firstBreakOf(
  executor: Executor,
  table: ChainedAuditTable,
  organizationId: string,
  after: Anchor | null,
): Promise<AuditChainBreak | null> {
  const afterSeq = after?.headSeq ?? 0;
  const afterHash = after?.headHash ?? null;
  const rows = executeRows(
    await executor.execute(sql`
      select out_row_id::text as row_id,
             out_chain_seq::text as chain_seq,
             out_kind as kind,
             encode(out_expected, 'hex') as expected,
             encode(out_actual, 'hex') as actual
        from calibra_audit_chain_verify(${table}, ${organizationId}, ${afterSeq}::bigint, decode(${afterHash}::text, 'hex'))`),
    z.object({
      row_id: z.string().nullable(),
      chain_seq: z.string().nullable(),
      kind: z.string().nullable(),
      expected: z.string().nullable(),
      actual: z.string().nullable(),
    }),
  );
  const [row] = rows;
  if (!row || !isBreakKind(row.kind)) return null;
  return {
    table,
    organizationId,
    kind: row.kind,
    chainSeq: numberOrNull(row.chain_seq),
    rowId: numberOrNull(row.row_id),
    expectedHash: stringOrNull(row.expected),
    actualHash: stringOrNull(row.actual),
  };
}

type Head = { chainSeq: number; rowHash: string; links: number };

async function headOf(
  executor: Executor,
  table: ChainedAuditTable,
  organizationId: string,
): Promise<Head | null> {
  const rows = executeRows(
    await executor.execute(sql`
      select out_chain_seq::text as chain_seq,
             encode(out_row_hash, 'hex') as row_hash,
             out_links::text as links
        from calibra_audit_chain_head(${table}, ${organizationId})`),
    z.object({
      chain_seq: z.string().nullable(),
      row_hash: z.string().nullable(),
      links: z.string().nullable(),
    }),
  );
  const [row] = rows;
  if (!row) return null;
  const chainSeq = numberOrNull(row.chain_seq);
  const rowHash = stringOrNull(row.row_hash);
  const links = numberOrNull(row.links);
  if (chainSeq === null || rowHash === null || links === null) return null;
  return { chainSeq, rowHash, links };
}

async function linkHashOf(
  executor: Executor,
  table: ChainedAuditTable,
  organizationId: string,
  chainSeq: number,
): Promise<string | null> {
  const rows = executeRows(
    await executor.execute(sql`
      select encode(calibra_audit_chain_link_hash(${table}, ${organizationId}, ${chainSeq}), 'hex') as row_hash`),
    z.object({ row_hash: z.string().nullable() }),
  );
  return rows[0]?.row_hash ?? null;
}

function entityIdOf(table: ChainedAuditTable, organizationId: string): string {
  return `${table}:${organizationId}`;
}

async function lastCheckpoint(
  table: ChainedAuditTable,
  organizationId: string,
): Promise<Anchor | null> {
  const [event] = await systemDb
    .select({ details: platformEventLog.details })
    .from(platformEventLog)
    .where(
      and(
        eq(platformEventLog.action, CHAIN_CHECKPOINT_ACTION),
        eq(platformEventLog.entityType, CHAIN_ENTITY_TYPE),
        eq(platformEventLog.entityId, entityIdOf(table, organizationId)),
      ),
    )
    .orderBy(desc(platformEventLog.id))
    .limit(1);
  const details = event?.details;
  if (!isRecord(details)) return null;
  const headSeq = numberOrNull(details.headSeq);
  const headHash = stringOrNull(details.headHash);
  return headSeq === null || headHash === null ? null : { headSeq, headHash };
}

function fingerprintOf(found: AuditChainBreak): string {
  return [
    found.table,
    found.organizationId,
    found.kind,
    found.chainSeq ?? "-",
    found.actualHash ?? "-",
  ].join("|");
}

async function alreadyAnnounced(found: AuditChainBreak): Promise<boolean> {
  const [event] = await systemDb
    .select({ id: platformEventLog.id })
    .from(platformEventLog)
    .where(
      and(
        eq(platformEventLog.action, CHAIN_BROKEN_PLATFORM_ACTION),
        eq(platformEventLog.entityType, CHAIN_ENTITY_TYPE),
        eq(
          platformEventLog.entityId,
          entityIdOf(found.table, found.organizationId),
        ),
        sql`${platformEventLog.details} ->> 'fingerprint' = ${fingerprintOf(found)}`,
      ),
    )
    .limit(1);
  return event !== undefined;
}

async function announce(found: AuditChainBreak): Promise<void> {
  const details = {
    table: found.table,
    kind: found.kind,
    chainSeq: found.chainSeq,
    rowId: found.rowId,
    expectedHash: found.expectedHash,
    actualHash: found.actualHash,
  };
  await orgDb(found.organizationId).transaction((tx) =>
    writeOrganizationAuditEvent(
      {
        organizationId: found.organizationId,
        action: CHAIN_BROKEN_ORGANIZATION_ACTION,
        entityType: CHAIN_ENTITY_TYPE,
        entityId: found.rowId === null ? null : String(found.rowId),
        details,
      },
      tx,
    ),
  );
  await notify("AUDIT_CHAIN_BROKEN", {
    organizationId: found.organizationId,
    context: {
      table: found.table,
      kind: found.kind,
      chainSeq: found.chainSeq,
      rowId: found.rowId,
    },
  });
  await systemDb.insert(platformEventLog).values({
    actorUserId: null,
    targetUserId: null,
    action: CHAIN_BROKEN_PLATFORM_ACTION,
    entityType: CHAIN_ENTITY_TYPE,
    entityId: entityIdOf(found.table, found.organizationId),
    details: { ...details, fingerprint: fingerprintOf(found) },
  });
}

async function organizationsToVerify(
  table: ChainedAuditTable,
  organizationId: string | undefined,
): Promise<string[]> {
  if (organizationId !== undefined) return [organizationId];
  const rows = executeRows(
    await systemDb.execute(sql`
      select o.id as id
        from organization o
       where exists (
         select 1 from ${sql.identifier(table)} t where t.organization_id = o.id)
          -- a laboratory whose rows ALL vanished still has its checkpoint to answer for
          or exists (
         select 1 from platform_event_log p
          where p.action = ${CHAIN_CHECKPOINT_ACTION}
            and p.entity_type = ${CHAIN_ENTITY_TYPE}
            and p.entity_id = ${table} || ':' || o.id)
       order by o.id`),
    z.object({ id: z.string() }),
  );
  return rows.map((row) => row.id);
}

export type VerifyAuditChainsOptions = {
  organizationId?: string;
  record: boolean;
  scope: "since-checkpoint" | "full";
};

async function checkpointBreak(
  table: ChainedAuditTable,
  organizationId: string,
  checkpoint: Anchor,
  head: Head | null,
): Promise<AuditChainBreak | null> {
  if (head === null || head.chainSeq < checkpoint.headSeq) {
    return {
      table,
      organizationId,
      kind: "checkpoint_missing",
      chainSeq: checkpoint.headSeq,
      rowId: null,
      expectedHash: checkpoint.headHash,
      actualHash: null,
    };
  }
  const now = await linkHashOf(
    systemDb,
    table,
    organizationId,
    checkpoint.headSeq,
  );
  if (now === checkpoint.headHash) return null;
  return {
    table,
    organizationId,
    kind: "checkpoint_mismatch",
    chainSeq: checkpoint.headSeq,
    rowId: null,
    expectedHash: checkpoint.headHash,
    actualHash: now,
  };
}

export async function verifyAuditChains(
  options: VerifyAuditChainsOptions,
): Promise<AuditChainReport> {
  const report: AuditChainReport = {
    chains: 0,
    links: 0,
    intact: 0,
    broken: [],
    announced: [],
    checkpoints: 0,
    failures: [],
  };

  for (const table of CHAINED_AUDIT_TABLES) {
    const organizations = await organizationsToVerify(
      table,
      options.organizationId,
    );
    for (const organizationId of organizations) {
      report.chains += 1;
      const head = await headOf(systemDb, table, organizationId);
      report.links += head?.links ?? 0;
      const checkpoint = await lastCheckpoint(table, organizationId);
      let found =
        checkpoint === null
          ? null
          : await checkpointBreak(table, organizationId, checkpoint, head);
      if (found === null) {
        found = await firstBreakOf(
          systemDb,
          table,
          organizationId,
          options.scope === "full" ? null : checkpoint,
        );
        if (found === null) {
          report.intact += 1;
          if (
            options.record &&
            head !== null &&
            head.chainSeq !== checkpoint?.headSeq
          ) {
            await systemDb.insert(platformEventLog).values({
              actorUserId: null,
              targetUserId: null,
              action: CHAIN_CHECKPOINT_ACTION,
              entityType: CHAIN_ENTITY_TYPE,
              entityId: entityIdOf(table, organizationId),
              details: {
                table,
                organizationId,
                headSeq: head.chainSeq,
                headHash: head.rowHash,
                links: head.links,
              },
            });
            report.checkpoints += 1;
          }
          continue;
        }
      }

      report.broken.push(found);
      if (!options.record) continue;
      try {
        if (await alreadyAnnounced(found)) continue;
        await announce(found);
        report.announced.push(found);
      } catch (error) {
        report.failures.push({ organizationId, error });
        reportServerError(error, {
          surface: "audit-chain",
          tags: { step: "announce-break", table, organizationId },
        });
      }
    }
  }

  console.log(
    `[audit-chain] scope=${options.scope} chains=${report.chains} links=${report.links} intact=${report.intact} broken=${report.broken.length} announced=${report.announced.length}`,
  );
  return report;
}

export async function runAuditChainVerification(): Promise<AuditChainReport> {
  const report = await verifyAuditChains({
    record: true,
    scope: "since-checkpoint",
  });
  if (report.broken.length > 0) throw new AuditChainBrokenError(report);
  return report;
}
