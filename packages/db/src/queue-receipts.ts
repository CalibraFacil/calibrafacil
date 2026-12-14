import { readJobsConfig } from "@calibra-facil/config";
import { sql } from "drizzle-orm";
import { db } from "./db.js";
import { toRecord } from "@calibra-facil/shared/record";

export type QueueReceiptsMode = "off" | "shadow" | "enforce";

export function readQueueReceiptsMode(): QueueReceiptsMode {
  return readJobsConfig().queueReceiptsMode;
}

function readLeaseMs(): number {
  return readJobsConfig().queueReceiptLeaseMs;
}

export function appQueueJobReceiptKey(queueJobId: number): string {
  return `app-queue-${queueJobId}`;
}

export type QueueReceiptClaim =
  | { outcome: "claimed"; attempts: number }
  | { outcome: "duplicate-completed" }
  | { outcome: "duplicate-running" };

function getExecuteRows(result: unknown): unknown[] {
  if (Array.isArray(result)) return result;
  const rows = toRecord(result).rows;
  return Array.isArray(rows) ? rows : [];
}

export async function claimQueueReceipt(params: {
  jobType: string;
  idempotencyKey: string;
  leaseMs?: number;
}): Promise<QueueReceiptClaim> {
  const leaseMs = params.leaseMs ?? readLeaseMs();
  const lockedUntil = new Date(Date.now() + leaseMs);

  const result = await db.execute(sql`
    insert into queue_job_receipt (job_type, idempotency_key, status, locked_until)
    values (${params.jobType}, ${params.idempotencyKey}, 'RUNNING', ${lockedUntil.toISOString()}::timestamptz)
    on conflict (job_type, idempotency_key) do update
      set locked_until = excluded.locked_until,
          attempts = queue_job_receipt.attempts + 1,
          updated_at = now()
      where queue_job_receipt.status <> 'COMPLETED'
        and queue_job_receipt.locked_until < now()
    returning attempts
  `);

  const [row] = getExecuteRows(result);
  if (row) {
    const attempts = toRecord(row).attempts;
    return {
      outcome: "claimed",
      attempts: typeof attempts === "number" ? attempts : 1,
    };
  }

  const existing = await db.execute(sql`
    select status
    from queue_job_receipt
    where job_type = ${params.jobType}
      and idempotency_key = ${params.idempotencyKey}
  `);
  const status = toRecord(getExecuteRows(existing)[0]).status;
  return status === "COMPLETED"
    ? { outcome: "duplicate-completed" }
    : { outcome: "duplicate-running" };
}

export async function completeQueueReceipt(params: {
  jobType: string;
  idempotencyKey: string;
}): Promise<void> {
  await db.execute(sql`
    update queue_job_receipt
    set status = 'COMPLETED',
        completed_at = now(),
        updated_at = now()
    where job_type = ${params.jobType}
      and idempotency_key = ${params.idempotencyKey}
  `);
}

export async function releaseQueueReceipt(params: {
  jobType: string;
  idempotencyKey: string;
}): Promise<void> {
  await db.execute(sql`
    update queue_job_receipt
    set locked_until = now(),
        updated_at = now()
    where job_type = ${params.jobType}
      and idempotency_key = ${params.idempotencyKey}
      and status <> 'COMPLETED'
  `);
}

export async function pruneQueueReceipts(
  olderThanMs = 30 * 24 * 60 * 60_000,
): Promise<number> {
  const cutoff = new Date(Date.now() - olderThanMs);
  const result = await db.execute(sql`
    delete from queue_job_receipt
    where coalesce(completed_at, locked_until) < ${cutoff.toISOString()}::timestamptz
    returning id
  `);
  return getExecuteRows(result).length;
}
