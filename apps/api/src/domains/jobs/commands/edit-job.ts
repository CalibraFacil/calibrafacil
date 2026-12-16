import type { OrgDb } from "@calibra-facil/db/for-org";
import { readLabTimeZone } from "../../../lib/lab-time-zone";
import {
  appendJobEvent,
  type JobUpdatedChanges,
} from "@calibra-facil/db/job-events";
import { calibrationJob, type JobStatus } from "@calibra-facil/db/schema";
import { targetOf } from "@calibra-facil/schemas/job-transitions";
import { calendarDateFromInput, calendarDateKey } from "@calibra-facil/shared";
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

export type EditJobCommand = {
  actor: JobLifecycleActor;
  jobId: number;
  organizationId: string;
  unitScope: UnitScope | null;
  technicianId?: string | null;
  dueDate?: string | null;
};

export type EditJobResult =
  | {
      status: "ok";
      job: JobRow;
      previousStatus: JobStatus;
      changed: { technician: boolean; dueDate: boolean };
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

export function editJob(command: EditJobCommand): Promise<EditJobResult> {
  return orgDb(command.organizationId).transaction((o) =>
    editJobIn(o, command),
  );
}

async function editJobIn(
  o: OrgDb,
  command: EditJobCommand,
): Promise<EditJobResult> {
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

  if (targetOf(existing.status, "edit") === null) {
    return {
      status: "illegal_transition",
      currentStatus: existing.status,
      error: invalid(
        "job_not_editable",
        `Não é possível atualizar um job com status ${existing.status}`,
      ),
    };
  }

  const changes: Pick<JobUpdatedChanges, "technicianId" | "dueDate"> = {};
  const set: Partial<Pick<JobRow, "technicianId" | "dueDate">> = {};

  if (
    command.technicianId !== undefined &&
    command.technicianId !== existing.technicianId
  ) {
    if (command.technicianId) {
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
    }
    changes.technicianId = {
      old: existing.technicianId,
      new: command.technicianId,
    };
    set.technicianId = command.technicianId;
  }

  if (command.dueDate !== undefined) {
    const newDueDate = calendarDateFromInput(
      command.dueDate,
      await readLabTimeZone(o, organizationId),
    );
    const oldDueDate = existing.dueDate;
    if (
      (newDueDate ? calendarDateKey(newDueDate) : null) !==
      (oldDueDate ? calendarDateKey(oldDueDate) : null)
    ) {
      changes.dueDate = {
        old: oldDueDate?.toISOString() || null,
        new: newDueDate?.toISOString() || null,
      };
      set.dueDate = newDueDate;
    }
  }

  if (Object.keys(set).length === 0) {
    return {
      status: "ok",
      job: existing,
      previousStatus: existing.status,
      changed: { technician: false, dueDate: false },
    };
  }

  const [updated] = await o
    .update(calibrationJob)
    .set(set)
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
      action: "update",
      organizationId,
      jobId: existing.id,
      actor: { kind: "user", userId: actor.userId },
      changes: { ...jobActorAuditFields(actor), ...changes },
      ipAddress: actor.ipAddress ?? null,
    });
  }
  if (!updated) return { status: "concurrent_update" };

  return {
    status: "ok",
    job: updated,
    previousStatus: existing.status,
    changed: {
      technician: changes.technicianId !== undefined,
      dueDate: changes.dueDate !== undefined,
    },
  };
}
