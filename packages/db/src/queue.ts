import { and, eq, sql } from "drizzle-orm";
import { db } from "./db.js";
import { appQueueJob, type AppQueueJobStatus } from "./schema.js";
import {
  backgroundJobType,
  isQueueJobType,
  LONG_QUEUE_JOB_TYPES,
  parseQueueMessage,
  queueJobMaxAttempts,
  queueJobRetryDelayMs,
  type QueueJobType,
  type QueueMessage,
} from "@calibra-facil/schemas";
import { toRecord } from "@calibra-facil/shared/record";
import { log } from "./log";
import { errorMessage } from "@calibra-facil/shared/telemetry";

export type { QueueMessage };

export type ClaimedQueueJob = {
  id: number;
  type: QueueJobType;
  payload: QueueMessage;
  attempts: number;
  maxAttempts: number;
};

function getExecuteRows(result: unknown): unknown[] {
  if (Array.isArray(result)) return result;
  const rows = toRecord(result).rows;
  return Array.isArray(rows) ? rows : [];
}

function getInsertedQueueJobId(result: unknown): number | null {
  const [row] = getExecuteRows(result);
  const id = toRecord(row).id;
  return typeof id === "number" && Number.isFinite(id) ? id : null;
}

export function isQueueMessage(value: unknown): value is QueueMessage {
  return parseQueueMessage(value).ok;
}

type ClaimedRow =
  | { ok: true; job: ClaimedQueueJob }
  | { ok: false; id: number | null; reason: string };

function toClaimedRow(value: unknown): ClaimedRow {
  const row = toRecord(value);
  if (
    typeof row.id !== "number" ||
    typeof row.attempts !== "number" ||
    typeof row.maxAttempts !== "number"
  ) {
    return { ok: false, id: null, reason: "Malformed queue row" };
  }

  const parsed = parseQueueMessage(row.payload);
  if (!parsed.ok) {
    return { ok: false, id: row.id, reason: parsed.reason };
  }

  return {
    ok: true,
    job: {
      id: row.id,
      type: backgroundJobType(parsed.message),
      payload: parsed.message,
      attempts: row.attempts,
      maxAttempts: row.maxAttempts,
    },
  };
}

export type QueueExecutor = Pick<typeof db, "execute">;

export async function enqueueQueueJob(
  message: QueueMessage,
  options: {
    maxAttempts?: number;
    availableAt?: Date;
    executor?: QueueExecutor;
  } = {},
) {
  const availableAt = options.availableAt ?? new Date();
  const parsed = parseQueueMessage(message);
  if (!parsed.ok) {
    throw new Error(`Refusing to enqueue invalid queue job: ${parsed.reason}`);
  }
  const validMessage = parsed.message;

  const result = await (options.executor ?? db).execute(sql`
    insert into app_queue_job (type, payload, max_attempts, available_at)
    values (
      ${backgroundJobType(validMessage)},
      ${JSON.stringify(validMessage)}::jsonb,
      ${options.maxAttempts ?? queueJobMaxAttempts(backgroundJobType(validMessage))},
      ${availableAt.toISOString()}::timestamptz
    )
    returning id
  `);
  const jobId = getInsertedQueueJobId(result);

  if (jobId === null) {
    throw new Error("Failed to enqueue queue job");
  }

  return jobId;
}

export type QueueLane = "long" | "short";

function inLane(lane: QueueLane | undefined) {
  if (lane === undefined) return sql``;
  const types = sql.join(
    LONG_QUEUE_JOB_TYPES.map((type) => sql`${type}`),
    sql`, `,
  );
  return lane === "long"
    ? sql`and type in (${types})`
    : sql`and type not in (${types})`;
}

async function claimQueueRows(
  workerId: string,
  batchSize: number,
  lane: QueueLane | undefined,
) {
  const result = await db.execute(sql`
    with claimed as (
      select id
      from app_queue_job
      where status = 'PENDING'
        and available_at <= now()
        ${inLane(lane)}
      order by created_at asc
      for update skip locked
      limit ${batchSize}
    )
    update app_queue_job q
    set status = 'PROCESSING',
        locked_by = ${workerId},
        locked_at = now(),
        attempts = q.attempts + 1,
        updated_at = now()
    from claimed
    where q.id = claimed.id
    returning
      q.id,
      q.type,
      q.payload,
      q.attempts,
      q.max_attempts as "maxAttempts"
  `);

  return getExecuteRows(result);
}

export async function claimQueueJobs(
  workerId: string,
  batchSize = 10,
  lane?: QueueLane,
): Promise<ClaimedQueueJob[]> {
  const jobs: ClaimedQueueJob[] = [];
  let wanted = batchSize;

  while (wanted > 0) {
    // oxlint-disable-next-line eslint/no-await-in-loop
    const rows = await claimQueueRows(workerId, wanted, lane);
    if (rows.length === 0) break;

    let deadLettered = 0;
    for (const raw of rows) {
      const row = toClaimedRow(raw);
      if (row.ok) {
        jobs.push(row.job);
        continue;
      }
      deadLettered += 1;
      if (row.id === null) {
        log.error(`[Queue] skipped a claimed row: ${errorMessage(row.reason)}`);
        continue;
      }
      log.error(
        `[Queue] dead-lettering queue job ${row.id}: ${errorMessage(row.reason)}`,
      );
      // oxlint-disable-next-line eslint/no-await-in-loop
      await deadLetterQueueJob(row.id, workerId, errorMessage(row.reason));
    }
    wanted = deadLettered;
  }

  return jobs;
}

function ownedProcessingRow(id: number, workerId: string) {
  return and(
    eq(appQueueJob.id, id),
    eq(appQueueJob.status, "PROCESSING"),
    eq(appQueueJob.lockedBy, workerId),
  );
}

function logFencedOut(
  action: "complete" | "fail",
  id: number,
  workerId: string,
) {
  log.warn(
    `[Queue] fenced out: worker ${workerId} no longer holds the lease on queue job ${id}; ${action} ignored`,
  );
}

export async function completeQueueJob(
  id: number,
  workerId: string,
): Promise<boolean> {
  const updated = await db
    .update(appQueueJob)
    .set({
      status: "COMPLETED",
      lockedBy: null,
      lockedAt: null,
      lastError: null,
      updatedAt: new Date(),
    })
    .where(ownedProcessingRow(id, workerId))
    .returning();

  if (updated.length === 0) {
    logFencedOut("complete", id, workerId);
    return false;
  }
  return true;
}

export async function failQueueJob(
  id: number,
  workerId: string,
  error: unknown,
): Promise<boolean> {
  const [job] = await db
    .select({
      attempts: appQueueJob.attempts,
      maxAttempts: appQueueJob.maxAttempts,
      type: appQueueJob.type,
    })
    .from(appQueueJob)
    .where(ownedProcessingRow(id, workerId))
    .limit(1);

  if (!job) {
    logFencedOut("fail", id, workerId);
    return false;
  }

  const exhausted = job.attempts >= job.maxAttempts;
  const lastError = errorMessage(error);
  const status: AppQueueJobStatus = exhausted ? "FAILED" : "PENDING";
  const availableAt = exhausted
    ? new Date()
    : new Date(Date.now() + queueJobRetryDelayMs(job.type, job.attempts));

  const updated = await db
    .update(appQueueJob)
    .set({
      status,
      availableAt,
      lockedBy: null,
      lockedAt: null,
      lastError,
      updatedAt: new Date(),
    })
    .where(
      and(
        ownedProcessingRow(id, workerId),
        eq(appQueueJob.attempts, job.attempts),
      ),
    )
    .returning();

  if (updated.length === 0) {
    logFencedOut("fail", id, workerId);
    return false;
  }
  return true;
}

async function deadLetterQueueJob(
  id: number,
  workerId: string,
  reason: string,
): Promise<boolean> {
  const updated = await db
    .update(appQueueJob)
    .set({
      status: "FAILED",
      availableAt: new Date(),
      lockedBy: null,
      lockedAt: null,
      lastError: reason,
      updatedAt: new Date(),
    })
    .where(ownedProcessingRow(id, workerId))
    .returning();

  if (updated.length === 0) {
    logFencedOut("fail", id, workerId);
    return false;
  }
  return true;
}

export async function forceCompleteQueueJob(id: number): Promise<void> {
  await db
    .update(appQueueJob)
    .set({
      status: "COMPLETED",
      lockedBy: null,
      lockedAt: null,
      lastError: null,
      updatedAt: new Date(),
    })
    .where(eq(appQueueJob.id, id));
}

export type DeadLetteredQueueJob = {
  id: number;
  type: QueueJobType;
  payload: Record<string, unknown>;
};

export type ReleaseStaleQueueJobsResult = {
  released: number;
  deadLettered: DeadLetteredQueueJob[];
};

export async function releaseStaleQueueJobs(
  staleAfterMs = 10 * 60_000,
): Promise<ReleaseStaleQueueJobsResult> {
  const staleBefore = new Date(Date.now() - staleAfterMs);

  const result = await db.execute(sql`
    update app_queue_job
    set status = case when attempts >= max_attempts then 'FAILED' else 'PENDING' end,
        available_at = case when attempts >= max_attempts then now() else available_at end,
        last_error = case
          when attempts >= max_attempts then
            'Lease expired on the final attempt (' || attempts || '/' || max_attempts ||
            '): the worker stopped before finishing the job; dead-lettered.'
          else last_error
        end,
        locked_by = null,
        locked_at = null,
        updated_at = now()
    where status = 'PROCESSING'
      and locked_at < ${staleBefore.toISOString()}::timestamptz
    returning id, type, payload, status
  `);

  let released = 0;
  const deadLettered: DeadLetteredQueueJob[] = [];
  for (const raw of getExecuteRows(result)) {
    const row = toRecord(raw);
    if (row.status !== "FAILED") {
      released += 1;
      continue;
    }
    if (typeof row.id === "number" && isQueueJobType(row.type)) {
      deadLettered.push({
        id: row.id,
        type: row.type,
        payload: toRecord(row.payload),
      });
    }
  }

  return { released, deadLettered };
}

export type QueueDepth = {
  pending: number;
  processing: number;
  failed: number;
};

export async function countQueueJobsByStatus(): Promise<QueueDepth> {
  const result = await db.execute(sql`
    select status, count(*)::int as count
    from app_queue_job
    where status in ('PENDING', 'PROCESSING', 'FAILED')
    group by status
  `);

  const depth: QueueDepth = { pending: 0, processing: 0, failed: 0 };
  for (const row of getExecuteRows(result)) {
    const record = toRecord(row);
    const count =
      typeof record.count === "number" && Number.isFinite(record.count)
        ? record.count
        : 0;
    if (record.status === "PENDING") depth.pending = count;
    else if (record.status === "PROCESSING") depth.processing = count;
    else if (record.status === "FAILED") depth.failed = count;
  }

  return depth;
}

export async function countRecoverableQueueJobs(): Promise<number> {
  const result = await db.execute(sql`
    select count(*)::int as count
    from app_queue_job
    where status = 'PENDING'
      and available_at <= now()
  `);

  const [row] = getExecuteRows(result);
  const count = toRecord(row).count;
  return typeof count === "number" && Number.isFinite(count) ? count : 0;
}
