import { vi } from "vitest";
import { eq, sql } from "drizzle-orm";
import { db, getDb } from "@calibra-facil/db";
import { outsideTransactionScope } from "@calibra-facil/db/testing";
import { outsideApplication, appRoleDatabaseInstance } from "./app-role-mode";
import { calibrationJob, jobAuditLog } from "@calibra-facil/db/schema";
import { setJobStatus } from "./job-fixtures";

type JobChange = Partial<{
  status: typeof calibrationJob.$inferSelect.status;
  organizationId: string;
  data: Record<string, unknown>;
  updatedAt: Date;
}>;

async function applyChange(
  jobId: number,
  change: JobChange,
  executor: Parameters<typeof setJobStatus>[3] = db,
): Promise<void> {
  const { status, ...columns } = change;
  if (status !== undefined) {
    await setJobStatus(jobId, status, columns, executor);
    return;
  }
  await executor
    .update(calibrationJob)
    .set(columns)
    .where(eq(calibrationJob.id, jobId));
}

const JOB_LOCKING_STATEMENT =
  /^\s*(update\s+"calibration_job"\s|select\b[\s\S]*\bfrom\s+"calibration_job"\b[\s\S]*\bfor\s+update\b)/i;

type PreparedQuery = {
  execute: (...args: unknown[]) => Promise<unknown>;
};

type QuerySession = {
  prepareQuery: (query: { sql: string }, ...rest: unknown[]) => PreparedQuery;
};

type Transactional = {
  transaction: (
    callback: (tx: Transactional) => Promise<unknown>,
    config?: unknown,
  ) => Promise<unknown>;
};

function isQuerySession(value: unknown): value is QuerySession {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof Reflect.get(value, "prepareQuery") === "function"
  );
}

function sessionOf(tx: object): QuerySession {
  const session: unknown = Reflect.get(tx, "session");
  if (!isQuerySession(session)) {
    throw new Error("job-cas: the transaction has no query session");
  }
  return session;
}

function armTransaction<T extends Transactional>(
  tx: T,
  before: () => Promise<void>,
): T {
  const session = sessionOf(tx);
  const prepareQuery = session.prepareQuery.bind(session);
  vi.spyOn(session, "prepareQuery").mockImplementation((query, ...rest) => {
    const prepared = prepareQuery(query, ...rest);
    if (!JOB_LOCKING_STATEMENT.test(query.sql)) return prepared;
    const execute = prepared.execute.bind(prepared);
    return Object.assign(prepared, {
      execute: async (...args: unknown[]) => {
        await before();
        return execute(...args);
      },
    });
  });
  const target: Transactional = tx;
  const savepoint = target.transaction.bind(target);
  vi.spyOn(target, "transaction").mockImplementation((callback, config) =>
    savepoint((inner) => callback(armTransaction(inner, before)), config),
  );
  return tx;
}

export function changeJobBeforeNextTransaction(
  jobId: number,
  change: JobChange,
): void {
  let fired = false;
  const otherActorChangesJob = async () => {
    if (fired) return;
    fired = true;
    await outsideApplication(() =>
      outsideTransactionScope(() => applyChange(jobId, change)),
    );
  };
  const instances = [getDb(), appRoleDatabaseInstance()];
  for (const instance of instances) {
    if (!instance) continue;
    const originalTransaction = instance.transaction.bind(instance);
    vi.spyOn(instance, "transaction").mockImplementation((callback, config) =>
      originalTransaction(
        (tx) => callback(armTransaction(tx, otherActorChangesJob)),
        config,
      ),
    );
  }
}

export async function jobRow(jobId: number) {
  const [row] = await db
    .select()
    .from(calibrationJob)
    .where(eq(calibrationJob.id, jobId));
  if (!row) throw new Error(`jobRow: job ${jobId} not found`);
  return row;
}

export function withoutVolatile(row: typeof calibrationJob.$inferSelect) {
  return { ...row, status: undefined, updatedAt: undefined };
}

export async function auditActions(jobId: number): Promise<string[]> {
  const rows = await db
    .select({ action: jobAuditLog.action })
    .from(jobAuditLog)
    .where(eq(jobAuditLog.jobId, jobId));
  return rows.map((row) => row.action);
}

export async function failJobAuditInserts(): Promise<() => Promise<void>> {
  await db.execute(sql`
    CREATE OR REPLACE FUNCTION cas_test_fail_job_audit() RETURNS trigger AS $$
    BEGIN
      -- XX000 (internal_error), not the default P0001 the error handler answers as a 409
      RAISE EXCEPTION 'cas_test: job_audit_log insert forced to fail' USING ERRCODE = 'XX000';
    END;
    $$ LANGUAGE plpgsql
  `);
  await db.execute(sql`
    CREATE TRIGGER cas_test_fail_job_audit
    BEFORE INSERT ON job_audit_log
    FOR EACH ROW EXECUTE FUNCTION cas_test_fail_job_audit()
  `);
  return async () => {
    await db.execute(
      sql`DROP TRIGGER IF EXISTS cas_test_fail_job_audit ON job_audit_log`,
    );
    await db.execute(sql`DROP FUNCTION IF EXISTS cas_test_fail_job_audit()`);
  };
}

export async function raceWithRowLock(params: {
  jobId: number;
  change: JobChange;
  request: () => Response | Promise<Response>;
}): Promise<Response> {
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let locked: () => void = () => {};
  const lockTaken = new Promise<void>((resolve) => {
    locked = resolve;
  });

  const holder = db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT 1 FROM calibration_job WHERE id = ${params.jobId} FOR UPDATE`,
    );
    await applyChange(params.jobId, params.change, tx);
    locked();
    await gate;
  });

  await lockTaken;
  const pending = params.request();

  const deadline = Date.now() + 20_000;
  for (;;) {
    const waiting = await db.execute(sql`
      SELECT 1 FROM pg_stat_activity
      WHERE datname = current_database() AND wait_event_type = 'Lock'
    `);
    if (Array.isArray(waiting) && waiting.length > 0) break;
    if (Date.now() > deadline) {
      release();
      await holder;
      throw new Error("raceWithRowLock: the request never blocked on the row");
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }

  release();
  await holder;
  return pending;
}
