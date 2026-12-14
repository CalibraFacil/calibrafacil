import type { OrgExecutor } from "@calibra-facil/db/for-org";
import {
  calibrationJob,
  calibrationVisit,
  visitRescheduleRequest,
  type VisitStatus,
} from "@calibra-facil/db/schema";
import {
  VISIT_MACHINE,
  VISIT_RESCHEDULE_REQUEST_MACHINE,
  isVisitTerminal,
} from "@calibra-facil/schemas/machines";
import { and, eq, inArray } from "drizzle-orm";

const SETTLED_JOB_STATES = new Set(["APPROVED", "SUPERSEDED", "CANCELED"]);

export async function syncVisitStatusFromJobs(
  visitId: number | null | undefined,
  executor: Pick<OrgExecutor, "select" | "update">,
): Promise<void> {
  if (!visitId) return;

  const [visit] = await executor
    .select({ status: calibrationVisit.status })
    .from(calibrationVisit)
    .where(eq(calibrationVisit.id, visitId))
    .limit(1);

  if (!visit) return;
  if (isVisitTerminal(visit.status)) return;

  const jobs = await executor
    .select({ status: calibrationJob.status })
    .from(calibrationJob)
    .where(eq(calibrationJob.visitId, visitId));

  if (jobs.length === 0) return;

  const allSettled = jobs.every((job) => SETTLED_JOB_STATES.has(job.status));
  const anyApproved = jobs.some(
    (job) => job.status === "APPROVED" || job.status === "SUPERSEDED",
  );
  const anyStarted = jobs.some((job) => job.status !== "DRAFT");

  const command =
    allSettled && anyApproved ? "settle" : anyStarted ? "start" : null;
  if (!command || !VISIT_MACHINE.canTransition(visit.status, command)) return;
  const nextStatus: VisitStatus = VISIT_MACHINE.requireTargetOf(
    visit.status,
    command,
  );

  const moved = await executor
    .update(calibrationVisit)
    .set({ status: nextStatus })
    .where(
      and(
        eq(calibrationVisit.id, visitId),
        eq(calibrationVisit.status, visit.status),
      ),
    )
    .returning({ id: calibrationVisit.id });
  if (moved.length > 0 && command === "settle") {
    await executor
      .update(visitRescheduleRequest)
      .set({ status: "SUPERSEDED", resolvedAt: new Date() })
      .where(
        and(
          eq(visitRescheduleRequest.visitId, visitId),
          inArray(
            visitRescheduleRequest.status,
            VISIT_RESCHEDULE_REQUEST_MACHINE.allowedFrom("supersede"),
          ),
        ),
      );
  }
}
