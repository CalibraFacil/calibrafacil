import { sql } from "drizzle-orm";
import { db } from "@calibra-facil/db";
import { errorMessage } from "@calibra-facil/shared/telemetry";
import { log } from "../lib/logger";
import { flushErrorReporter, reportServerError } from "../lib/observability";
import { executeRowCount } from "../lib/db";

const DEFAULT_LEASE_SECONDS = 120;

async function recordOutcome(
  job: string,
  status: "ok" | "error",
  errorMessage: string | null,
): Promise<void> {
  try {
    if (status === "ok") {
      await db.execute(
        sql`UPDATE cron_run
            SET locked_until = NULL,
                last_success_at = now(),
                last_status = 'ok',
                last_error = NULL,
                consecutive_failures = 0
            WHERE job = ${job}`,
      );
    } else {
      await db.execute(
        sql`UPDATE cron_run
            SET locked_until = NULL,
                last_status = 'error',
                last_error = ${errorMessage},
                consecutive_failures = consecutive_failures + 1
            WHERE job = ${job}`,
      );
    }
  } catch (error) {
    reportServerError(error, {
      surface: "cron",
      tags: { job, step: "record-heartbeat" },
    });
  }
}

export interface RunCronOptions {
  leaseSeconds?: number;
  failed?: (result: unknown) => boolean;
}

export async function runCron(
  job: string,
  options: RunCronOptions,
  task: () => Promise<unknown>,
): Promise<Response> {
  const leaseSeconds = options.leaseSeconds ?? DEFAULT_LEASE_SECONDS;
  let leased = false;

  try {
    await db.execute(
      sql`INSERT INTO cron_run (job) VALUES (${job})
          ON CONFLICT (job) DO NOTHING`,
    );
    const acquired = await db.execute(
      sql`UPDATE cron_run
          SET locked_until = now() + (${leaseSeconds}::int * interval '1 second'),
              last_run_at = now()
          WHERE job = ${job}
            AND (locked_until IS NULL OR locked_until < now())
          RETURNING job`,
    );
    if (executeRowCount(acquired) === 0) {
      log("warn", "cron_skipped_lease_held", { job });
      return Response.json(
        { skipped: true, reason: "another run holds the lease" },
        { status: 200 },
      );
    }
    leased = true;
  } catch (error) {
    reportServerError(error, {
      surface: "cron",
      tags: { job, step: "lease-unavailable" },
    });
  }

  try {
    const value = await task();
    const isFailure = options.failed?.(value) ?? false;
    if (leased) {
      await recordOutcome(job, isFailure ? "error" : "ok", null);
    }
    return Response.json(value ?? { ok: true }, {
      status: isFailure ? 500 : 200,
    });
  } catch (error) {
    const message = errorMessage(error);
    reportServerError(error, { surface: "cron", tags: { job } });
    await flushErrorReporter();
    if (leased) {
      await recordOutcome(job, "error", message);
    }
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
}
