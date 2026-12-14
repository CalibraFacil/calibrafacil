import type { OrgDb } from "@calibra-facil/db/for-org";
import { appendJobEvent } from "@calibra-facil/db/job-events";
import { calibrationJob, type JobStatus } from "@calibra-facil/db/schema";
import { targetOf } from "@calibra-facil/schemas/job-transitions";
import { and, eq } from "drizzle-orm";
import { invalid, type DomainError } from "../../../lib/domain-errors";
import { orgDb } from "../../../lib/org-db";
import {
  jobActorAuditFields,
  loadScopedJob,
  type JobLifecycleActor,
  type JobRow,
  type UnitScope,
} from "./job-actor";
import {
  findAssignableTechnician,
  technicianCompetenceMissing,
  technicianCompetentForJobService,
  technicianNotFound,
} from "./technician-assignment";

export type AssignJobCommand = {
  actor: JobLifecycleActor;
  jobId: number;
  organizationId: string;
  unitScope: UnitScope | null;
  technicianId: string;
};

export type AssignJobResult =
  | {
      status: "ok";
      job: JobRow;
      previousStatus: JobStatus;
      technicianName: string;
    }
  | { status: "not_found" }
  | {
      status: "illegal_transition";
      currentStatus: JobStatus;
      error: DomainError;
    }
  | { status: "technician_not_found"; error: DomainError }
  | { status: "competence_missing"; error: DomainError }
  | { status: "concurrent_update" };

export function assignJob(command: AssignJobCommand): Promise<AssignJobResult> {
  return orgDb(command.organizationId).transaction((o) =>
    assignJobIn(o, command),
  );
}

export async function assignJobIn(
  o: OrgDb,
  command: AssignJobCommand,
): Promise<AssignJobResult> {
  const { actor, organizationId } = command;

  const existing = await loadScopedJob(
    {
      jobId: command.jobId,
      organizationId,
      unitScope: command.unitScope,
    },
    o,
  );
  if (!existing) return { status: "not_found" };

  if (targetOf(existing.status, "assign") === null) {
    return {
      status: "illegal_transition",
      currentStatus: existing.status,
      error: invalid(
        "job_not_assignable",
        `Nao e possivel atribuir tecnico a um job com status ${existing.status}`,
      ),
    };
  }

  const technician = await findAssignableTechnician(
    {
      organizationId,
      userId: command.technicianId,
      unitId: existing.unitId,
    },
    o,
  );
  if (!technician) {
    return { status: "technician_not_found", error: technicianNotFound() };
  }

  if (
    !(await technicianCompetentForJobService(
      {
        organizationId,
        technicianId: technician.userId,
        serviceId: existing.serviceId,
      },
      o,
    ))
  ) {
    return {
      status: "competence_missing",
      error: technicianCompetenceMissing(),
    };
  }

  const [updated] = await o
    .update(calibrationJob)
    .set({ technicianId: technician.userId })
    .where(
      and(
        eq(calibrationJob.id, existing.id),
        eq(calibrationJob.organizationId, organizationId),
        eq(calibrationJob.status, existing.status),
      ),
    )
    .returning();
  if (updated) {
    await appendJobEvent(o, {
      action: "assign",
      organizationId,
      jobId: existing.id,
      actor: { kind: "user", userId: actor.userId },
      changes: {
        ...jobActorAuditFields(actor),
        technicianId: {
          old: existing.technicianId,
          new: technician.userId,
        },
        technicianName: { old: null, new: technician.name },
      },
      ipAddress: actor.ipAddress ?? null,
    });
  }
  if (!updated) return { status: "concurrent_update" };

  return {
    status: "ok",
    job: updated,
    previousStatus: existing.status,
    technicianName: technician.name,
  };
}
