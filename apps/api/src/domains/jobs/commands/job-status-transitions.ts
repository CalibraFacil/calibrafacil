import type { OrgExecutor } from "@calibra-facil/db/for-org";
import { calibrationJob, type JobStatus } from "@calibra-facil/db/schema";
import { canTransition } from "@calibra-facil/schemas/job-transitions";
import { eq } from "drizzle-orm";
import { conflict } from "../../../lib/domain-errors";

export function isCancelableJobStatus(status: JobStatus): boolean {
  return canTransition(status, "cancel");
}

export async function jobStatusConflict(
  jobId: number,
  executor: Pick<OrgExecutor, "select">,
) {
  const [current] = await executor
    .select({ status: calibrationJob.status })
    .from(calibrationJob)
    .where(eq(calibrationJob.id, jobId))
    .limit(1);
  const currentStatus = current?.status ?? null;

  return conflict(
    "job_status_conflict",
    "O status do job mudou durante a operacao. Recarregue e tente novamente.",
    { details: { currentStatus }, legacyBody: { currentStatus } },
  );
}
